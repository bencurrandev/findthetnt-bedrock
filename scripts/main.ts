import { system, world } from "@minecraft/server";
import { FLAG_ID, ensureFlag } from "./flag-item";
import {
  checkForFlaggers,
  digUpTnt,
  isRoundRunning,
  isTnt,
  placeFlag,
  resetRound,
  returnToArena,
  revealTnt,
  startRound,
  updateRound,
} from "./round";
import { setUpWorld } from "./world-setup";

const TICKS_PER_SECOND = 20;

world.afterEvents.worldLoad.subscribe(setUpWorld);
system.runInterval(updateRound, TICKS_PER_SECOND);

// The world can't be changed inside a "before" event, so these wait until it ends.
world.beforeEvents.playerInteractWithBlock.subscribe((event) => {
  if (event.itemStack?.typeId !== FLAG_ID) return;
  event.cancel = true;
  // Holding the button repeats this event; only the first press counts.
  if (!event.isFirstEvent) return;

  const { block, player } = event;
  system.run(() => {
    // Sneaking to start is temporary, until the game has a menu.
    if (player.isSneaking && !isRoundRunning()) void startRound(player);
    else placeFlag(player, block);
  });
});

world.beforeEvents.playerBreakBlock.subscribe((event) => {
  if (!isTnt(event.block)) return;
  event.cancel = true;
  const { player } = event;
  system.run(() => digUpTnt(player));
});

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  // This runs on joining and after every death.
  ensureFlag(player);
  if (initialSpawn) {
    player.sendMessage(
      "§eTNT Hunt: sneak and use the flag on a block to start a round. Then flag blocks to get clues!"
    );
  } else {
    returnToArena(player);
  }
});

world.afterEvents.playerLeave.subscribe(() => {
  system.run(() => {
    // When the last player leaves, forget the round so the next visit starts fresh.
    if (world.getAllPlayers().length === 0) resetRound();
    else checkForFlaggers();
  });
});

// Testing only: "/scriptevent tnthunt:reveal" shows the TNT and "/scriptevent tnthunt:stop" ends the round.
system.afterEvents.scriptEventReceive.subscribe(({ id }) => {
  if (id === "tnthunt:reveal") revealTnt();
  if (id === "tnthunt:stop") {
    resetRound();
    world.sendMessage("Round stopped.");
  }
});
