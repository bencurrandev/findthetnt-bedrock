import { ItemLockMode, ItemStack, Player } from "@minecraft/server";

export const FLAG_ID = "tnthunt:flag";
export const WAND_ID = "tnthunt:wand";

function createItem(id: string): ItemStack {
  const item = new ItemStack(id);
  // Players must never be without these, so they can't be dropped or lost on death.
  item.keepOnDeath = true;
  item.lockMode = ItemLockMode.inventory;
  return item;
}

function ensureItem(player: Player, id: string): void {
  const inventory = player.getComponent("minecraft:inventory")?.container;
  if (!inventory) return;

  for (let slot = 0; slot < inventory.size; slot++) {
    const item = inventory.getItem(slot);
    if (item?.typeId !== id) continue;
    // Replace items from older versions, which could be dropped or lost.
    if (!item.keepOnDeath || item.lockMode !== ItemLockMode.inventory) inventory.setItem(slot, createItem(id));
    return;
  }

  const leftover = inventory.addItem(createItem(id));
  if (leftover) {
    player.dimension.spawnItem(leftover, player.location);
    player.sendMessage("§cYour inventory is full. Make some space and pick up your flag and wand!");
  }
}

/** Makes sure the player is carrying a flag and a wand. */
export function ensureGameItems(player: Player): void {
  ensureItem(player, FLAG_ID);
  ensureItem(player, WAND_ID);
}
