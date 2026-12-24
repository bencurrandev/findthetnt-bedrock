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
- Arena is 128x128.
- The TNT is hidden at the surface only. No digging is needed yet.
- Guess-limit mode only.
- Flags show the guess number and a colour-coded hot/cold word. Never show the
  number of blocks.
- Flagging the TNT wins.
- Each block can only be flagged once. Trying again plays an error sound and places nothing.
- When the last player leaves the world, the game resets: flags, TNT and helpers.
  Nothing is saved between visits.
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
- 24 shared flags, as in the original.
- The arena is centred on whoever starts the game. Each round starts somewhere fresh,
  because a normal world can't easily be reset after an explosion.
- Final blast smaller than the original's (explosion power 32).
- The TNT replaces a natural ground block, never water, leaves or tree trunks.
- Keep the "(CLOSEST)" label.
- One "game wand" item opens a menu (Start, Stop, settings). No typed commands.
- Don't switch players to spectator at game over, as the original does.

## Later
- Hide the TNT underground, up to 32 blocks down, then try 64. Any natural block can
  be the TNT. Players craft their own digging tools. Probably needs more flags.
- Hostile mobs as a difficulty setting.
- Timed mode, competition mode, difficulty levels, other arena sizes.
- If the kids dig everywhere on purpose, make digging up the TNT cost some flags.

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
  feel right. The kids use about 50 flags a round so far. Fixes for night, mobs, flags
  lost on death and TNT under water are built but not yet tested in the game.
- Step 4, game rules: 24 shared flags, running out, helpers, explosion.
- Step 5, wand menu, sounds, arena edge.
- Step 6, full play test, then the Realm.

## Working on it
- `npm run local-deploy` builds and copies the pack into Minecraft on the laptop.
- `npm test` checks the clue and block rules. `npm run lint` checks the code style.
- `npm run mcaddon` makes `dist/packages/tnt_hunt.mcaddon`.
- Temporary: sneak and use the flag to start a round.
  `/scriptevent tnthunt:reveal` shows where the TNT is (needs cheats on).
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
