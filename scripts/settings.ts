import { world } from "@minecraft/server";

/** Choices made on the start screen. */
export interface GameSettings {
  /** Hide the TNT below the surface instead of in it. */
  underground: boolean;
  /** Digging up the TNT costs the team flags, instead of making the digger a helper. */
  digCostsFlags: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = { underground: false, digCostsFlags: false };

const UNDERGROUND_PROPERTY = "tnthunt:underground";
const DIG_PROPERTY = "tnthunt:dig_costs_flags";

/** The choices from the last game in this world. */
export function lastSettings(): GameSettings {
  return {
    underground: world.getDynamicProperty(UNDERGROUND_PROPERTY) === true,
    digCostsFlags: world.getDynamicProperty(DIG_PROPERTY) === true,
  };
}

export function rememberSettings({ underground, digCostsFlags }: GameSettings): void {
  world.setDynamicProperty(UNDERGROUND_PROPERTY, underground);
  world.setDynamicProperty(DIG_PROPERTY, digCostsFlags);
}
