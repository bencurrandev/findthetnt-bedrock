import { Block, Dimension, Player, TextPrimitive, Vector3, world } from "@minecraft/server";
import { ARENA_SIZE, pickHidingPlace } from "./arena";
import { isCover } from "./blocks";
import { Clue, clueFor, distanceBetween, flagText } from "./clues";
import { ensureFlag } from "./flag-item";
import { setUpWorld } from "./world-setup";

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
}

const LABEL_SCALE = 0.8;

let round: Round | undefined;
let isStarting = false;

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
}

/** Clears everything, ready for a new round. */
export function resetRound(): void {
  world.primitiveShapesManager.removeAll();
  round = undefined;
}

export async function startRound(player: Player): Promise<void> {
  if (isStarting) return;
  const { dimension, location } = player;
  if (dimension.id !== "minecraft:overworld") {
    refuse(player, "Start the game in the Overworld");
    return;
  }

  isStarting = true;
  try {
    resetRound();
    setUpWorld();
    world.sendMessage("§eHiding the TNT...");
    const tnt = await pickHidingPlace(dimension, location);
    if (world.getAllPlayers().length === 0) return;
    if (!tnt) {
      world.sendMessage("§cThere isn't enough land here. Try starting somewhere else.");
      return;
    }
    round = { dimension, tnt, flags: new Map() };
    world.sendMessage(`§aThe TNT is hidden! It's within ${ARENA_SIZE / 2} blocks north, south, east or west of here.`);
    for (const each of world.getAllPlayers()) {
      ensureFlag(each);
      each.onScreenDisplay.setTitle("§eFind the TNT!");
      each.playSound("random.fuse");
    }
  } catch (error) {
    console.error(`Could not start the round: ${error}`);
    world.sendMessage("§cSomething went wrong hiding the TNT. Try again.");
  } finally {
    isStarting = false;
  }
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
  if (clicked.dimension.id !== round.dimension.id) {
    refuse(player, "The TNT isn't in this dimension");
    return;
  }

  const block = groundUnderCover(clicked);
  const key = positionKey(block.location);
  if (round.flags.has(key)) {
    refuse(player, "This block already has a flag");
    return;
  }

  if (key === positionKey(round.tnt)) {
    addLabel(round.dimension, round.tnt, "§l§aTNT FOUND!");
    world.sendMessage(`§a${player.name} found the TNT with flag #${round.flags.size + 1}!`);
    for (const each of world.getAllPlayers()) {
      each.onScreenDisplay.setTitle("§aYou found it!");
      each.playSound("random.levelup");
    }
    round = undefined;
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
