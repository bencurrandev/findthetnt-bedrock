# TNT Hunt for Minecraft Bedrock: handoff

## Goal
Rebuild the Java data pack https://github.com/blockerlocker/findthetnt as a Bedrock
behaviour pack using the Script API (TypeScript, from Microsoft's ts-starter). It is a rewrite, not a conversion.

## Audience and setup
- Kids aged 9 and 6. The 9-year-old also plays with friends aged 9-10.
- Devices: iPads and Switch. Development is on a Windows 11 laptop.
- Local multiplayer first, then my son's Realm.
- A dedicated world used only for this game.

## Original game (summary)
- One block is secretly TNT. Players place flags; a failed flag shows the distance
  (or hot/cold). Flagging the TNT block wins. Mining it explodes it and loses.
- Modes: guess limit (default 24) or timed. Default play area 64x64.
- Hot/cold labels show "#<guess number>", a coloured word, and "(CLOSEST)" on the
  nearest flag so far. The colour bands scale with the play area size.

## First version: agreed design
- Team play: shared flags, win or lose together.
- Normal world generation in survival, not a flat arena.
- Arena is 128x128, placed at random around whoever starts the game, so they could be
  anywhere inside it but at least 10 blocks from the edge.
- The TNT is hidden at the surface only. No digging is needed yet.
- Guess-limit mode only.
- Flags show the guess number and a colour-coded hot/cold word. Never show the
  number of blocks.
- 60 shared flags to start with, because the kids use about 50. Lower it as they improve.
- Flagging the TNT wins.
- Everyone has a game wand that can't be lost. It opens a Start/Stop menu, and Stop asks
  "Are you sure?". No typed commands.
- Hot flags sizzle, warm flags ring and cold flags crack like ice.
- Purple particles show the arena edge to players near it. Flags outside are refused
  without using one up.
- Each block can only be flagged once. Trying again plays an error sound and places nothing.
- When the last player leaves the world, the game resets: flags, TNT and helpers.
  Only the last start and TNT positions are kept, for the wand's teleport.
- The wand menu can teleport. During a game it goes to that game's start, never the TNT.
  With no game running it goes to the last start, or to the last TNT if the player is
  already within 16 blocks of the start.
- Keep the default dark label background.
- Always daytime, and no hostile mobs (Peaceful difficulty). Nothing is lost on death.
- Players must always have the flag item, including after respawning.
- The TNT is never under water.

### Clue scale (distances at 128x128, scaling with arena size)
| Clue | Colour | Distance in blocks |
|---|---|---|
| HOT! | dark red | 0-4 |
| HOT | red | 4-12 |
| WARM | orange | 12-24 |
| WARM | yellow | 24-48 |
| COOL | cyan | 48-96 |
| COLD | blue | 96+ |

### Digging up the TNT
- The player who dug it is knocked out (bang and smoke, no crater) and respawns as a
  helper, who can scout but not place flags. They keep their items.
- The block goes straight back, looking like normal ground. The TNT stays in the same
  place and all flags stay valid, so the rest of the team can still win.
- The digger can tell the others where it is. That is allowed.
- The real explosion happens when the flags run out. It also happens if everyone is a
  helper, so digging it up in a solo game loses straight away.

## Proposed details (suggested, not specifically confirmed)
- The ground around the TNT is saved just before the blast and put back when the next
  round starts, even after quitting. Holes that players dig elsewhere stay.
- Final blast has power 10, smaller than the original's 32.
- Players who die respawn where the round started.
- If the TNT's block falls (sand or gravel), the TNT moves down with it.
- The TNT replaces a natural ground block, never water, leaves or tree trunks.
- Keep the "(CLOSEST)" label.
- Don't switch players to spectator at game over, as the original does.

## Underground mode (first version)
- Pressing Start game opens a "New game" screen with two choices. It remembers the last ones;
  the first time, it is surface and helper.
- Where: on the surface (as before, 60 flags), or underground (80 flags). For now, underground
  is 1 to 8 blocks below the surface, to introduce digging. Change `MAX_DEPTH` in
  `scripts/round.ts` to go deeper.
- If someone digs up the TNT: they become a helper (as before), or the team loses 10% of its
  flag total (6 or 8). With the penalty the digger is still knocked out and respawns at the
  start, but can keep flagging. The TNT stays where it is. If no flags are left, it explodes.
- The TNT can be in solid ground or cave walls and floors, but only in natural blocks.
- Players start with no tools, and there is no time limit. Smelting iron or raiding a nearby
  village for ingots is part of the game.
- Clues are unchanged. Distance already includes depth. No "up" or "down" hint at first.

## Later
- Underground mode deeper than 8 blocks: 32 blocks down, then 64.
- Hostile mobs as a difficulty setting.
- A "Large" 256x256 arena in the wand menu, with more flags.
- Timed mode, competition mode, difficulty levels, other arena sizes.

## Bedrock differences that matter
- No Java command storage, macros, dialogs or text display entities.
- Floating text is available instead: `TextPrimitive`, added through
  `world.primitiveShapesManager`. Listed in the docs under `@minecraft/server` 2.8.0
  and in the stable API. It faces the player and shows through blocks by default.
- Item frames are blocks, not entities, so flags are a flag item used on a block, with
  floating text above it.
- Use stable Script API modules; check current versions in the official docs.

## Progress
- Step 1, project setup: done.
- Step 2, flags with floating labels: tested on the laptop, iPads and Switch. All colours
  are readable. Labels disappear when the world is reopened, which is what we want.
- Step 3, hidden TNT and real clues: tested in the game. Hiding is instant and the clues
  feel right. The kids use about 50 flags a round so far. Respawning with the
  flag and keeping the TNT out of water are also confirmed.
- Step 4, game rules (shared flags, running out, helpers, explosion):
  tested in the game. The blast size and 60 flags are both right, and the kids have won
  rounds on their own.
- Crater repair: tested in the game. Clearing dropped items from the crater
  is also confirmed.
- Step 5, wand menu, sounds, arena edge: tested in the game, with no slowdown.
- Random start position in the arena: tested in the game. Difficulty feels right.
- Step 6, full play test and the Realm: done. The kids have played it on the Realm.
- Works alongside the Villager News add-on, including in a village. Starting a game in its
  Santa dimension was refused with the Overworld message, as intended.
- Wand teleport (version 0.2.0): tested in the game, works great.
- Underground mode and the flag penalty (version 0.3.0): built and passes simulated tests, not
  yet tried in the game.

## Working on it
- `npm run local-deploy` builds and copies the pack into Minecraft on the laptop.
- `npm test` checks the rules and plays simulated rounds. `npm run lint` checks the code style.
- `npm run mcaddon` makes `dist/packages/tnt_hunt_v<version>.mcaddon`.
- Raise the version for every build that goes to the iPads or Realm, or Minecraft ignores it. It is in
  `scripts/version.ts`, `package.json` and both manifests (numbers and description). `npm test` checks they match.
- For testing: `/scriptevent tnthunt:reveal` shows where the TNT is and `/scriptevent tnthunt:stop`
  ends the round (both need cheats on).
## Install and test notes (verify before relying on them)
- Import the pack on the iPad (Switch can't import files); Switch gets it on joining.
- On the Realm, upload to an empty world slot. Only one slot is active at a time.
- Kids' Microsoft accounts need multiplayer/Realms permission; Switch online play
  needs Nintendo Switch Online.
- Adding a behaviour pack usually disables achievements for that world.
- Joining the laptop's world from the iPads and Switch works.

## Licence
The original repo has no licence file: keep the port for family use, or ask the
author before sharing it.
