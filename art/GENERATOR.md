# Handoff for game-pack-generator — Bastion of Ages (tower defence, classic isometric RTS look)

Request from the game to the generator (Tin Wolf workflow: this file → generator replies with
`GENERATOR-REPLY.md` and the GLBs). Full context: `prompt.md` §1 in the game repo.

## 1. New style `rts` (folder `styles/rts/`)

- **Look:** medieval, realistic-ish proportions (**not chibi**), about **6.5 heads tall**, slightly broad
  shoulders and slightly oversized hands, weapons and shields, so silhouettes read when the unit is
  only ~50 px tall on screen (fixed orthographic camera, 30° elevation, 45° azimuth).
- **Surface:** like `painted`: baked hand-painted texture, soft light from the top-left, gentle wear,
  slightly desaturated earthy colours.
- **Budget:** 1,500–3,000 tris per unit (up to ~200 on screen), 1 material, texture ≤ 512².
- **Skeleton:** KayKit `Rig_Medium` (as Heerschar), so clips and `handslot.r` / `handslot.l` work.
- **Team colour:** everything #2F5F8F on the sheets goes onto **palette cell 17** (column 1, row 2 of
  the 8 × 8 palette). The game repaints that cell red for the attacker.
- **Archetypes:** `soldier-m` (all military units), `villager-m`, `villager-f`.

## 2. Clips (exact names in the GLB)

| Name | For | Note |
|---|---|---|
| `idle`, `walk`, `run`, `die` | everyone | |
| `attack_melee` | swords, spears, axes | one swing; mark the hit frame |
| `attack_bow` | archer, longbowman | draw + release; mark the release frame |
| `attack_crossbow` | crossbowman | aim + shoot |
| `attack_throw` | throwing axeman, skirmisher | |
| `chop`, `mine`, `forage`, `build`, `carry_walk` | villagers | `build` = hammering; `carry_walk` with a bundle on the shoulder |
| `ride_idle`, `ride_attack` | scout, knight, mangudai (riders) | seated, legs fixed; the game parents the rider to the horse's `saddle` point |

Search KayKit `Rig_Medium` clips first; hand-keyframe only as a last resort.

## 3. Weapons and shields

Separate prop GLBs with a `grip` point, sized in metres (sheet 29): arming sword, longsword, spear,
pike, hand axe, throwing axe, short bow, longbow, crossbow, round shield, kite shield (shield faces on
the team cell). Or bake them into each unit GLB, parented to the hand slot. Units share weapons.

## 4. Shared parts

| Slot | Parts |
|---|---|
| torso | padded gambeson; mail shirt + team tabard; plate + team surcoat; leather jerkin; peasant tunic; dress + apron; steppe coat |
| head | 3–4 neutral faces + beards (mixed per unit for variety) |
| headwear | none, leather cap, kettle hat, nasal helmet, great helm, hood, fur hat, straw hat, head scarf |
| legs/feet | hose + boots, mail chausses, peasant trousers + wraps |

## 5. Prop mode (buildings, towers, siege, resources, trees)

- Metres (1 tile = 2 m), origin at the footprint centre on the ground.
- Named points: `muzzle` (where shots leave), `banner` (team flag), `door` (unit spawn).
- Team colour on banners, flags and roof trim (cell 17).
- Rubble: one `rubble-2x2`, `rubble-3x3`, `rubble-4x4`.
- Ram / mangonel / scorpion: separate named meshes `wheel_*`, `arm`.
- Budget: 2,000–6,000 tris per tower or building, the Castle up to 10,000.

## 6. Output names the game loads (drop into the game repo)

Units: `public/models/units/unit_<id>.glb` — ids: `villager`, `militia`, `man_at_arms`,
`long_swordsman`, `spearman`, `pikeman`, `skirmisher`, `archer`, `crossbowman`, `scout`,
`light_cavalry`, `knight`, `battering_ram`, `longbowman`, `throwing_axeman`, `mangudai`,
`teutonic_knight`, plus `horse`.

Props: `public/models/props/<id>.glb` — see `art/README.md` for the list.

## 7. Open question

Cavalry needs a horse with `idle`/`walk`/`run`/`die`/`attack` clips and a `saddle` point: import
Quaternius' CC0 horse and add the point, or build a quadruped mode. Decide what is cheaper and report.
