# Tower Defense – AoE Edition · plan.md

Working title. Browser game: a hybrid tower defence that looks like a classic late-90s isometric RTS (AoE2 era).
Implementation by an agent (Opus). This file is the full brief and the source of truth for scope and order.

> **Decisions**
> - Hybrid: towers + a small number of trainable defender units, controlled RTS-style.
> - AoE2-style medieval setting. Single player vs. a bot. The bot (attacker) picks its civ first, then the player (defender).
> - **v1 ships with a single map**, but the map system is data-driven from day one so more maps can be added later (§9).
> - **Built on the Heerschar codebase** (same author): Three.js + Vue + Tailwind, pure TS simulation. See §2.
> - **Characters and props come from game-pack-generator** (GLB, same workflow as Tin Wolf). See prompt.md.

---

## 1. Core loop

1. **Civ draft.** The bot (attacker) picks a civ, and it is revealed with its bonuses. Then the player (defender) picks a civ to counter it.
2. **Build phase** (30 s, or until "Ready"). Place and upgrade towers, train defenders, assign villagers, start an age-up.
3. **Wave phase.** Attackers walk the lanes toward the Town Center. Towers fire, the player micros defender squads RTS-style, villagers keep gathering.
4. Repeat for 20 waves. Lose when the Town Center HP reaches 0. Win when wave 20 is cleared.

## 2. Tech stack & reuse

Same stack as **Heerschar** (github.com/marceli-to/heerschar), so most of the foundation already exists:

- **Vite + TypeScript (strict) + Three.js 0.187** for the battlefield.
- **Vue 3 + Tailwind CSS 4** for all 2D UI (HUD, bottom panel, civ draft, menus).
- **Vitest** for simulation and balance tests. **zod** for data validation (as in Tin Wolf).
- No backend. localStorage saves. Deploy to `*.kimiyu.ch` with Heerschar's `deploy.sh`.

### Why Three.js instead of 2D sprites

Heerschar and the game-pack-generator already produce and render rigged GLB characters. A **fixed orthographic
camera at the classic isometric angle** gives the AoE view, and we get all 360° facing, animation blending,
team recolouring and depth sorting for free, with no sprite-sheet pipeline. The "pre-rendered" look comes from
the painted art style, lighting and colour grading (§3). Fallback if performance fails: bake the GLBs to sprite impostors (§3, perf).

### What to take from where

| From | Take | Into |
|---|---|---|
| **Heerschar** `src/sim/rng.ts`, `src/game/loop.ts` | seeded RNG, fixed-timestep loop with interpolation | `core/` |
| Heerschar `tests/sim/purity.test.ts` | the rule "sim has no Three/DOM/Vue, no Math.random/Date.now" | `tests/` |
| Heerschar `src/sim/movement.ts` | steering: seek, separation (units don't clump) | `sim/movement.ts` |
| Heerschar `src/sim/projectiles.ts`, `combat.ts`, `statuses.ts` | arrows/bolts, hit resolution, slows/stuns | `sim/` (extend with damage types + armour, §4) |
| Heerschar `src/sim/ai.ts` | melee/ranged unit behaviour (acquire, approach, windup, attack) | attackers + defenders |
| Heerschar `src/sim/headless.ts`, `bot.ts`, `tests/balance/*` | run whole battles headless, scripted bot, balance reports | the balance harness (milestone 12) |
| Heerschar `src/view/models/*` (`assets`, `clips`, `recolor`, `props`) | GLB loading, clip mapping, **team-colour swaps on palette cells**, held props | `view/models/` |
| Heerschar `src/view/fx.ts`, `damageNumbers.ts`, `effects.ts`, `markers.ts`, `camera.ts` (shake) | hit sparks, floating numbers, selection/target markers | `view/` |
| Heerschar `src/ui/*` (`TitledPanel`, `ScreenFrame`, `WaxSeal`, `ItemCard`, `HoverNote`, settings sheet, credits) | parchment UI pieces, restyled toward AoE wood and stone | `ui/` |
| Heerschar `public/audio/` | sfx: swing, hitBlade, hitArrow, crossbow, drum, bell, explosion, slam, fall, rally, ui*; medieval music + victory/defeat | `public/audio/` (keep CREDITS) |
| Heerschar `public/models/kaykit*`, `gpg/*` | knight, archer (crossbow), shieldbearer, berserker, … as **placeholders** until the AoE units exist | `public/models/` |
| Heerschar `tools/` (`shot.mjs`, `perf.mjs`, `audio.mjs`, `music.mjs`, `glb.mjs`) | headless screenshots, perf measurement, audio/GLB processing | `tools/` |
| **Tin Wolf** `src/sim/grid.ts`, `nav.ts`, `botnav.ts` | grid + A* pathfinding | `sim/nav/` (simplify: flat map, no step heights) |
| Tin Wolf `src/data/schema.ts`, `load.ts`, `data/levels/*.json` | zod-validated JSON content, levels as data | maps, units, towers, civs |
| Tin Wolf `src/core/events.ts`, `src/input/manager.ts` | event bus, input abstraction | `core/`, `input/` |
| Tin Wolf `art/*.md` | the handoff workflow with game-pack-generator (request md → reply md) | `art/` |

Start by **copying Heerschar's scaffold** (config, loop, rng, purity test, view bootstrap, UI shell, tools, deploy), then
strip the hero, campaign and squad meta. Don't share code as a package. Copy and adapt, and note it in CREDITS.md
("Code adapted from Heerschar and Tin Wolf").

### Structure

```
/src
  /core       loop.ts, rng.ts, events.ts               (from Heerschar / Tin Wolf)
  /sim        pure TS, no Three/DOM/Vue
    state.ts, step.ts            createGame(setup), step(state, commands, dt)
    map.ts                       grid, buildable mask, lanes
    nav/                         A* (Tin Wolf), lane following, flow fields
    units.ts, movement.ts, ai.ts attackers + defenders
    towers.ts, projectiles.ts, combat.ts
    economy.ts, ages.ts, waves.ts
    attackerBot.ts               wave composition (§8)
    commands.ts                  player commands (place, train, move, attack, stance…), the only way input reaches the sim
  /data       civs.ts, units.ts, towers.ts, buildings.ts, ages.ts, balance.ts, maps/*.json
  /view       scene.ts, camera.ts (iso ortho), terrain.ts, models/, fx.ts, selection.ts, buildGhost.ts
  /input      keyboardMouse.ts, selection box, hotkeys → commands
  /ui         Vue: Hud, TopBar, BottomPanel, Minimap, CommandGrid, CivDraft, Tooltip, screens/
/public       models/, textures/, audio/, fonts/
/art          handoff md files for game-pack-generator, sheet prompts, approved sheets
/tests        sim/, balance/, data/
/tools        shot, perf, glb, audio, music (from Heerschar)
```

## 3. View: the AoE look in 3D

- **Camera:** orthographic, fixed angle like the classic games: azimuth 45°, elevation 30° (2:1 dimetric). No rotation, no free tilt.
  Edge-scroll + WASD + middle-drag pan, clamped to the map. Zoom limited to 3 steps (default = the classic scale).
- **Units on screen:** about 40–55 px tall at default zoom, like AoE2 (so the details on the models must read at that size).
- **World scale:** 1 tile = 2 m. Units are about 1.8 m. Map 40×40 tiles.
- **Terrain:** one ground mesh with a **splat-map shader** (grass, dirt, road, sand, farmland, water), using painted,
  seamless textures (prompt.md §5). Soft blended edges between terrain types, which is the key AoE ground look. Decor (trees, rocks, bushes) is instanced.
- **Lighting:** a warm sun from the top-left with soft shadows (one shadow map over the visible area), hemispheric fill,
  slight ambient occlusion (SAO, or baked into the models). No bloom, no lens effects.
- **Grading:** a slight warm/earthy colour LUT as a post pass, so the GLBs, terrain and UI read as one painting. Optional
  "pixel mode": render at 0.75× and upscale with nearest-neighbour for a crunchier 90s feel (settings toggle).
- **Team colours:** blue defender, red attacker. Heerschar's `recolor.ts` swaps the team palette cell per side,
  so the same GLB serves both sides.
- **Readability:** a selection ellipse under units, HP bars on hover or when damaged, a tower range ring when placing or selected,
  and a build ghost (green when it can be placed, red when it can't).
- **Mouse picking:** raycast onto the ground plane → tile. Unit picking uses screen-space bounding circles.

**Perf budget:** 150 attackers + 25 defenders + 30 villagers + 40 towers at 60 fps on a laptop with integrated graphics.
- Shared geometry and materials per unit type (SkeletonUtils clone), one AnimationMixer per unit, and units off screen don't animate.
- Milestone 1 includes a **stress spike** (200 animated GLB units, measured with `tools/perf.mjs`). If it fails:
  (a) bake animations into vertex-animation textures and use InstancedMesh per unit type, or
  (b) bake impostor sprite sheets (8 directions) from the GLBs at build time with headless Chrome and render billboards.
  Decide on numbers, not on gut feeling.

## 4. Combat model (AoE rock-paper-scissors)

Damage types: **melee**, **pierce**, **siege**. Each unit has `meleeArmor` and `pierceArmor`. Siege ignores armour but is slow.

`damage = max(1, attack - armor[type]) * bonusMultiplier(attackerClass, targetClass)`

| Attacker → target | Infantry | Archers | Cavalry | Siege |
|---|---|---|---|---|
| Archer tower (pierce) | 1.5× | 1× | 0.75× | 0.25× |
| Pike garrison (melee, short range) | 1× | 1.25× | 2.5× | 1× |
| Mangonel tower (siege, splash) | 1.5× | 1.5× | 0.75× | 0.5× |
| Bombard / Scorpion (pierce, line) | 1× | 0.75× | 1.25× | 2× |

### Unit roster (used by both sides)

| Unit | Class | Notes |
|---|---|---|
| Militia → Man-at-arms → Long Swordsman | Infantry | cheap, armoured vs. melee |
| Spearman → Pikeman | Infantry | anti-cavalry bonus |
| Skirmisher | Infantry | high pierce armour, built to tank arrows |
| Scout → Light Cavalry → Knight | Cavalry | fast, high HP |
| Archer → Crossbowman | Archers | can attack towers from range |
| Battering Ram | Siege | targets towers/walls, nearly immune to pierce |
| Unique unit per civ | varies | from Castle Age |

### Towers (v1)

| Tower | Unlock age | Role |
|---|---|---|
| Watch Tower → Guard Tower → Keep | Dark/Feudal/Castle | general pierce DPS |
| Pike Garrison | Feudal | melee aura, anti-cavalry |
| Mangonel Tower | Castle | siege splash, anti-infantry and anti-archer |
| Scorpion | Castle | line shot, anti-cavalry and anti-ram |
| Bombard Tower | Imperial | heavy single-target, anti-siege |
| Palisade / Stone Wall | Dark/Feudal | blocks and redirects (mazing, phase 2) |

Towers have HP. Archers and rams can damage or destroy them. Repairing costs villager time plus resources.

### Defender units (hybrid)

The player can train a **small army** to plug holes, counter raids and kill rams. Towers stay the backbone, and units are the flexible part.

- **Production buildings:** Barracks (Dark), Archery Range and Stable (Feudal), Castle (Castle Age, civ unique unit). Each takes 2×2 tiles (the Castle 4×4) in the base area.
- **Population cap:** 10 in Dark, 15 in Feudal, 20 in Castle, 25 in Imperial. Villagers count separately with their own cap of 30. Units are deliberately expensive, so towers stay the main defence.
- **Upgrades:** a Blacksmith with +attack/+armour per class per age.
- **Controls (classic RTS):** left-click/drag to select, right-click to move or attack, `Ctrl+1–9` control groups, **stance** (aggressive/defensive/stand ground) and a **rally point** per building. Defensive stance is the default, so the units hold near their position and auto-engage.
- **AI for player units:** auto-acquire targets in range, chase with a leash (return to their position after 6 tiles), path around towers and walls.
- **Death:** fallen units leave a corpse for a while, and nothing is refunded.
- **Bot reaction:** the attacker bot counts the player's army as part of the defence scan.

**Pathfinding:** attackers follow **lane waypoints** (A* fallback when blocked or chasing). Defenders and villagers use **free A*** on the tile grid (Tin Wolf's grid/nav, simplified to a flat map) + Heerschar's separation steering. When many units share a goal, use a flow field.

## 5. Civs (v1: 4, phase 2: +2)

Each civ has an **attacker bonus**, a **defender bonus**, and a **unique unit** (both sides can field it).

| Civ | As attacker | As defender | Unique unit |
|---|---|---|---|
| Britons | archers +2 range | towers +1 range | Longbowman |
| Franks | cavalry +20% HP | castles/keeps −25% cost | Throwing Axeman |
| Mongols | all units +15% speed | mangonel splash +50% | Mangudai (horse archer) |
| Teutons | infantry +2 melee armour | towers +3 pierce armour | Teutonic Knight |
| *Byzantines (P2)* | units cost −15% | counter-towers −25% cost | Cataphract |
| *Japanese (P2)* | infantry attack faster | villagers gather +15% | Samurai |

Civ draft screen: a parchment card per civ with emblem, bonuses and a 3D preview of the unique unit (Heerschar's `FigurePreview`). The bot's pick is revealed with a wax-seal animation (`WaxSeal`), then the player picks.

## 6. Economy

- Resources: **food, wood, gold, stone** (top bar, like the original).
- **Villagers** (start with 6, train more at the Town Center for 50 food) are assigned to resource sites near the base: berry bushes and farms, forest, gold mine, stone mine. Simulated as gather rate × assigned count, with visible villagers walking, working (chop/mine/forage) and carrying.
- **Kill bounty:** each kill gives a small amount of gold.
- Costs: towers mostly stone + wood, units food + wood/gold, upgrades food + gold, age-ups food + gold.
- Cavalry raids may leave the lane and target villagers if they get close (a reason to defend the economy).

## 7. Ages

| Age | Cost | Unlocks |
|---|---|---|
| Dark Age | start | Watch Tower, Palisade, Barracks |
| Feudal Age | 500 food | Guard Tower, Pike Garrison, Stone Wall, Archery Range, Stable, Blacksmith |
| Castle Age | 800 food, 200 gold | Mangonel, Scorpion, Keep, Castle + unique unit |
| Imperial Age | 1000 food, 800 gold | Bombard Tower, top upgrades |

An age-up takes time (e.g. 40 s) and runs in parallel to the waves. The Town Center model changes per age. The bot ages up on a fixed schedule (waves 4, 9 and 14), and its units visibly upgrade.

## 8. Attacker bot

- Each wave has a **budget** = `base * 1.18^wave`, plus the civ cost modifier.
- **Composition logic:** scan the defence (tower DPS by damage type, the player's army by class, weak lanes), then buy counters:
  - many archer towers → skirmishers, rams, armoured infantry
  - many pike garrisons / pikemen → archers, infantry
  - many mangonels → cavalry
  - many knights → pikemen
  - weak lane → send most of the budget down that lane
- Always at least 2 unit classes, so no wave is trivially countered.
- **Wave preview** (scout report) during the build phase: shows the rough composition but not exact numbers.
- Difficulty (Easy/Standard/Hard) scales the budget and how adaptive the bot is.
- Seeded: the same seed + the same player commands give the same game (replays and balance tests).

## 9. Maps

### v1: "Two Rivers" (the only map that ships)

- 40×40 tiles. Town Center bottom-centre, 2 lanes entering from the top-left and top-right that merge before the base. A river with two fords.
- Resource sites around the Town Center. Forest edges frame the map.

### Built for more maps later

No game code may assume "Two Rivers". All map-specific facts live in one file per map, validated with zod (Tin Wolf pattern):

```
/src/data/maps/two-rivers.json
{
  id, name, size: [w, h], biome,           // biome picks terrain textures + decor set
  terrain: [...],                          // splat layer per tile (grass/dirt/road/sand/water/farm)
  decor: [...],                            // trees, rocks (blocking flags)
  buildable: [...],                        // mask: tower / building / none
  baseArea: { x, y, w, h },
  townCenter: { x, y },
  spawns: [{ id, x, y }],                  // 1..n
  lanes: [{ id, spawn, waypoints: [...] }],// 1..n, can merge
  resources: [{ type, x, y, amount }],
  startResources: { food, wood, gold, stone },
  waveOverrides?: {...}
}
```

- A map-select screen is stubbed in v1 (one entry), so adding a map later means adding a JSON file and a thumbnail.
- **Phase 2:** Tiled (mapeditor.org) export → converter script, biomes (winter, desert, coastal), 3–4-lane maps, bridges as chokepoints.

## 10. UI (classic RTS layout, Vue + Tailwind)

- **Top bar:** resource counters with icons, `army 7/15 · villagers 12/30`, current age, wave counter + timer, menu button.
- **Bottom panel** (stone/wood texture, about 160 px tall):
  - left: **minimap** (diamond, drawn into a canvas from the sim state)
  - centre: the selected object (portrait, HP, armour, attack). With several units selected, a grid of portraits.
  - right: **command grid** (3×5, context-sensitive: build menu for villagers, train/research for buildings, stances for units), each with an icon, hotkey and cost tooltip
- Parchment tooltips and dialogs (restyled Heerschar panels). Fonts: **Cinzel** (titles) + **IM Fell English** (text), OFL.
- Feedback: horn + banner when a wave starts, "Your Town Center is under attack" alert, floating damage numbers (toggle).
- URL params like Heerschar: `?seed=`, `?debug` (overlay + `window.__game`), `?bot` (autoplay defender for testing), `?civ=`, `?wave=`.

## 11. Audio

Reuse Heerschar's sfx and music (credits carried over). Missing, from CC0 sources (Kenney, OpenGameArt): war horn, construction
hammering, building collapse, age-up fanfare, villager acknowledgements, horse gallop, ram thud, mangonel release.
Build-phase music calm (e.g. "The Old Tower Inn"), wave music more intense ("Ringing of Steel").

## 12. Assets

See **prompt.md**. Summary:
- **Units and villagers:** game-pack-generator's `lowpoly` chibi figures (the Heerschar look), one body per unit line, upgrades shown by gear (weapons, shields). Team colour on palette cell 17. Roster: `art/ROSTER-LOWPOLY.md`.
- **Buildings, towers, siege:** image-generated reference sheets → **game-pack-generator** → GLBs (the Tin Wolf workflow, with handoff md files in `/art` and `~/Desktop/aoe-prompts/coms/`).
- **Terrain textures, UI textures, icons, emblems:** image generation directly.
- **Placeholders from day one:** Heerschar's KayKit and gpg figures for units, KayKit Medieval Hexagon buildings for structures, plain shapes for the rest. The game must be fully playable before the final art exists.

## 13. Milestones

| # | Milestone | Done when |
|---|---|---|
| 0 | Scaffold from Heerschar | Vite + TS + Three + Vue running, loop, rng, purity test, tools, deploy, Heerschar meta stripped |
| 1 | Iso view + perf spike | ortho camera, terrain splat on Two Rivers, picking; **200 animated GLBs measured** → rendering approach decided |
| 2 | Units & lanes | attackers walk the lanes to the TC, TC takes damage |
| 3 | Towers & combat | place towers (ghost, mask), projectiles, damage types + armour, deaths |
| 4 | Waves | 20 data-driven waves, build/wave phases, win/lose |
| 5 | Economy | 4 resources, villagers, gathering, costs, bounty |
| 6 | Defender units | production buildings, pop cap, selection, commands, stances, control groups, A* |
| 7 | Ages | age-up flow, unlocks, TC per age, bot ages up |
| 8 | Civs & draft | 4 civs, draft screen, unique units on both sides |
| 9 | Adaptive bot | composition logic incl. player army, wave preview, difficulty |
| 10 | Art pass | gpg units + buildings in, terrain textures, UI textures, icons, team colours, grading |
| 11 | Juice & audio | sfx, music, death/collapse, rubble, dust, screen polish |
| 12 | Balance | headless harness (Heerschar style): 10 seeded runs per civ matchup, reports, tune `balance.ts` |

**Phase 2:** more maps + map select + Tiled import, walls and mazing, +2 civs, endless mode, a hotseat mode where a human plays the attacker.

## 14. Definition of done (v1)

- A full 20-wave game is winnable on Standard with every civ matchup (4×4), verified headless and by playtest.
- A pure-tower game and a unit-heavy game are both viable, but a mix is best.
- 60 fps at the perf budget (§3) on a mid-range laptop.
- No balance numbers in logic code. The sim passes the purity test.
- Adding a second map needs no code changes, only a JSON file and assets.
- Not called "Age of Empires" anywhere public. No original game assets used. CREDITS.md complete.
