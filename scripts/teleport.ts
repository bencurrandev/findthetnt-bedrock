import { Block, Dimension, Player, Vector3, world } from "@minecraft/server";
import { withLoadedArea } from "./arena";
import { isCover } from "./blocks";

/** World properties, so the places are remembered after everyone leaves. */
const START_PROPERTY = "tnthunt:last_start";
const TNT_PROPERTY = "tnthunt:last_tnt";
/** Players this close to the start are offered the last TNT instead. */
const NEAR_START = 16;
const LOAD_RADIUS = 8;

export interface Destination {
  label: string;
  location: Vector3;
}

/** Remembers the newest game's places. The TNT is only ever offered once that game is over. */
export function rememberPlaces(start: Vector3, tnt: Vector3): void {
  world.setDynamicProperty(START_PROPERTY, start);
  world.setDynamicProperty(TNT_PROPERTY, { x: tnt.x + 0.5, y: tnt.y + 1, z: tnt.z + 0.5 });
}

function readPlace(property: string): Vector3 | undefined {
  const place = world.getDynamicProperty(property);
  return typeof place === "object" ? place : undefined;
}

function isNear(player: Player, { x, z }: Vector3): boolean {
  if (player.dimension.id !== "minecraft:overworld") return false;
  return Math.hypot(player.location.x - x, player.location.z - z) <= NEAR_START;
}

/** Where the wand would take this player, or undefined if nobody has played here yet. */
export function destinationFor(player: Player, isRunning: boolean): Destination | undefined {
  const start = readPlace(START_PROPERTY);
  if (!start) return undefined;
  if (isRunning) return { label: "Teleport to the game", location: start };
  const tnt = readPlace(TNT_PROPERTY);
  if (tnt && isNear(player, start)) return { label: "Teleport to the last TNT", location: tnt };
  return { label: "Teleport to the last game", location: start };
}

const isOpen = (block: Block): boolean => block.isAir || block.isLiquid || isCover(block.typeId);

/** Moves up out of solid blocks or down to the ground, in case the place was dug up or built on. */
function findStandingPlace(dimension: Dimension, { x, y, z }: Vector3): Vector3 {
  let feet = dimension.getBlock({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });
  while (feet) {
    const head = feet.above();
    if (isOpen(feet) && (!head || isOpen(head))) break;
    feet = head;
  }
  let below = feet?.below();
  while (below && (below.isAir || isCover(below.typeId))) {
    feet = below;
    below = feet.below();
  }
  return feet ? { x, y: feet.location.y, z } : { x, y, z };
}

export async function teleportTo(player: Player, { location }: Destination): Promise<void> {
  // Games only run in the Overworld, so this also brings players back from other dimensions.
  const dimension = world.getDimension("overworld");
  const corner = { x: Math.floor(location.x) - LOAD_RADIUS, z: Math.floor(location.z) - LOAD_RADIUS };
  try {
    // Named after the player, so two players can teleport at once.
    await withLoadedArea(`tnthunt_teleport_${player.id}`, dimension, corner, LOAD_RADIUS * 2, () => {
      if (!player.isValid) return;
      player.teleport(findStandingPlace(dimension, location), { dimension });
      player.playSound("mob.endermen.portal");
    });
  } catch (error) {
    console.error(`Could not teleport: ${error}`);
    if (player.isValid) player.sendMessage("§cThe teleport didn't work. Try again.");
  }
}
