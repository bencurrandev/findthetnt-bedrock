import { ItemLockMode, ItemStack, Player } from "@minecraft/server";

export const FLAG_ID = "tnthunt:flag";

function createFlag(): ItemStack {
  const flag = new ItemStack(FLAG_ID);
  // Players must never be without a flag, so it can't be dropped or lost on death.
  flag.keepOnDeath = true;
  flag.lockMode = ItemLockMode.inventory;
  return flag;
}

/** Makes sure the player is carrying a flag. */
export function ensureFlag(player: Player): void {
  const inventory = player.getComponent("minecraft:inventory")?.container;
  if (!inventory) return;

  for (let slot = 0; slot < inventory.size; slot++) {
    const item = inventory.getItem(slot);
    if (item?.typeId !== FLAG_ID) continue;
    // Replace flags from older versions, which could be dropped or lost.
    if (!item.keepOnDeath || item.lockMode !== ItemLockMode.inventory) inventory.setItem(slot, createFlag());
    return;
  }

  const leftover = inventory.addItem(createFlag());
  if (leftover) {
    player.dimension.spawnItem(leftover, player.location);
    player.sendMessage("§cYour inventory is full. Make some space and pick up your flag!");
  }
}
