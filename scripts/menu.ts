import { Player } from "@minecraft/server";
import { ActionFormData, MessageFormData, ModalFormData } from "@minecraft/server-ui";
import { MAX_DEPTH, flagsLeft, isRoundRunning, startRound, stopRound } from "./round";
import { lastSettings } from "./settings";
import { destinationFor, teleportTo } from "./teleport";
import { VERSION } from "./version";

/** Players with the menu open. One tap of the wand can send two events, so this stops it opening twice. */
const menuOpen = new Set<string>();

/** Asks how to play, with the last game's choices already picked. */
async function showGameChoices(player: Player): Promise<void> {
  const last = lastSettings();
  const { formValues } = await new ModalFormData()
    .title("New game")
    .dropdown("Where is the TNT hidden?", ["On the surface", `Underground (up to ${MAX_DEPTH} blocks down)`], {
      defaultValueIndex: Number(last.underground),
    })
    .dropdown("If someone digs up the TNT", ["They become a helper", "The team loses 10% of its flags"], {
      defaultValueIndex: Number(last.digCostsFlags),
    })
    .submitButton("Start game")
    .show(player);
  if (!formValues) return;
  const [place, digRule] = formValues;
  await startRound(player, { underground: place === 1, digCostsFlags: digRule === 1 });
}

async function showStartMenu(player: Player): Promise<void> {
  const destination = destinationFor(player, false);
  const form = new ActionFormData()
    .title("TNT Hunt")
    .body(
      `Find the hidden TNT before your team runs out of flags!\n\nThe arena will appear somewhere around you.\n\n§7Version ${VERSION}`
    )
    .button("Start game");
  if (destination) form.button(destination.label);
  const { selection } = await form.show(player);
  if (selection === 0) await showGameChoices(player);
  if (selection === 1 && destination) await teleportTo(player, destination);
}

async function showStopMenu(player: Player): Promise<void> {
  const destination = destinationFor(player, true);
  const form = new ActionFormData()
    .title("TNT Hunt")
    .body(`A game is running. Flags left: ${flagsLeft()}`)
    .button("Keep playing")
    .button("Stop game");
  if (destination) form.button(destination.label);
  const { selection } = await form.show(player);
  if (selection === 2 && destination) await teleportTo(player, destination);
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
