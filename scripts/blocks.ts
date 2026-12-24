/** Which blocks can hide the TNT. No Minecraft imports, so it can be unit tested. */
const withPrefix = (names: string): string[] =>
  names
    .trim()
    .split(/\s+/)
    .map((name) => `minecraft:${name}`);

/** Natural ground that the TNT can be hidden in. */
export const GROUND_BLOCKS: ReadonlySet<string> = new Set(
  withPrefix(`
    grass_block dirt coarse_dirt dirt_with_roots podzol mycelium mud clay moss_block pale_moss_block
    sand red_sand gravel sandstone red_sandstone snow packed_ice blue_ice
    stone granite diorite andesite deepslate tuff calcite dripstone_block basalt smooth_basalt cinnabar sulfur
    coal_ore iron_ore copper_ore gold_ore redstone_ore lapis_ore diamond_ore emerald_ore
    hardened_clay white_terracotta light_gray_terracotta gray_terracotta black_terracotta brown_terracotta
    red_terracotta orange_terracotta yellow_terracotta lime_terracotta green_terracotta cyan_terracotta
    light_blue_terracotta blue_terracotta purple_terracotta magenta_terracotta pink_terracotta
  `)
);

/** Small plants and thin snow that sit on top of the ground. */
export const COVER_BLOCKS: ReadonlySet<string> = new Set(
  withPrefix(`
    short_grass tall_grass fern large_fern short_dry_grass tall_dry_grass deadbush bush firefly_bush red_shrub
    leaf_litter pink_petals wildflowers snow_layer moss_carpet pale_moss_carpet brown_mushroom red_mushroom
    dandelion golden_dandelion poppy blue_orchid allium azure_bluet red_tulip orange_tulip white_tulip pink_tulip
    oxeye_daisy cornflower lily_of_the_valley open_eyeblossom closed_eyeblossom
    sunflower lilac rose_bush peony sweet_berry_bush
  `)
);

const TREE_PATTERN = /(_leaves|_leaves_flowered|_log|_wood|:vine|:bee_nest|:cocoa|:pale_hanging_moss|_mushroom_block)$/;

export const isGround = (id: string): boolean => GROUND_BLOCKS.has(id);
export const isCover = (id: string): boolean => COVER_BLOCKS.has(id);

/** True if this ground can be reached from above, so not under water, ice or a building. */
export const canHideTnt = (groundId: string, aboveId: string): boolean => isGround(groundId) && isAboveGround(aboveId);

/** Blocks to look underneath when searching down from the sky for the ground. */
export const isAboveGround = (id: string): boolean => id === "minecraft:air" || isCover(id) || TREE_PATTERN.test(id);
