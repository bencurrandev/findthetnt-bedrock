import { Block, Dimension, Player, TextPrimitive, Vector3, system, world } from "@minecraft/server";
import { ARENA_SIZE, pickHidingPlace } from "./arena";
import { isCover } from "./blocks";
import { Clue, clueFor, distanceBetween, flagText } from "./clues";
import { explodeTnt, repairCrater } from "./craters";
import { ensureFlag } from "./flag-item";
import { setUpWorld } from "./world-setup";

/** Flags shared by the whole team in one round. */
export const FLAG_LIMIT = 60;

interface Flag {
  number: number;
  clue: Clue;
  distance: number;
  label: TextPrimitive;
}

interface Round {
  dimension: Dimension;
  tnt: Vector3;
  /** Flags by block position, so each block can only be flagged once. */
  flags: Map<string, Flag>;
  closest?: Flag;
  /** IDs of players who dug up the TNT. They can't place flags. */
  helpers: Set<string>;
}

const LABEL_SCALE = 0.8;
const LOW_FLAGS = 10;
/** How long a warning stays before the flag count replaces it. */
const WARNING_TICKS = 40;

let round: Round | undefined;
let isStarting = false;
/** Where the last round started. Players respawn here so they aren't sent far from the arena. */
let respawnPlace: { dimension: Dimension; location: Vector3 } | undefined;
/** The tick when each player's current warning ends. */
const warningEnds = new Map<string, number>();

const positionKey = ({ x, y, z }: Vector3): string => `${x},${y},${z}`;

function addLabel(dimension: Dimension, { x, y, z }: Vector3, text: string): TextPrimitive {
  const label = new TextPrimitive({ x: x + 0.5, y: y + 1.75, z: z + 0.5, dimension }, text);
  label.scale = LABEL_SCALE;
  world.primitiveShapesManager.addText(label, dimension);
  return label;
}

function refuse(player: Player, message: string): void {
  player.playSound("note.bass");
  player.onScreenDisplay.setActionBar(`§c${message}`);
  warningEnds.set(player.id, system.currentTick + WARNING_TICKS);
}

function announce(title: string, sound: string): void {
  for (const player of world.getAllPlayers()) {
    player.onScreenDisplay.setTitle(title);
    player.playSound(sound);
  }
}

/** Clears everything, ready for a new round. */
export function resetRound(): void {
  world.primitiveShapesManager.removeAll();
  round = undefined;
  respawnPlace = undefined;
  warningEnds.clear();
}

export const isRoundRunning = (): boolean => round !== undefined;

export async function startRound(player: Player): Promise<void> {
  if (isStarting) return;
  const { dimension } = player;
  if (dimension.id !== "minecraft:overworld") {
    refuse(player, "Start the game in the Overworld");
    return;
  }

  isStarting = true;
  try {
    resetRound();
    setUpWorld();
    world.sendMessage("§eHiding the TNT...");
    await repairCrater(dimension);
    if (!player.isValid) {
      world.sendMessage("§cThe player who started the round left. Start again!");
      return;
    }
    const { location } = player;
    const tnt = await pickHidingPlace(dimension, location);
    if (world.getAllPlayers().length === 0) return;
    if (!tnt) {
      world.sendMessage("§cThere isn't enough land here. Try starting somewhere else.");
      return;
    }
    round = { dimension, tnt, flags: new Map(), helpers: new Set() };
    respawnPlace = { dimension, location };
    world.sendMessage(
      `§aThe TNT is hidden! It's within ${ARENA_SIZE / 2} blocks north, south, east or west of here.\n` +
        `§eYour team has ${FLAG_LIMIT} flags to share. Don't dig up the TNT!`
    );
    world.getAllPlayers().forEach(ensureFlag);
    announce("§eFind the TNT!", "random.fuse");
    showFlagCount();
  } catch (error) {
    console.error(`Could not start the round: ${error}`);
    world.sendMessage("§cSomething went wrong hiding the TNT. Try again.");
  } finally {
    isStarting = false;
  }
}

function winRound({ dimension, tnt, flags }: Round, player: Player): void {
  round = undefined;
  addLabel(dimension, tnt, "§l§aTNT FOUND!");
  world.sendMessage(`§a${player.name} found the TNT with flag #${flags.size + 1}!`);
  announce("§aYou found it!", "random.levelup");
}

function loseRound({ dimension, tnt }: Round, reason: string): void {
  round = undefined;
  addLabel(dimension, tnt, "§l§cTHE TNT WAS HERE!");
  world.sendMessage(`§c${reason} The TNT was at ${tnt.x}, ${tnt.y}, ${tnt.z}.`);
  announce("§cBOOM!", "random.explode");
  explodeTnt(dimension, tnt);
}

/** Flagging a plant or thin snow counts as flagging the ground underneath it. */
function groundUnderCover(block: Block): Block {
  let ground = block;
  while (isCover(ground.typeId)) {
    const below = ground.below();
    if (!below) break;
    ground = below;
  }
  return ground;
}

export function placeFlag(player: Player, clicked: Block): void {
  if (!round) {
    refuse(player, isStarting ? "Still hiding the TNT..." : "Sneak and use the flag to start a round");
    return;
  }
  if (round.helpers.has(player.id)) {
    refuse(player, "You're a helper! Show your team where to flag");
    return;
  }
  if (clicked.dimension.id !== round.dimension.id) {
    refuse(player, "The TNT isn't in this dimension");
    return;
  }

  const block = groundUnderCover(clicked);
  const key = positionKey(block.location);
  // Check for the TNT first, in case it fell onto a block that already had a flag.
  if (key === positionKey(round.tnt)) {
    winRound(round, player);
    return;
  }
  if (round.flags.has(key)) {
    refuse(player, "This block already has a flag");
    return;
  }

  const number = round.flags.size + 1;
  const distance = distanceBetween(block.location, round.tnt);
  const clue = clueFor(distance, ARENA_SIZE);
  const isClosest = !round.closest || distance < round.closest.distance;
  if (isClosest && round.closest) {
    const previous = round.closest;
    previous.label.setText(flagText(previous.number, previous.clue, false));
  }

  const label = addLabel(round.dimension, block.location, flagText(number, clue, isClosest));
  const flag: Flag = { number, clue, distance, label };
  round.flags.set(key, flag);
  if (isClosest) round.closest = flag;
  player.playSound("random.orb");

  if (round.flags.size >= FLAG_LIMIT) loseRound(round, "You ran out of flags!");
  else showFlagCount();
}

export function isTnt(block: Block): boolean {
  return (
    round !== undefined &&
    block.dimension.id === round.dimension.id &&
    positionKey(block.location) === positionKey(round.tnt)
  );
}

/** Knocks out a player who dug up the TNT and makes them a helper. The TNT stays where it is. */
export function digUpTnt(player: Player): void {
  if (!round) return;
  if (round.helpers.has(player.id)) {
    refuse(player, "That's the TNT! Show your team where to flag");
    return;
  }

  round.helpers.add(player.id);
  const { x, y, z } = round.tnt;
  round.dimension.spawnParticle("minecraft:huge_explosion_emitter", { x: x + 0.5, y: y + 1, z: z + 0.5 });
  for (const each of world.getAllPlayers()) each.playSound("random.explode");
  world.sendMessage(`§6${player.name} dug up the TNT!`);
  player.kill();

  checkForFlaggers();
  if (round) world.sendMessage(`§e${player.name} is now a helper. The TNT is still there, so flag it to win!`);
}

/** Ends the round if everyone left in the world is a helper. */
export function checkForFlaggers(): void {
  const players = world.getAllPlayers();
  if (!round || players.length === 0) return;
  const { helpers } = round;
  if (players.every(({ id }) => helpers.has(id))) loseRound(round, "Nobody is left to place flags!");
}

/** Brings a player who died back to the arena. */
export function returnToArena(player: Player): void {
  if (respawnPlace) player.teleport(respawnPlace.location, { dimension: respawnPlace.dimension });
}

function showFlagCount(): void {
  if (!round) return;
  const left = FLAG_LIMIT - round.flags.size;
  const count = `${left <= LOW_FLAGS ? "§c" : "§a"}Flags left: ${left}`;
  for (const player of world.getAllPlayers()) {
    if ((warningEnds.get(player.id) ?? 0) > system.currentTick) continue;
    player.onScreenDisplay.setActionBar(round.helpers.has(player.id) ? `§6HELPER  ${count}` : count);
  }
}

/** If the TNT's block has gone, for example sand that fell, the TNT moves down to the next block. */
function followFallenTnt(): void {
  if (!round) return;
  let block = round.dimension.getBlock(round.tnt);
  while (block?.isAir) block = block.below();
  if (block) round.tnt = block.location;
}

/** Runs once a second. */
export function updateRound(): void {
  followFallenTnt();
  showFlagCount();
}

/** For testing only: shows where the TNT is. */
export function revealTnt(): void {
  if (!round) {
    world.sendMessage("No round is running.");
    return;
  }
  const { x, y, z } = round.tnt;
  addLabel(round.dimension, round.tnt, "§dTEST: TNT is here");
  world.sendMessage(`TEST: the TNT is at ${x}, ${y}, ${z}`);
}
