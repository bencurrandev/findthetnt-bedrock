import { Block, Dimension, Vector3, system, world } from "@minecraft/server";
import { ARENA_SIZE, Corner } from "./arena-edge";
import { canHideTnt, isAboveGround, isGround } from "./blocks";

const MAX_TRIES = 1000;

/** Loads part of the world while the action runs, even if no players are nearby. */
export async function withLoadedArea<T>(
  name: string,
  dimension: Dimension,
  min: { x: number; z: number },
  size: number,
  action: () => T | Promise<T>
): Promise<T> {
  const areas = world.tickingAreaManager;
  if (areas.hasTickingArea(name)) areas.removeTickingArea(name);
  try {
    await areas.createTickingArea(name, {
      dimension,
      from: { x: min.x, y: 0, z: min.z },
      to: { x: min.x + size - 1, y: 0, z: min.z + size - 1 },
    });
    // World changes aren't allowed straight after some events, so continue on a fresh tick.
    await system.waitTicks(1);
    return await action();
  } finally {
    if (areas.hasTickingArea(name)) areas.removeTickingArea(name);
  }
}

/** Finds the ground in one column, or undefined if it is water, a building or similar. */
function findGround(dimension: Dimension, x: number, z: number): Block | undefined {
  let block = dimension.getTopmostBlock({ x, z });
  while (block && isAboveGround(block.typeId)) block = block.below();
  // getTopmostBlock can skip over water and return the sea bed, so check what is on top.
  const above = block?.above();
  if (!block || !above || above.isWaterlogged) return undefined;
  return canHideTnt(block.typeId, above.typeId) ? block : undefined;
}

/**
 * Picks a random block in the arena, in the surface or up to maxDepth blocks below it.
 * Returns undefined if there is no suitable ground.
 */
export function pickHidingPlace(dimension: Dimension, min: Corner, maxDepth = 0): Promise<Vector3 | undefined> {
  return withLoadedArea("tnthunt_arena", dimension, min, ARENA_SIZE, () => {
    for (let i = 0; i < MAX_TRIES; i++) {
      const x = min.x + Math.floor(Math.random() * ARENA_SIZE);
      const z = min.z + Math.floor(Math.random() * ARENA_SIZE);
      const ground = findGround(dimension, x, z);
      if (!ground) continue;
      if (maxDepth === 0) return ground.location;
      const depth = 1 + Math.floor(Math.random() * maxDepth);
      const buried = dimension.getBlock({ x, y: ground.location.y - depth, z });
      // Natural blocks only, so never air in a cave, water, lava or something that was built.
      if (buried && isGround(buried.typeId)) return buried.location;
    }
    return undefined;
  });
}
