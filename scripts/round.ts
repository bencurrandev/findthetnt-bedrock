import { Block, Dimension, MolangVariableMap, Player, TextPrimitive, Vector3, system, world } from "@minecraft/server";
import { pickHidingPlace } from "./arena";
import { ARENA_SIZE, Corner, edgePointsNear, isInArena, randomCornerAround } from "./arena-edge";
import { isCover } from "./blocks";
import { Clue, clueFor, distanceBetween, flagText } from "./clues";
import { explodeTnt, repairCrater } from "./craters";
import { ensureGameItems } from "./game-items";
import { DEFAULT_SETTINGS, GameSettings, rememberSettings } from "./settings";
import { rememberPlaces } from "./teleport";
import { setUpWorld } from "./world-setup";

/** Flags shared by the whole team in one round. There is more to search underground. */
const SURFACE_FLAGS = 60;
const UNDERGROUND_FLAGS = 80;
/** How far below the surface the TNT can be in an underground game. */
export const MAX_DEPTH = 8;
/** The share of the team's flags lost by digging up the TNT, if that was chosen. */
const DIG_PENALTY = 0.1;

interface Flag {
  number: number;
  clue: Clue;
  distance: number;
  label: TextPrimitive;
}

interface Round {
  dimension: Dimension;
  arena: Corner;
  tnt: Vector3;
  flagLimit: number;
  digCostsFlags: boolean;
  /** Flags lost by digging up the TNT. */
  lostFlags: number;
  /** Flags by block position, so each block can only be flagged once. */
  flags: Map<string, Flag>;
  closest?: Flag;
  /** IDs of players who dug up the TNT. They can't place flags. */
  helpers: Set<string>;
}

const LABEL_SCALE = 0.8;
const LOW_FLAGS = 10;
const EDGE_PARTICLE = "minecraft:colored_flame_particle";
const EDGE_COLOUR = { red: 1, green: 0.2, blue: 1 };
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
export const flagsLeft = (): number => (round ? round.flagLimit - round.flags.size - round.lostFlags : 0);

export async function startRound(player: Player, settings: GameSettings = DEFAULT_SETTINGS): Promise<void> {
  if (isStarting || round) return;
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
    const arena = randomCornerAround(location);
    const tnt = await pickHidingPlace(dimension, arena, settings.underground ? MAX_DEPTH : 0);
    if (world.getAllPlayers().length === 0) return;
    if (!tnt) {
      world.sendMessage("§cThere isn't enough land here. Try starting somewhere else.");
      return;
    }
    const { underground, digCostsFlags } = settings;
    const flagLimit = underground ? UNDERGROUND_FLAGS : SURFACE_FLAGS;
    round = { dimension, arena, tnt, flagLimit, digCostsFlags, lostFlags: 0, flags: new Map(), helpers: new Set() };
    respawnPlace = { dimension, location };
    rememberPlaces(location, tnt);
    rememberSettings(settings);
    world.sendMessage(
      `§aThe TNT is hidden${underground ? ` up to ${MAX_DEPTH} blocks underground` : ""}! ` +
        `Explore to find the purple edge of the arena.\n` +
        `§eYour team has ${flagLimit} flags to share. Don't dig up the TNT!`
    );
    world.getAllPlayers().forEach(ensureGameItems);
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

/** Ends the round early, without an explosion. */
export function stopRound(player: Player): void {
  if (!round) return;
  const { dimension, tnt } = round;
  round = undefined;
  addLabel(dimension, tnt, "§l§eTHE TNT WAS HERE!");
  world.sendMessage(`§e${player.name} stopped the game. The TNT was at ${tnt.x}, ${tnt.y}, ${tnt.z}.`);
  announce("§eGame stopped", "random.click");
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
    refuse(player, isStarting ? "Still hiding the TNT..." : "Use the wand to start a game");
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

  if (!isInArena(round.arena, clicked.location)) {
    refuse(player, "That's outside the arena! The TNT isn't here");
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
  // Played in the world, so teammates nearby hear it too.
  round.dimension.playSound(clue.sound, block.location, { pitch: clue.pitch });

  if (flagsLeft() <= 0) loseRound(round, "You ran out of flags!");
  else showFlagCount();
}

export function isTnt(block: Block): boolean {
  return (
    round !== undefined &&
    block.dimension.id === round.dimension.id &&
    positionKey(block.location) === positionKey(round.tnt)
  );
}

/** Knocks out a player who dug up the TNT. They become a helper or cost the team flags. The TNT stays where it is. */
export function digUpTnt(player: Player): void {
  if (!round) return;
  if (round.helpers.has(player.id)) {
    refuse(player, "That's the TNT! Show your team where to flag");
    return;
  }

  if (!round.digCostsFlags) round.helpers.add(player.id);
  const { x, y, z } = round.tnt;
  round.dimension.spawnParticle("minecraft:huge_explosion_emitter", { x: x + 0.5, y: y + 1, z: z + 0.5 });
  for (const each of world.getAllPlayers()) each.playSound("random.explode");
  world.sendMessage(`§6${player.name} dug up the TNT!`);
  player.kill();

  if (round.digCostsFlags) {
    const penalty = Math.min(Math.round(round.flagLimit * DIG_PENALTY), flagsLeft());
    round.lostFlags += penalty;
    world.sendMessage(`§eYour team lost ${penalty} flags.`);
    if (flagsLeft() <= 0) {
      loseRound(round, "You ran out of flags!");
      return;
    }
    world.sendMessage("§eThe TNT is still there, so flag it to win!");
    showFlagCount();
    return;
  }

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
  const left = flagsLeft();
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

/** Shows the arena's edge to players who are close to it. */
export function showArenaEdge(): void {
  if (!round) return;
  const colour = new MolangVariableMap();
  colour.setColorRGB("variable.color", EDGE_COLOUR);
  for (const player of world.getAllPlayers()) {
    if (player.dimension.id !== round.dimension.id) continue;
    for (const point of edgePointsNear(round.arena, player.location)) {
      try {
        player.spawnParticle(EDGE_PARTICLE, point, colour);
      } catch {
        // That part of the world isn't loaded, so nobody can see it anyway.
      }
    }
  }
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
