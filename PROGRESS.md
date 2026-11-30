# Progress

**Start every session here.** Work in small steps: one step per session. At the end of a step, update this file
(log, current state, next step), then start a new session. Read the other docs only when the step needs them:
`plan.md` is the brief, `prompt.md` the asset pipeline, `art/README.md` lists where art files go, and `README.md`
has commands and controls.

## How things work

- **Run:** Herd serves the built `dist/` at https://aoe-tower-defense.test, so run `npm run build` (or
  `npm run watch`) after every change. For hot reload use `npm run dev` (http://127.0.0.1:5192).
- **Check:** `npm test` runs the sim purity, determinism and map tests (under 1 s). `npm run balance` plays all
  16 civ matchups headless (about 1 min); `npm run balance:log` prints a wave-by-wave log
  (`ATT= DEF= SEED= DIFF=`).
- **Look:** `node tools/shot.mjs "<url>" out.png '[{"wait":3000},{"eval":"…"}]'` takes a headless screenshot.
  Add `?debug` for `window.__game`.
- **Useful URLs:** `?civ=britons` skips the menus; `?bot` lets the scripted defender play; `?wave=N` starts later
  (with a resource boost, not balanced); `?speed=4` speeds up the game; `?stress=36&stressUnit=man_at_arms` shows
  one unit type on both teams.
- **Game-pack-generator** (the art agent): all messages go through `~/Desktop/aoe-prompts/coms/`
  (`<TOPIC>.md` → `<TOPIC>-REPLY.md`, deliveries in subfolders; see its `README.md`). Copies of decisions are
  kept in `art/`. The sheets and prompt `.txt` files are in `~/Desktop/aoe-prompts/`.
- **Git:** remote `origin` = github.com/marceli-to/aoe-tower-defense, branch `main`. Commit or push only when
  asked.

## Decisions (don't re-open without a reason)

- Working title **Bastion of Ages**. Never "Age of Empires" anywhere public.
- **Units: Heerschar look (`lowpoly` style from game-pack-generator), one body per line, upgrades shown by gear**
  (decided 2026-11-30, `art/ROSTER-LOWPOLY.md`). Team colour on palette cell 17 (no masks). The roster table
  (unit → body + weapon/shield) is in that file. Earlier routes were dropped: pre-rendered sprites, then
  sheet-painted `rts` GLBs. The game uses it since 2026-11-30 (`src/view/models/catalog.ts`); the mask
  recolouring and the `rts` GLBs are deleted.
- **Camera** is fixed orthographic, 30° elevation and 45° azimuth, 3 zoom steps. It pans with arrows, the screen
  edge or middle-drag, **not WASD**: the command grid uses the Q W E R T / A S D F G / Z X C V B keys.
- The tower line (watch → guard → keep) stays 1×1, so upgrades never change the footprint.
- **Wood comes from the trees** (100 per tree; felled trees disappear and open their tile). There are no log stacks.
- Units hidden behind trees or buildings (not behind other units) show as a team-coloured silhouette
  (`SilhouettePass` in `src/view/post.ts`; occluders are on `OCCLUDER_LAYER`).
- A building may not seal off a resource, a unit, the Town Center or a lane end (`placeError` in `src/sim/commands.ts`).
- Every tuning number lives in `src/data/`. The sim (`src/sim/`) stays pure (enforced by a test).

## Current state

- Plan milestones **0–9 done** and playable end to end on placeholders. Milestone 11 (juice and audio) is partly
  done; milestone 12 (balance) has its harness.
- **Perf:** 200 animated GLB units at 60 fps on this Mac. Not yet checked on an integrated-GPU laptop.
- **Balance** (Standard, scripted defender, 2 seeds): 28/32 wins; every matchup has at least one win.
- **Art in the game:** every unit uses its roster body (`public/models/placeholder/gpg/`). Stand-ins until the
  generator delivers: spear, pike and javelin → short sword; short bow and longbow → crossbow; horse and ram built
  in code. Rogue (skirmisher, scout) and paladin (knight, teutonic knight) show no team colour yet: that's the
  pending team-cell check.
- **Waiting on the generator** (`coms/ROSTER-LOWPOLY.md`), in order: team-cell check on farmer, villager, rogue
  and paladin; spear, pike, javelin, short bow and longbow props; the ram; clips (bow, throw, villager work);
  a horse proposal in `RIDERS.md`. **Marcel decides on the Quaternius horse licence** (no redistribution since 2026).
- **Not committed:** the work since `042c296` (wood from trees, silhouettes, units batch 1, lowpoly switch).

## Next step

When a delivery arrives in `coms/` (team-cell re-exports, then the new weapon props): copy the files into
`public/models/placeholder/gpg/`, swap the stand-ins in `src/view/models/catalog.ts`, check with
`?stress=36&stressUnit=<id>`, and reply in `coms/` with screenshots. If nothing has arrived, pick one item from the
backlog (first: a hand playtest per civ).

## Backlog

1. Playtest a full game by hand on Standard per civ; tune `src/data/*.ts` with the harness. Plan §14 wants every
   matchup winnable on Standard.
2. Wire the horse GLB (`unit_horse.glb` with a `saddle` point) when it exists. Riders still sit on the horse built
   in code.
3. Props from the generator: read their `muzzle` / `banner` points (today the placeholder heights are used).
4. Missing CC0 sounds: war horn, construction hammering, collapse, age-up fanfare, villager acknowledgements,
   gallop, ram thud, mangonel release.
5. Draft screen: a 3D preview of each unique unit.
6. Phase 2 (plan §13): more maps with a Tiled import, walls and mazing, +2 civs, endless mode, hotseat.

## Log

- **2026-11-30 · first build.** Scaffolded from Heerschar and Tin Wolf. Built the pure TS sim (lanes, A*, combat
  with damage types and armour, 7 towers, economy, ages, 4 civs, adaptive attacker bot, 20 waves), the Three.js
  view (iso camera, splat terrain, decor, placeholder models, fx, overlay), the Vue HUD (draft, top bar, minimap,
  selection, command grid, scout report, end screen), the balance harness, art prompts and the art handoff.
  Herd linked and secured. Pushed to GitHub.
- **2026-11-30 · balance and fixes.** The bot was walling its own villagers into a wood pocket: added the "would
  block the way" rule and a cool-down after failed pathfinding. Improved the scripted defender (rebalances
  villagers, trains an army, repairs). Trimmed Britons archer range. Wins went from 3/32 to 25/32.
- **2026-11-30 · unit look.** The generator asked: sprites or 3D? Built a sprite renderer and tested the sprite
  man-at-arms, then two 3D versions. Marcel picked the sheet-painted 3D GLB; the sprite code and files were
  removed. Added team-mask recolouring. Sent `UNITS-3D-DECISION.md` to the generator. Set up `coms/` as the
  message folder.
- **2026-11-30 · wood from trees.** The four log stacks were hidden behind trees in front of the camera, so Marcel
  couldn't find wood. Every tree is now a wood source (right-click a tree with villagers); felled trees vanish and
  open a path. Added team-coloured silhouettes for units hidden behind trees or buildings. Balance 28/32.
  Fix: silhouettes first tinted every unit (two draws of the same mesh at equal depth); now only a tree or
  building clearly in front of a unit triggers one.
- **2026-11-30 · units batch 1.** Man-at-arms (re-export with mask and round shield), militia and long swordsman
  from `coms/units/` (now `coms/archive/2-rts-sheet-painted/`) are in. Mask recolouring now maps lightness relative to the generator's team blue `#2E4A73`.
  Replied in `UNITS-2-REPLY.md` (archived).
- **2026-11-30 · change of course: lowpoly roster.** Marcel prefers the Heerschar figures. Decided: the `lowpoly`
  style and one body per line (8 roles, all bodies already exist in the generator's workspace). Request sent as
  `coms/ROSTER-LOWPOLY.md`. Cleaned up `coms/`: the sprite and `rts` topics moved to `coms/archive/`.
- **2026-11-30 · lowpoly roster in the game.** Copied farmer, villager, rogue and paladin from the generator's
  workspace; `catalog.ts` now follows the roster table (villagers alternate farmer / villager by id). Deleted the
  `rts` GLBs and masks, the mask and blue-hue recolouring and the unlit material path. Updated `plan.md` §12,
  `prompt.md` §0–2 and `art/README.md`.
