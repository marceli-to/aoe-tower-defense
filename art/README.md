# Art: where finished files go

The game runs on placeholders until the real art exists (plan §12). Every final file is picked up
automatically when it sits at the path below: no code change, the build lists what exists
(`virtual:asset-manifest` in `vite.config.ts`). In `npm run dev` the page reloads when a file is
added; for the Herd site (`https://aoe-tower-defense.test`, serves `dist/`) run `npm run build`
(or keep `npm run watch` running).

Prompts to paste into ChatGPT, one new message each (prompt.md §0), are already written out:

| What | Prompt files | Approved sheet goes to |
|---|---|---|
| Characters | `art/characters/prompts/NN-*.txt` | `art/characters/sheets/NN-*.png` |
| Buildings, towers, siege, resources, trees, weapons | `art/props/prompts/NN-*.txt` | `art/props/sheets/NN-*.png` |
| Terrain textures | `art/textures/terrain/*.txt` | `public/textures/terrain/temperate/<name>.png` |

(Re-generate them from prompt.md with `node tools/art-prompts.mjs` if you change the templates.)
Sheets then go to game-pack-generator with `art/GENERATOR.md` as the handoff.

Communication with game-pack-generator goes through `~/Desktop/aoe-prompts/coms` (copies of the decisions are kept
in `art/`).

## Units → `public/models/units/unit_<id>.glb` (+ `unit_<id>.mask.png`)

3D, with the turnaround sheet painted on and an unlit material. Spec: `art/UNITS-3D-DECISION.md`. The team mask is a
greyscale PNG in the texture's UV layout (white = team); without it the game recolours the clearly blue pixels.

| id | sheet |
|---|---|
| `villager` | 10 / 11 |
| `militia` | 02 |
| `man_at_arms` | 01 |
| `long_swordsman` | 03 |
| `spearman`, `pikeman` | 04 |
| `skirmisher` | 05 |
| `archer` | 06 |
| `crossbowman` | 07 |
| `scout`, `light_cavalry` | 08 (rider) |
| `knight` | 09 (rider) |
| `longbowman` | 12 |
| `throwing_axeman` | 13 |
| `mangudai` | 14 (rider) |
| `teutonic_knight` | 15 |
| `battering_ram` | 40 (siege, as a unit GLB) |
| `horse` | Quaternius or gpg quadruped (prompt.md §1.6), with a `saddle` empty — not wired yet: riders still sit on the code-built horse (see PROGRESS.md) |

Weapons are expected inside the unit GLB (parented to `handslot.r` / `handslot.l`) or baked in.
Clip names the game looks for, in order (first match wins), see `src/view/models/catalog.ts`:
`idle`, `walk`, `run`, `die`, `attack_melee`, `attack_bow`, `attack_crossbow`, `attack_throw`,
`chop`, `mine`, `forage`, `build`, `carry_walk`, `ride_idle`, `ride_attack`.
Team colour: the painted blue parts, marked in the mask; the game repaints them red for the attacker. (Older
palette-style GLBs: cell 17, column 1, row 2 of the 8 × 8 palette.)

## Props → `public/models/props/<id>.glb`

Metres, origin at the footprint centre on the ground (1 tile = 2 m), as prompt.md §1.5.

`watch_tower`, `guard_tower`, `keep`, `pike_garrison`, `mangonel_tower`, `scorpion`,
`bombard_tower`, `palisade`, `stone_wall`, `barracks`, `archery_range`, `stable`, `blacksmith`,
`castle`, `farm`, `town_center_dark`, `town_center_feudal`, `town_center_castle`,
`town_center_imperial`, `resource_berries`, `resource_gold`, `resource_stone`, `resource_wood`,
`tree_oak`, `tree_pine`, `tree_birch`, `rock`, `bush`, `stump`.

## Textures and UI (image generation, used directly)

- Terrain: `public/textures/terrain/temperate/{grass,grass-dark,dirt,road,sand,water,farm}.png` (seamless, 1024²).
- UI: `public/ui/textures/{wood,stone,parchment,button}.png` (tileable; replace the CSS stand-ins).
- Icons (48 px in game, export 96–128 px): `public/ui/icons/<id>.png`. Ids: every unit id, every
  structure id, every tech id (`forging`, `fletching`, …), `age_1`–`age_3`, `ready`, `aggressive`,
  `defensive`, `ground`, `stop`, `sell`, `repair`, `food`, `wood`, `gold`, `stone`, `villager`,
  and the class icons `infantry`, `archerClass`, `cavalry`, `siege`.
- Civ emblems: `public/ui/emblems/{britons,franks,mongols,teutons}.png` (256², transparent).

Unit portraits are rendered from the GLBs in the game (bust camera), not drawn.
Add every source and licence to `CREDITS.md` (prompt.md §7).
