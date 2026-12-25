import { Player } from "@minecraft/server";
import { ActionFormData, MessageFormData } from "@minecraft/server-ui";
import { flagsLeft, isRoundRunning, startRound, stopRound } from "./round";

/** Players with the menu open. One tap of the wand can send two events, so this stops it opening twice. */
const menuOpen = new Set<string>();

async function showStartMenu(player: Player): Promise<void> {
  const { selection } = await new ActionFormData()
    .title("TNT Hunt")
    .body("Find the hidden TNT before your team runs out of flags!\n\nThe arena will appear somewhere around you.")
    .button("Start game")
    .show(player);
  if (selection === 0) await startRound(player);
}

async function showStopMenu(player: Player): Promise<void> {
  const { selection } = await new ActionFormData()
    .title("TNT Hunt")
    .body(`A game is running. Flags left: ${flagsLeft()}`)
    .button("Keep playing")
    .button("Stop game")
    .show(player);
  if (selection !== 1) return;

  const answer = await new MessageFormData()
    .title("Stop the game?")
    .body("Are you sure? This ends the game for everyone.")
    .button1("Stop game")
    .button2("Keep playing")
    .show(player);
  if (answer.selection === 0) stopRound(player);
}

export async function openMenu(player: Player): Promise<void> {
  const { id } = player;
  if (menuOpen.has(id)) return;
  menuOpen.add(id);
  try {
    await (isRoundRunning() ? showStopMenu(player) : showStartMenu(player));
  } catch (error) {
    console.warn(`The menu closed unexpectedly: ${error}`);
  } finally {
    menuOpen.delete(id);
  }
}
