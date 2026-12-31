import { system, world } from "@minecraft/server";
import { FLAG_ID, WAND_ID, ensureGameItems } from "./game-items";
import { openMenu } from "./menu";
import {
  checkForFlaggers,
  digUpTnt,
  isRoundRunning,
  isTnt,
  placeFlag,
  resetRound,
  returnToArena,
  revealTnt,
  showArenaEdge,
  updateRound,
} from "./round";
import { setUpWorld } from "./world-setup";

const TICKS_PER_SECOND = 20;
const EDGE_TICKS = 10;

world.afterEvents.worldLoad.subscribe(setUpWorld);
system.runInterval(updateRound, TICKS_PER_SECOND);
system.runInterval(showArenaEdge, EDGE_TICKS);

// The world can't be changed inside a "before" event, so these wait until it ends.
world.beforeEvents.playerInteractWithBlock.subscribe((event) => {
  const itemId = event.itemStack?.typeId;
  if (itemId !== FLAG_ID && itemId !== WAND_ID) return;
  event.cancel = true;
  // Holding the button repeats this event; only the first press counts.
  if (!event.isFirstEvent) return;

  const { block, player } = event;
  system.run(() => {
    if (itemId === WAND_ID) void openMenu(player);
    else placeFlag(player, block);
  });
});

// The wand also works when it isn't pointed at a block.
world.beforeEvents.itemUse.subscribe((event) => {
  if (event.itemStack.typeId !== WAND_ID) return;
  event.cancel = true;
  const { source } = event;
  system.run(() => void openMenu(source));
});

world.beforeEvents.playerBreakBlock.subscribe((event) => {
  if (!isTnt(event.block)) return;
  event.cancel = true;
  const { player } = event;
  system.run(() => digUpTnt(player));
});

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  // This runs on joining and after every death.
  ensureGameItems(player);
  if (initialSpawn) {
    player.sendMessage(
      isRoundRunning()
        ? "§eTNT Hunt: a game is running! Use the wand to teleport to it."
        : "§eTNT Hunt: use the wand to start a game. Then flag blocks to get clues!"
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
