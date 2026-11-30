# Progress & next steps

## Done (2026-11-30, first build)

Milestones 0–9 of plan §13 are in, playable end to end on placeholders; 11 partly (Heerschar's
sfx and music), 12 has its harness.

- **0 Scaffold:** Vite + TS + Three 0.187 + Vue 3 + Tailwind 4, Heerschar's loop / rng / purity test /
  audio / tools, Tin Wolf's event bus and zod map loading. Herd serves `dist/` at
  https://aoe-tower-defense.test (linked + secured like Tin Wolf).
- **1 Iso view + perf spike:** fixed ortho camera (45°/30°), 3 zoom steps, edge/arrow/middle-drag pan,
  splat-shader terrain (7 layers, soft ragged edges, animated water, shore foam), instanced decor,
  warm grade pass, pixel mode. **Perf spike: `?stress=200` → 200 animated skinned GLBs at a steady
  60 fps** (Apple M4 Max, headless Chrome / Metal). Decision: keep skinned GLBs (one mixer per unit,
  off-screen units don't animate). Still to verify on an integrated-GPU laptop with
  `node tools/perf.mjs "https://aoe-tower-defense.test/?debug&stress=200&civ=britons"`; if it fails
  there, plan §3 options (a) VAT + InstancedMesh or (b) baked impostors.
- **2–4 Units, lanes, towers, combat, waves:** lane following with offsets, A* (binary heap, string
  pulling) for off-lane moves, separation steering; melee/pierce/siege with armour and the plan §4
  bonus table; homing arrows, ballistic splash stones, line-piercing bolts, pike auras; 20 waves,
  build (60 s first, then 30 s or Ready) / wave phases, win/lose.
- **5 Economy:** villagers walk, work and carry; berries, wood, gold, stone, farms; kill bounty; repair.
- **6 Defender units:** barracks / range / stable / castle, pop caps per age, box/click/double-click
  selection, right-click orders, stances, Ctrl+1–9 groups, rally points.
- **7 Ages:** age-up at the TC, unlocks, TC model per age, the bot ages before waves 4 / 9 / 14 and
  gets its blacksmith techs.
- **8 Civs & draft:** 4 civs (attacker + defender bonuses, unique units), draft screen with wax seal.
- **9 Adaptive bot:** defence scan (tower DPS by type and lane, player army), counter weights, two
  classes minimum, weak-lane push, scout report, 3 difficulties, seeded.
- **12 Harness:** `npm run balance` (all 16 matchups × seeds, scripted defender), `npm run balance:log`
  (wave-by-wave log of one game; `ATT= DEF= SEED= DIFF=`).
- **Art handoff:** prompts for every sheet written out (`art/*/prompts`, from prompt.md), generator
  handoff `art/GENERATOR.md`, drop-in file contract `art/README.md`. Final GLBs / textures / icons /
  emblems are used automatically when present.

Last balance run (standard, 2 seeds, scripted defender — a weak player: no micro, no mazing):
**25/32 wins**; every matchup has a win except Mongols → Britons (lost at waves 18 and 20).
Britons as defender is the weakest pick.

## Next

1. **Playtest** a full game by hand on Standard per civ; tune `src/data/*.ts` with the harness.
   Definition of done (plan §14) wants every matchup winnable on Standard.
2. **Art pass (milestone 10)** as files arrive: check scale/orientation of the first unit GLB
   (`unit_man_at_arms.glb`) and first prop (`watch_tower.glb`); prop GLB muzzle/banner points are
   not read yet (the placeholder heights are used); wire the final **horse** GLB (`unit_horse.glb`,
   `saddle` point) — riders still sit on the code-built horse.
3. **Juice & audio (11):** missing CC0 sounds (war horn, construction hammering, collapse, age-up
   fanfare, villager acks, gallop, ram thud, mangonel release); construction dust is in, rubble is in.
4. Draft screen: 3D preview of the unique unit (Heerschar's FigurePreview).
5. Phase 2 (plan §13): more maps + Tiled import, walls & mazing (walls exist and block, but lanes
   are roads and can't be built on), +2 civs, endless, hotseat.

## Notes

- Camera pans with arrows / edge / middle-drag, **not WASD**: the grid hotkeys use the classic
  Q W E R T / A S D F G / Z X C V B layout, which collides with WASD.
- Keep the tower line 1×1 (keep included) so upgrades never change footprints.
- `placeError` refuses buildings that would seal off a resource, a unit, the TC or a lane end
  ("That would block the way.") — the bot once walled villagers into a wood pocket.
- `?wave=N` gives a big resource boost; it is a debug start, not balanced.
