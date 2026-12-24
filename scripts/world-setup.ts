import { Difficulty, TimeOfDay, world } from "@minecraft/server";

/** Permanent daytime, no hostile mobs, and nothing lost on death. */
export function setUpWorld(): void {
  world.gameRules.doDayLightCycle = false;
  world.gameRules.keepInventory = true;
  world.setTimeOfDay(TimeOfDay.Noon);
  // Peaceful also removes hostile mobs that are already there, but keeps farm animals.
  world.setDifficulty(Difficulty.Peaceful);
}
