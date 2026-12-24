import { system, world } from "@minecraft/server";
import { FLAG_ID, ensureFlag } from "./flag-item";
import { placeFlag, resetRound, revealTnt, startRound } from "./round";
import { setUpWorld } from "./world-setup";

world.afterEvents.worldLoad.subscribe(setUpWorld);

world.beforeEvents.playerInteractWithBlock.subscribe((event) => {
  if (event.itemStack?.typeId !== FLAG_ID) return;
  event.cancel = true;
  // Holding the button repeats this event; only the first press counts.
  if (!event.isFirstEvent) return;

  const { block, player } = event;
  // The world can't be changed inside a "before" event, so wait until it ends.
  system.run(() => {
    // Sneaking to start is temporary, until the game has a menu.
    if (player.isSneaking) void startRound(player);
    else placeFlag(player, block);
  });
});

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  // This runs on joining and after every death.
  ensureFlag(player);
  if (!initialSpawn) return;
  player.sendMessage("§eTNT Hunt: sneak and use the flag on a block to start a round. Then flag blocks to get clues!");
});

// When the last player leaves, forget the round so the next visit starts fresh.
world.afterEvents.playerLeave.subscribe(() => {
  system.run(() => {
    if (world.getAllPlayers().length === 0) resetRound();
  });
});

// Testing only: "/scriptevent tnthunt:reveal" shows where the TNT is.
system.afterEvents.scriptEventReceive.subscribe(({ id }) => {
  if (id === "tnthunt:reveal") revealTnt();
});
