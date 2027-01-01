import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { VERSION } from "../scripts/version.ts";

const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));

// Minecraft only replaces an installed pack if every part has a higher version, so they must move together.
test("the same version is used everywhere", () => {
  assert.equal(readJson("package.json").version, VERSION);
  const numbers = VERSION.split(".").map(Number);
  const behavior = readJson("behavior_packs/tnt_hunt/manifest.json");
  const resources = readJson("resource_packs/tnt_hunt/manifest.json");
  for (const { header, modules } of [behavior, resources]) {
    assert.deepEqual(header.version, numbers);
    assert.ok(header.description.endsWith(`Version ${VERSION}`));
    for (const module of modules) assert.deepEqual(module.version, numbers);
  }
  const link = behavior.dependencies.find(({ uuid }: { uuid?: string }) => uuid === resources.header.uuid);
  assert.deepEqual(link.version, numbers);
});
