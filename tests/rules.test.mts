import assert from "node:assert/strict";
import { test } from "node:test";
import { MinecraftBlockTypes } from "@minecraft/vanilla-data";
import * as arena from "../scripts/arena-edge.ts";
import * as blocks from "../scripts/blocks.ts";
import * as clues from "../scripts/clues.ts";

const label = (distance: number, size = 128) => {
  const clue = clues.clueFor(distance, size);
  return clue.colour + clue.word;
};

test("clue bands at 128x128 include their upper edge", () => {
  const edges: [number, string, string][] = [
    [4, "§4HOT!", "§cHOT"],
    [12, "§cHOT", "§6WARM"],
    [24, "§6WARM", "§eWARM"],
    [48, "§eWARM", "§bCOOL"],
    [96, "§bCOOL", "§9COLD"],
  ];
  assert.equal(label(0), "§4HOT!");
  for (const [edge, inside, outside] of edges) {
    assert.equal(label(edge), inside);
    assert.equal(label(edge + 0.01), outside);
  }
  assert.equal(label(5000), "§9COLD");
});

test("clue bands scale with the arena", () => {
  assert.equal(label(2, 64), "§4HOT!");
  assert.equal(label(2.1, 64), "§cHOT");
  assert.equal(label(8, 256), "§4HOT!");
  assert.equal(label(193, 256), "§9COLD");
});

test("distance includes height", () => {
  assert.equal(clues.distanceBetween({ x: 1, y: 2, z: 3 }, { x: 3, y: 5, z: 9 }), 7);
});

test("only the closest flag is marked", () => {
  const clue = clues.clueFor(3, 128);
  assert.match(clues.flagText(7, clue, true), /#7\n.*HOT!\n.*\(CLOSEST\)$/);
  assert.doesNotMatch(clues.flagText(7, clue, false), /CLOSEST/);
});

test("listed blocks all exist in Minecraft", () => {
  const known = new Set<string>(Object.values(MinecraftBlockTypes));
  for (const id of [...blocks.GROUND_BLOCKS, ...blocks.COVER_BLOCKS]) assert.ok(known.has(id), `${id} is unknown`);
});

test("water, trees and buildings never hide the TNT", () => {
  for (const id of ["water", "lava", "oak_leaves", "oak_log", "oak_planks", "bedrock", "ice", "air", "short_grass"]) {
    assert.equal(blocks.isGround(`minecraft:${id}`), false, id);
  }
});

test("ground under water, ice or a building never hides the TNT", () => {
  const above = (id: string) => blocks.canHideTnt("minecraft:sand", `minecraft:${id}`);
  for (const id of ["water", "flowing_water", "seagrass", "kelp", "ice", "oak_planks"])
    assert.equal(above(id), false, id);
  for (const id of ["air", "short_grass", "snow_layer", "oak_leaves"]) assert.equal(above(id), true, id);
});

test("the search looks under trees and plants but not water, buildings or ground", () => {
  for (const id of ["air", "oak_leaves", "azalea_leaves_flowered", "birch_log", "vine", "snow_layer", "poppy"]) {
    assert.equal(blocks.isAboveGround(`minecraft:${id}`), true, id);
  }
  for (const id of ["water", "waterlily", "oak_planks", ...[...blocks.GROUND_BLOCKS].map((b) => b.slice(10))]) {
    assert.equal(blocks.isAboveGround(`minecraft:${id}`), false, id);
  }
});

test("the start is anywhere in the arena, but at least 10 blocks from every edge", (t) => {
  const start = { x: -30.5, y: 70, z: 200.5 };
  const distances = (roll: number) => {
    t.mock.method(Math, "random", () => roll);
    const corner = arena.randomCornerAround(start);
    assert.ok(arena.isInArena(corner, start));
    return [start.x - corner.x, start.z - corner.z];
  };
  assert.deepEqual(distances(0), [10.5, 10.5]);
  assert.deepEqual(distances(0.9999999), [117.5, 117.5]);
});
