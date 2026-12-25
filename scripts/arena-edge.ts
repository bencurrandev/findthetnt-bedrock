/** Where the arena is and how its edge is drawn. No Minecraft imports, so it can be unit tested. */
import { Position } from "./clues";

export const ARENA_SIZE = 128;

/** The arena's north-west corner. */
export interface Corner {
  x: number;
  z: number;
}

/** How close a player must be before they see the edge. */
const VISIBLE_DISTANCE = 12;
/** How far along the edge is drawn, either side of the player. */
const DRAWN_LENGTH = 10;
const SPACING = 2;
const HEIGHTS = [0.5, 2, 3.5];

export function cornerAround(centre: Position): Corner {
  return { x: Math.floor(centre.x) - ARENA_SIZE / 2, z: Math.floor(centre.z) - ARENA_SIZE / 2 };
}

export function isInArena(corner: Corner, { x, z }: Corner): boolean {
  return x >= corner.x && x < corner.x + ARENA_SIZE && z >= corner.z && z < corner.z + ARENA_SIZE;
}

/** Points to draw on the parts of the edge near a player. Empty when the edge is far away. */
export function edgePointsNear(corner: Corner, player: Position): Position[] {
  const points: Position[] = [];
  const addSide = (fixed: "x" | "z", edge: number) => {
    if (Math.abs(player[fixed] - edge) > VISIBLE_DISTANCE) return;
    const along = fixed === "x" ? "z" : "x";
    const start = Math.max(corner[along], Math.ceil((player[along] - DRAWN_LENGTH) / SPACING) * SPACING);
    const end = Math.min(corner[along] + ARENA_SIZE, player[along] + DRAWN_LENGTH);
    for (let position = start; position <= end; position += SPACING) {
      for (const height of HEIGHTS) {
        const y = player.y + height;
        points.push(fixed === "x" ? { x: edge, y, z: position } : { x: position, y, z: edge });
      }
    }
  };
  addSide("x", corner.x);
  addSide("x", corner.x + ARENA_SIZE);
  addSide("z", corner.z);
  addSide("z", corner.z + ARENA_SIZE);
  return points;
}
