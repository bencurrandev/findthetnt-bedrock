import { Block, Dimension, Vector3, system, world } from "@minecraft/server";
import { canHideTnt, isAboveGround } from "./blocks";

export const ARENA_SIZE = 128;

const MAX_TRIES = 1000;
const BLAST_POWER = 10;
/** How long to keep the blast area loaded, so the explosion can finish. */
const BLAST_TICKS = 40;

/** Loads part of the world while the action runs, even if no players are nearby. */
async function withLoadedArea<T>(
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

/** Picks a random surface block in the arena. Returns undefined if there is no suitable ground. */
export function pickHidingPlace(dimension: Dimension, centre: Vector3): Promise<Vector3 | undefined> {
  const min = { x: Math.floor(centre.x) - ARENA_SIZE / 2, z: Math.floor(centre.z) - ARENA_SIZE / 2 };
  return withLoadedArea("tnthunt_arena", dimension, min, ARENA_SIZE, () => {
    for (let i = 0; i < MAX_TRIES; i++) {
      const x = min.x + Math.floor(Math.random() * ARENA_SIZE);
      const z = min.z + Math.floor(Math.random() * ARENA_SIZE);
      const ground = findGround(dimension, x, z);
      if (ground) return ground.location;
    }
    return undefined;
  });
}

/** The big explosion at the end of a lost round. */
export function explodeTnt(dimension: Dimension, { x, y, z }: Vector3): Promise<void> {
  const min = { x: x - 16, z: z - 16 };
  return withLoadedArea("tnthunt_blast", dimension, min, 32, async () => {
    dimension.createExplosion({ x: x + 0.5, y: y + 0.5, z: z + 0.5 }, BLAST_POWER, { breaksBlocks: true });
    await system.waitTicks(BLAST_TICKS);
  });
}
