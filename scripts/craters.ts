import { Dimension, Player, StructureSaveMode, Vector3, system, world } from "@minecraft/server";
import { withLoadedArea } from "./arena";
import { isCover } from "./blocks";
import { FLAG_ID } from "./game-items";

const BLAST_POWER = 10;
/** How long to keep the blast area loaded, so the explosion can finish. */
const BLAST_TICKS = 40;
/** How far from the TNT the ground is saved. This is further than the blast can reach. */
const SAVE_RADIUS = 20;
const LOAD_RADIUS = 24;

const SAVED_GROUND_ID = "tnthunt:saved_ground";
/** World property holding the lowest corner of the saved ground. It is only set while there is a crater. */
const CRATER_PROPERTY = "tnthunt:crater";

/** The blast in progress, so a repair never overtakes it. */
let blast: Promise<void> = Promise.resolve();

function saveGround(dimension: Dimension, { x, y, z }: Vector3): void {
  const { min, max } = dimension.heightRange;
  const from = { x: x - SAVE_RADIUS, y: Math.max(y - SAVE_RADIUS, min), z: z - SAVE_RADIUS };
  const to = { x: x + SAVE_RADIUS, y: Math.min(y + SAVE_RADIUS, max - 1), z: z + SAVE_RADIUS };
  world.structureManager.delete(SAVED_GROUND_ID);
  // Saved with the world, so the crater can still be repaired after quitting.
  world.structureManager.createFromWorld(SAVED_GROUND_ID, dimension, from, to, {
    includeEntities: false,
    saveMode: StructureSaveMode.World,
  });
  world.setDynamicProperty(CRATER_PROPERTY, from);
}

/** The big explosion at the end of a lost round. */
export function explodeTnt(dimension: Dimension, tnt: Vector3): void {
  const { x, y, z } = tnt;
  const corner = { x: x - LOAD_RADIUS, z: z - LOAD_RADIUS };
  blast = withLoadedArea("tnthunt_blast", dimension, corner, LOAD_RADIUS * 2, async () => {
    try {
      saveGround(dimension, tnt);
    } catch (error) {
      console.error(`Could not save the ground, so this crater won't be repaired: ${error}`);
    }
    dimension.createExplosion({ x: x + 0.5, y: y + 0.5, z: z + 0.5 }, BLAST_POWER, { breaksBlocks: true });
    await system.waitTicks(BLAST_TICKS);
  }).catch((error) => console.error(`Could not explode the TNT: ${error}`));
}

/** Removes blocks and other items dropped in the crater, so the repair doesn't push them to the surface. */
function clearDroppedItems(dimension: Dimension, corner: Vector3): void {
  const size = SAVE_RADIUS * 2;
  const items = dimension.getEntities({
    type: "minecraft:item",
    location: corner,
    volume: { x: size, y: size, z: size },
  });
  for (const item of items) {
    // Keep flags, because they only land on the ground when a player's inventory is full.
    if (item.getComponent("minecraft:item")?.itemStack.typeId !== FLAG_ID) item.remove();
  }
}

/** Lifts a player to the surface if the repair buried them. */
function freeFromGround(player: Player, dimension: Dimension): void {
  if (player.dimension.id !== dimension.id) return;
  const { x, y, z } = player.location;
  const atHead = dimension.getBlock({ x, y: y + 1, z });
  if (!atHead || atHead.isAir || atHead.isLiquid || isCover(atHead.typeId)) return;
  const top = dimension.getTopmostBlock({ x: Math.floor(x), z: Math.floor(z) });
  if (top) player.teleport({ x, y: top.location.y + 1, z });
}

/** Puts back the ground from the last explosion, if there was one. */
export async function repairCrater(dimension: Dimension): Promise<void> {
  await blast;
  const corner = world.getDynamicProperty(CRATER_PROPERTY);
  if (typeof corner !== "object") return;

  const margin = LOAD_RADIUS - SAVE_RADIUS;
  const loadCorner = { x: corner.x - margin, z: corner.z - margin };
  try {
    await withLoadedArea("tnthunt_repair", dimension, loadCorner, LOAD_RADIUS * 2, () => {
      clearDroppedItems(dimension, corner);
      world.structureManager.place(SAVED_GROUND_ID, dimension, corner);
      const size = SAVE_RADIUS * 2 + 1;
      for (const player of world.getAllPlayers()) {
        const { x, z } = player.location;
        const isInside = x >= corner.x && x < corner.x + size && z >= corner.z && z < corner.z + size;
        if (isInside) freeFromGround(player, dimension);
      }
    });
    world.setDynamicProperty(CRATER_PROPERTY, undefined);
    world.structureManager.delete(SAVED_GROUND_ID);
  } catch (error) {
    // A crater shouldn't stop the next round from starting.
    console.error(`Could not repair the crater: ${error}`);
  }
}
