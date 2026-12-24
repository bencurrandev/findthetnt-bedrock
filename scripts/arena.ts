import { Block, Dimension, Vector3, system, world } from "@minecraft/server";
import { canHideTnt, isAboveGround } from "./blocks";

export const ARENA_SIZE = 128;

const LOADING_AREA_ID = "tnthunt_arena";
const MAX_TRIES = 1000;

/** Finds the ground in one column, or undefined if it is water, a building or similar. */
function findGround(dimension: Dimension, x: number, z: number): Block | undefined {
  let block = dimension.getTopmostBlock({ x, z });
  while (block && isAboveGround(block.typeId)) block = block.below();
  // getTopmostBlock can skip over water and return the sea bed, so check what is on top.
  const above = block?.above();
  if (!block || !above || above.isWaterlogged) return undefined;
  return canHideTnt(block.typeId, above.typeId) ? block : undefined;
}

/** Loads the arena, then picks a random surface block. Returns undefined if there is no suitable ground. */
export async function pickHidingPlace(dimension: Dimension, centre: Vector3): Promise<Vector3 | undefined> {
  const minX = Math.floor(centre.x) - ARENA_SIZE / 2;
  const minZ = Math.floor(centre.z) - ARENA_SIZE / 2;
  const areas = world.tickingAreaManager;

  if (areas.hasTickingArea(LOADING_AREA_ID)) areas.removeTickingArea(LOADING_AREA_ID);
  try {
    await areas.createTickingArea(LOADING_AREA_ID, {
      dimension,
      from: { x: minX, y: 0, z: minZ },
      to: { x: minX + ARENA_SIZE - 1, y: 0, z: minZ + ARENA_SIZE - 1 },
    });
    // World changes aren't allowed straight after some events, so continue on a fresh tick.
    await system.waitTicks(1);
    for (let i = 0; i < MAX_TRIES; i++) {
      const x = minX + Math.floor(Math.random() * ARENA_SIZE);
      const z = minZ + Math.floor(Math.random() * ARENA_SIZE);
      const ground = findGround(dimension, x, z);
      if (ground) return ground.location;
    }
    return undefined;
  } finally {
    if (areas.hasTickingArea(LOADING_AREA_ID)) areas.removeTickingArea(LOADING_AREA_ID);
  }
}
