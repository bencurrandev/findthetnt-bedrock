import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

// Bundle the real game code with the stand-in for Minecraft.
const bundle = await build({
  stdin: {
    contents: `export * from "./scripts/round"; export * from "./scripts/menu";
      export * as fake from "./tests/fake-minecraft"; export * as ui from "./tests/fake-server-ui";`,
    resolveDir: process.cwd(),
    loader: "ts",
  },
  alias: { "@minecraft/server": "./tests/fake-minecraft.ts", "@minecraft/server-ui": "./tests/fake-server-ui.ts" },
  bundle: true,
  format: "esm",
  write: false,
});
const code = Buffer.from(bundle.outputFiles[0].text).toString("base64");
const game = await import(`data:text/javascript;base64,${code}`);
const { fake, ui } = game;

type Position = { x: number; y: number; z: number };

const start = (...names: string[]) => startWith(undefined, ...names);
async function startWith(settings: object | undefined, ...names: string[]) {
  const players = fake.resetFakes(...names);
  game.resetRound();
  // Put the start in the middle of the arena, so tests know where the edges are. The TNT is still random.
  const { random } = Math;
  let calls = 0;
  Math.random = () => (++calls <= 2 ? 0.5 : random());
  try {
    await game.startRound(players[0], settings);
  } finally {
    Math.random = random;
  }
  game.revealTnt();
  const marker = fake.labels.pop().location;
  const tnt: Position = { x: marker.x - 0.5, y: marker.y - 1.75, z: marker.z - 0.5 };
  return { players, tnt };
}
const blockAt = (location: Position) => fake.overworld.getBlock(location);
/** A ground block some distance from the TNT, towards the middle so it stays in the arena. */
const near = (tnt: Position, offset: number) => blockAt({ ...tnt, x: tnt.x + (tnt.x < 0 ? offset : -offset) });
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("the TNT is hidden inside the arena and everyone gets a protected flag and wand", async () => {
  const { players, tnt } = await start("A", "B");
  assert.ok(tnt.x >= -64 && tnt.x < 64 && tnt.z >= -64 && tnt.z < 64 && tnt.y === fake.GROUND_Y);
  for (const player of players) {
    assert.equal(player.slots[0].typeId, "tnthunt:flag");
    assert.equal(player.slots[1].typeId, "tnthunt:wand");
    assert.ok(player.slots[0].keepOnDeath && player.slots[1].keepOnDeath);
    assert.match(player.actionBar, /Flags left: 60/);
  }
  assert.equal(fake.loadedAreas.size, 0);
});

test("flagging the TNT wins without an explosion", async () => {
  const { players, tnt } = await start("A");
  game.placeFlag(players[0], blockAt(tnt));
  await settle();
  assert.equal(game.isRoundRunning(), false);
  assert.match(players[0].title, /found it/);
  assert.equal(fake.explosions.length, 0);
});

test("a block can only be flagged once, and a repeat doesn't use a flag", async () => {
  const { players, tnt } = await start("A");
  game.placeFlag(players[0], near(tnt, 5));
  game.placeFlag(players[0], near(tnt, 5));
  assert.equal(fake.labels.length, 1);
  assert.equal(players[0].sounds.at(-1), "note.bass");
  assert.match(players[0].actionBar, /already has a flag/);
  game.updateRound();
  assert.match(players[0].actionBar, /already has a flag/, "the warning stays for a moment");
  fake.system.currentTick += 40;
  game.updateRound();
  assert.match(players[0].actionBar, /Flags left: 59/);
});

test("CLOSEST moves to the nearest flag", async () => {
  const { players, tnt } = await start("A");
  for (const offset of [30, 10, 20]) game.placeFlag(players[0], near(tnt, offset));
  assert.deepEqual(
    fake.labels.map(({ text }: { text: string }) => text.includes("CLOSEST")),
    [false, true, false]
  );
});

test("flagging a plant counts as the ground below it", async () => {
  const { players, tnt } = await start("A");
  const plant = { ...tnt, y: tnt.y + 1 };
  fake.setBlock(plant, "poppy");
  game.placeFlag(players[0], blockAt(plant));
  assert.match(players[0].title, /found it/);
});

test("the last flag can still win, but missing with it explodes the TNT once", async () => {
  for (const wins of [true, false]) {
    const { players, tnt } = await start("A", "B");
    for (let i = 1; i < 60; i++) game.placeFlag(players[i % 2], near(tnt, i));
    assert.equal(game.isRoundRunning(), true);
    assert.match(players[0].actionBar, /§cFlags left: 1$/);
    game.placeFlag(players[0], near(tnt, wins ? 0 : 60));
    await settle();
    assert.equal(game.isRoundRunning(), false);
    assert.equal(fake.explosions.length, wins ? 0 : 1);
    assert.equal(fake.loadedAreas.size, 0);
  }
});

test("digging up the TNT makes a helper, and a teammate can still win", async () => {
  const { players, tnt } = await start("A", "B");
  const [digger, teammate] = players;
  assert.equal(game.isTnt(blockAt(tnt)), true);
  assert.equal(game.isTnt(near(tnt, 1)), false);
  game.digUpTnt(digger);
  game.digUpTnt(digger);
  assert.equal(digger.deaths, 1, "a helper isn't knocked out again");
  assert.equal(game.isRoundRunning(), true);
  game.placeFlag(digger, blockAt(tnt));
  assert.equal(game.isRoundRunning(), true, "a helper can't flag");
  game.placeFlag(teammate, blockAt(tnt));
  await settle();
  assert.match(teammate.title, /found it/);
  assert.equal(fake.explosions.length, 0);
});

test("the round is lost when everyone has dug up the TNT", async () => {
  const { players } = await start("A", "B");
  game.digUpTnt(players[0]);
  game.digUpTnt(players[1]);
  await settle();
  assert.equal(game.isRoundRunning(), false);
  assert.equal(fake.explosions.length, 1);
});

test("a solo player who digs up the TNT loses", async () => {
  const { players } = await start("A");
  game.digUpTnt(players[0]);
  await settle();
  assert.equal(game.isRoundRunning(), false);
  assert.equal(fake.explosions.length, 1);
});

test("the round is lost if the only player who isn't a helper leaves", async () => {
  const { players } = await start("A", "B");
  game.digUpTnt(players[0]);
  fake.world.players = [players[0]];
  game.checkForFlaggers();
  await settle();
  assert.equal(game.isRoundRunning(), false);
});

test("helpers are normal players in the next round", async () => {
  const { players } = await start("A", "B");
  game.digUpTnt(players[0]);
  game.resetRound();
  await game.startRound(players[0]);
  game.placeFlag(players[0], blockAt({ x: 0, y: fake.GROUND_Y - 1, z: 0 }));
  assert.equal(fake.labels.length, 1);
});

test("if the TNT's block falls, the TNT moves down, even onto a flagged block", async () => {
  const { players, tnt } = await start("A");
  const below = { ...tnt, y: tnt.y - 1 };
  game.placeFlag(players[0], blockAt(below));
  fake.setBlock(tnt, "air");
  game.updateRound();
  game.placeFlag(players[0], blockAt(below));
  assert.match(players[0].title, /found it/);
});

test("players return to where the round started after dying", async () => {
  const { players } = await start("A", "B");
  const home = players[0].location;
  players[1].location = { x: 999, y: 70, z: 999 };
  game.returnToArena(players[1]);
  assert.deepEqual(players[1].location, home);
});

test("the next round repairs the crater and lifts out anyone standing in it", async () => {
  const { players, tnt } = await start("A", "B");
  game.digUpTnt(players[0]);
  game.digUpTnt(players[1]);
  await settle();
  assert.equal(blockAt(tnt).isAir, true, "the blast leaves a crater to look at");

  players[1].location = { x: tnt.x + 0.5, y: tnt.y - 3, z: tnt.z + 0.5 };
  await game.startRound(players[0]);
  assert.equal(blockAt(tnt).typeId, "minecraft:grass_block");
  assert.equal(players[1].location.y, tnt.y + 1);
  assert.equal(game.isRoundRunning(), true);
  assert.equal(fake.hasSavedGround(), false);
  assert.equal(fake.loadedAreas.size, 0);
});

test("a round started straight after the explosion still repairs the crater", async () => {
  const { players, tnt } = await start("A");
  game.digUpTnt(players[0]);
  await game.startRound(players[0]);
  assert.equal(fake.explosions.length, 1);
  assert.equal(blockAt(tnt).typeId, "minecraft:grass_block");
});

test("winning leaves nothing to repair", async () => {
  const { players, tnt } = await start("A");
  game.placeFlag(players[0], blockAt(tnt));
  await settle();
  assert.equal(fake.hasSavedGround(), false);
});

test("the repair clears items dropped in the crater, but not flags or items elsewhere", async () => {
  const { players, tnt } = await start("A");
  game.digUpTnt(players[0]);
  await settle();
  fake.droppedItems.push(
    { typeId: "minecraft:dirt", location: { ...tnt, y: tnt.y - 2 } },
    { typeId: "tnthunt:flag", location: tnt },
    { typeId: "minecraft:diamond", location: { ...tnt, x: tnt.x + 100 } }
  );
  await game.startRound(players[0]);
  assert.deepEqual(
    fake.droppedItems.map(({ typeId }: { typeId: string }) => typeId),
    ["tnthunt:flag", "minecraft:diamond"]
  );
});

test("a flag outside the arena is refused and doesn't use one up", async () => {
  const { players } = await start("A");
  for (const x of [-65, 64]) {
    game.placeFlag(players[0], blockAt({ x, y: fake.GROUND_Y, z: 0 }));
    assert.match(players[0].actionBar, /outside the arena/);
  }
  assert.equal(game.flagsLeft(), 60);
  assert.equal(fake.labels.length, 0);
});

test("the edge only shows to players close to it", async () => {
  const { players } = await start("A", "B");
  players[1].location = { x: 60, y: 65, z: 0 };
  game.showArenaEdge();
  assert.equal(players[0].particles, 0);
  assert.ok(players[1].particles > 0);
});

test("flags play the clue's sound", async () => {
  const { players, tnt } = await start("A");
  for (const offset of [3, 20, 60]) game.placeFlag(players[0], near(tnt, offset));
  assert.deepEqual(fake.worldSounds, ["random.fizz", "note.pling", "random.glass"]);
});

test("the wand starts a game, and stopping needs a second yes", async () => {
  const [player] = fake.resetFakes("A");
  game.resetRound();
  ui.presses.push(undefined);
  await game.openMenu(player);
  assert.equal(game.isRoundRunning(), false, "closing the menu does nothing");

  ui.presses.push(0, undefined);
  await game.openMenu(player);
  assert.equal(game.isRoundRunning(), false, "closing the choices does nothing");

  ui.presses.push(0, ui.SUBMIT);
  await game.openMenu(player);
  assert.equal(game.isRoundRunning(), true);

  for (const answers of [[0], [undefined], [1, 1], [1, undefined]]) {
    ui.presses.push(...answers);
    await game.openMenu(player);
    assert.equal(game.isRoundRunning(), true, `still running after ${answers}`);
  }
  ui.presses.push(1, 0);
  await game.openMenu(player);
  await settle();
  assert.equal(game.isRoundRunning(), false);
  assert.equal(fake.explosions.length, 0);
});

test("two events from one tap open the menu once", async () => {
  const [player] = fake.resetFakes("A");
  game.resetRound();
  ui.shown.length = 0;
  ui.presses.push(undefined);
  await Promise.all([game.openMenu(player), game.openMenu(player)]);
  assert.equal(ui.shown.length, 1);
});

test("an old start menu can't restart a game that is already running", async () => {
  const { players, tnt } = await start("A", "B");
  game.placeFlag(players[0], near(tnt, 5));
  await game.startRound(players[1]);
  assert.equal(game.flagsLeft(), 59);
});

/** Opens the wand menu, presses one button and returns the labels that were shown. */
async function press(player: unknown, button?: number): Promise<string[]> {
  ui.presses.push(button);
  await game.openMenu(player);
  return ui.buttons;
}
const FAR = { x: 900.5, y: 70, z: 900.5 };

test("the wand has no teleport before the first game", async () => {
  const [player] = fake.resetFakes("A");
  game.resetRound();
  assert.deepEqual(await press(player), ["Start game"]);
});

test("during a game the wand only teleports to the start, even for players already there", async () => {
  const { players } = await start("A", "B");
  const home = { ...players[0].location };
  assert.equal((await press(players[0]))[2], "Teleport to the game");
  players[1].location = FAR;
  players[1].dimension = { ...fake.overworld, id: "minecraft:nether" };
  await press(players[1], 2);
  assert.deepEqual(players[1].location, home);
  assert.equal(players[1].dimension.id, "minecraft:overworld");
  assert.equal(game.isRoundRunning(), true);
  assert.equal(fake.loadedAreas.size, 0);
});

test("after everyone leaves, the wand goes to the last start, then the last TNT", async () => {
  const { players, tnt } = await start("A");
  const home = { ...players[0].location };
  game.resetRound();
  players[0].location = FAR;
  assert.equal((await press(players[0], 1))[1], "Teleport to the last game");
  assert.deepEqual(players[0].location, home);
  assert.equal((await press(players[0], 1))[1], "Teleport to the last TNT");
  assert.deepEqual(players[0].location, { x: tnt.x + 0.5, y: tnt.y + 1, z: tnt.z + 0.5 });
  assert.equal(game.isRoundRunning(), false);
});

test("teleporting lands on the ground if the place was dug up or built on", async () => {
  const { players } = await start("A");
  game.resetRound();
  for (const [from, to, typeId, expected] of [
    [60, 64, "air", 60],
    [60, 67, "stone", 68],
  ] as const) {
    for (let y = from; y <= to; y++) fake.setBlock({ x: 0, y, z: 0 }, typeId);
    players[0].location = FAR;
    await press(players[0], 1);
    assert.equal(players[0].location.y, expected);
  }
});

test("two players can teleport at the same time", async () => {
  const { players } = await start("A", "B");
  const home = { ...players[0].location };
  players[0].location = players[1].location = FAR;
  await Promise.all([press(players[0], 2), press(players[1], 2)]);
  assert.deepEqual([players[0].location, players[1].location], [home, home]);
});

const UNDERGROUND = { underground: true, digCostsFlags: false };
const FLAG_PENALTY = { underground: false, digCostsFlags: true };

test("underground, the TNT is 1 to 8 blocks down in natural ground, with 80 flags", async () => {
  const depths = new Set<number>();
  for (let i = 0; i < 200; i++) {
    const { players, tnt } = await startWith(UNDERGROUND, "A");
    depths.add(fake.GROUND_Y - tnt.y);
    assert.equal(game.flagsLeft(), 80);
    if (i > 0) continue;
    game.placeFlag(players[0], blockAt({ ...tnt, y: fake.GROUND_Y }));
    assert.equal(game.isRoundRunning(), true, "flagging the ground above isn't enough");
    game.placeFlag(players[0], blockAt(tnt));
    assert.match(players[0].title, /found it/);
  }
  assert.deepEqual(
    [...depths].sort((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 8]
  );
});

test("underground, the TNT is never in a cave's air or a built block", async () => {
  const [player] = fake.resetFakes("A");
  game.resetRound();
  // Only the block 5 down is natural.
  const { getBlock } = fake.overworld;
  fake.overworld.getBlock = (location: Position) => {
    const block = getBlock(location);
    const typeId = location.y % 2 ? "minecraft:air" : "minecraft:oak_planks";
    if (location.y < fake.GROUND_Y && location.y !== fake.GROUND_Y - 5)
      Object.defineProperty(block, "typeId", { value: typeId });
    return block;
  };
  try {
    await game.startRound(player, UNDERGROUND);
    game.revealTnt();
    assert.equal(fake.labels.pop().location.y - 1.75, fake.GROUND_Y - 5);
  } finally {
    fake.overworld.getBlock = getBlock;
  }
});

test("with the flag penalty, a digger costs 10% of the flags but can still win", async () => {
  for (const [underground, left] of [
    [false, 54],
    [true, 72],
  ] as const) {
    const { players, tnt } = await startWith({ underground, digCostsFlags: true }, "A");
    game.digUpTnt(players[0]);
    assert.equal(players[0].deaths, 1);
    assert.equal(game.flagsLeft(), left);
    assert.equal(fake.explosions.length, 0);
    game.placeFlag(players[0], blockAt(tnt));
    assert.match(players[0].title, /found it/);
  }
});

test("a penalty that takes the last flags explodes the TNT once", async () => {
  const { players } = await startWith(FLAG_PENALTY, "A");
  for (let i = 0; i < 9; i++) game.digUpTnt(players[0]);
  assert.equal(game.flagsLeft(), 6);
  assert.equal(game.isRoundRunning(), true);
  game.digUpTnt(players[0]);
  await settle();
  assert.equal(game.isRoundRunning(), false);
  assert.equal(fake.explosions.length, 1);
});

test("flags run out sooner after a penalty", async () => {
  const { players, tnt } = await startWith(FLAG_PENALTY, "A");
  game.digUpTnt(players[0]);
  for (let i = 1; i <= 53; i++) game.placeFlag(players[0], near(tnt, i));
  assert.equal(game.flagsLeft(), 1);
  game.placeFlag(players[0], near(tnt, 54));
  await settle();
  assert.equal(fake.explosions.length, 1);
});

test("the start screen uses the choices and remembers them", async () => {
  const { players } = await start("A");
  game.stopRound(players[0]);
  ui.presses.push(0, [1, 1]);
  await game.openMenu(players[0]);
  assert.deepEqual(ui.defaults, [0, 0]);
  assert.equal(game.flagsLeft(), 80);
  game.digUpTnt(players[0]);
  assert.equal(game.flagsLeft(), 72);

  game.stopRound(players[0]);
  ui.presses.push(0, ui.SUBMIT);
  await game.openMenu(players[0]);
  assert.deepEqual(ui.defaults, [1, 1]);
  assert.equal(game.flagsLeft(), 80);
});
