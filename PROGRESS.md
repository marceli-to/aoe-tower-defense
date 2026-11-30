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
- **Units are 3D GLBs with the turnaround sheet painted on.** The material is unlit; the game's sun only casts
  shadows. The attacker's red comes from `unit_<id>.mask.png`, or from recolouring blue pixels when there is no
  mask. Pre-rendered sprites were tried and dropped: at game size they look about the same, and the GLB has real
  shadows, smooth motion and about 1 MB instead of about 70 MB of GPU memory.
- **Camera** is fixed orthographic, 30° elevation and 45° azimuth, 3 zoom steps. It pans with arrows, the screen
  edge or middle-drag, **not WASD**: the command grid uses the Q W E R T / A S D F G / Z X C V B keys.
- The tower line (watch → guard → keep) stays 1×1, so upgrades never change the footprint.
- A building may not seal off a resource, a unit, the Town Center or a lane end (`placeError` in `src/sim/commands.ts`).
- Every tuning number lives in `src/data/`. The sim (`src/sim/`) stays pure (enforced by a test).

## Current state

- Plan milestones **0–9 done** and playable end to end on placeholders. Milestone 11 (juice and audio) is partly
  done; milestone 12 (balance) has its harness.
- **Perf:** 200 animated GLB units at 60 fps on this Mac. Not yet checked on an integrated-GPU laptop.
- **Balance** (Standard, scripted defender, 2 seeds): 25/32 wins. Mongols → Britons is the only matchup without a
  win (lost at waves 18 and 20). Britons is the weakest defender.
- **Art in the game:** the man-at-arms (`public/models/units/unit_man_at_arms.glb`, no mask yet). Everything else
  is still a placeholder (gpg figures, buildings built in code, procedural terrain and icons).
- **Waiting on the generator:** a reply to `coms/UNITS-3D-DECISION.md`, then, in order: sheet 16 (weapons and
  shields), a man-at-arms mask, militia (02), long swordsman (03), then the rest in sheet order.
- **Not committed:** everything since the first push (the sprite test, the 3D man-at-arms, coms, this file).

## Next step

When a delivery arrives in `coms/`: copy it into `public/models/units/`, check it in the game
(`?stress=36&stressUnit=<id>`, zoomed in), and reply in `coms/` with screenshots.
If nothing has arrived, pick one item from the backlog.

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
