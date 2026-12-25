/** Clue labels and the distances they cover. No Minecraft imports, so it can be unit tested. */
export interface Clue {
  word: string;
  /** Minecraft text formatting code. */
  colour: string;
  /** Furthest distance for this clue, in blocks, in a 128x128 arena. */
  maxDistance: number;
  /** Hot sizzles, warm rings and cold cracks like ice, so players can tell without reading. */
  sound: string;
  /** Higher means closer. */
  pitch: number;
}

const BASE_ARENA_SIZE = 128;

/** Ordered from closest to furthest. */
export const CLUES: readonly Clue[] = [
  { word: "HOT!", colour: "§4", maxDistance: 4, sound: "random.fizz", pitch: 1.4 }, // dark red
  { word: "HOT", colour: "§c", maxDistance: 12, sound: "random.fizz", pitch: 0.9 }, // red
  { word: "WARM", colour: "§6", maxDistance: 24, sound: "note.pling", pitch: 1.4 }, // orange
  { word: "WARM", colour: "§e", maxDistance: 48, sound: "note.pling", pitch: 0.9 }, // yellow
  { word: "COOL", colour: "§b", maxDistance: 96, sound: "random.glass", pitch: 1.2 }, // cyan
  { word: "COLD", colour: "§9", maxDistance: Infinity, sound: "random.glass", pitch: 0.7 }, // blue
];

export interface Position {
  x: number;
  y: number;
  z: number;
}

export function distanceBetween(a: Position, b: Position): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** Picks the clue for a distance. The bands grow and shrink with the arena. */
export function clueFor(distance: number, arenaSize: number): Clue {
  const scaled = (distance * BASE_ARENA_SIZE) / arenaSize;
  return CLUES.find((clue) => scaled <= clue.maxDistance) ?? CLUES[CLUES.length - 1];
}

export function flagText(flagNumber: number, clue: Clue, isClosest: boolean): string {
  const lines = [`§f#${flagNumber}`, `§l${clue.colour}${clue.word}`];
  if (isClosest) lines.push("§r§a(CLOSEST)");
  return lines.join("\n");
}
