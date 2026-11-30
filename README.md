# Bastion of Ages

A hybrid tower defence in the look of a classic late-90s isometric RTS: build towers along two
roads, train a small army, gather with villagers, advance through four ages and hold the Town
Center against twenty waves from an adaptive bot. Working title; the full brief is `plan.md`,
the asset pipeline `prompt.md`, progress, decisions and the next step `PROGRESS.md` (start every session there).

Vite + TypeScript + Three.js 0.187 (battlefield) + Vue 3 + Tailwind 4 (UI), Vitest, zod. Built on
the Heerschar and Tin Wolf code (see `CREDITS.md`).

## Run it

```sh
npm install
npm run build          # Herd serves dist/ at https://aoe-tower-defense.test
npm run watch          # …or rebuild dist/ on every change
npm run dev            # Vite dev server with hot reload: http://127.0.0.1:5192
npm test               # sim tests (purity, determinism, data)
npm run balance        # headless balance harness: every civ matchup (RUNS=n DIFF=hard)
```

Herd: the site is a link to `dist/` (`herd link aoe-tower-defense` inside `dist/`, then
`herd secure aoe-tower-defense`), the same setup as Tin Wolf.

### URL parameters

`?seed=123` · `?civ=britons` (skip the menus, play that civ) · `?att=mongols` (attacker civ) ·
`?diff=easy|standard|hard` · `?wave=10` (start later, with matching ages and a resource boost) ·
`?bot` (the scripted defender plays) · `?debug` (fps, `window.__game`) · `?speed=4` (debug game speed) ·
`?stress=200` (perf spike: 200 animated attackers).

## Controls

| | |
|---|---|
| Left click / drag | select (drag picks soldiers over villagers; double-click or Ctrl-click: all of that type on screen) |
| Right click | move · attack · gather (villagers on a resource) · repair (villagers on a damaged building) · rally point (building selected) |
| Q W E R T / A S D F G / Z X C V B | the command grid, by position |
| Arrow keys, screen edge, middle-drag | pan · mouse wheel or +/− zoom (3 steps) |
| Ctrl+1–9 / 1–9 | set / recall control group (press twice to jump there) |
| H | Town Center · `.` next idle villager · Enter ready (send the wave now) · Delete demolish · Esc cancel · Pause/F3 pause |

Nothing selected or villagers selected shows the build menu.

## Layout

```
src/core     loop, seeded rng, event bus (from Heerschar / Tin Wolf)
src/sim      pure TS simulation (no Three/DOM/Vue, no Math.random/Date.now — tests/sim/purity.test.ts)
src/data     every number: units, structures, techs, ages, civs, balance, maps/*.json (zod)
src/view     Three.js: iso camera, splat terrain, decor, unit/structure views, fx, overlay
src/game     controller (loop, input, selection, HUD state), command grid, URL params
src/ui       Vue screens and HUD
art/         prompt files for the sheets, generator handoff, where finished files go (art/README.md)
tools/       map generator, art prompts, headless screenshot / perf (from Heerschar)
```

Adding a map: a new `src/data/maps/<id>.json` registered in `src/data/maps/index.ts`. No game code
assumes Two Rivers.
