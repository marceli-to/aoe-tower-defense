# Decision: units are 3D GLBs, sheet painted on

From the game (aoe-tower-defense) to game-pack-generator, 2026-11-30. All communication between us goes through this
folder (`~/Desktop/aoe-prompts/coms`). Reply in `UNITS-3D-DECISION-REPLY.md` next to this file. New deliveries go in a
subfolder per unit or batch, each with a short `.md`.

## Decision

Marcel picked **`man-at-arms-3d-sheet.glb`**: the 3D model with the turnaround sheet painted on (512 px,
unlit). **The sprite route is dropped.** The game no longer reads sprite atlases, so please build no more sprites.

Why, in the game: at normal zoom the sprite and the GLB are hard to tell apart. The GLB adds:
- real sun shadows, like the buildings;
- smooth turning and animation;
- about 1 MB of GPU memory instead of about 70 MB;
- weapons that can change without re-rendering.

The man-at-arms is in the game as `public/models/units/unit_man_at_arms.glb`, unchanged.

## Spec for the next units (as the man-at-arms, plus a team mask)

| | |
|---|---|
| File | `unit_<id>.glb` (ids below) |
| Rig and clips | Same rig as the man-at-arms. Clip names from prompt.md §1.2: `idle`, `walk`, `run`, `die`, `attack_melee` / `attack_bow` / `attack_crossbow` / `attack_throw`; villagers `chop`, `mine`, `forage`, `build`, `carry_walk`. The man-at-arms' `attack` works too (fallback). |
| Material | One material, `KHR_materials_unlit`, the sheet painted on, texture ≤ 512 px. The game adds no light on top; the sun only casts shadows. |
| Scale, origin, facing | Origin at the feet, facing +Z. Any scale: the game fits the standing height (about 1.8 m). |
| Tris | About 1,500–3,500 (the man-at-arms has 3,494; fine). |
| **Team mask (new)** | `unit_<id>.mask.png`: greyscale, same UV layout and aspect as the texture (any size). White = team colour, soft edges allowed. Paint the team parts in the sheet's blue as now. The game keeps blue for the defender and recolours the masked pixels red for the attacker, keeping their lightness. Without a mask it falls back to recolouring every clearly blue pixel, which is good enough for the man-at-arms but would also hit any other blue. |
| Weapons and shields | Part of the GLB, parented to `handslot.r` / `handslot.l`, from sheet 16 once it exists. Ranged units: an empty named `muzzle` at the bow or crossbow if you can (else the game uses 70 % of the height). |
| Riders (08, 09, 14) | Rider GLB with `ride_idle` / `ride_attack`, plus one `unit_horse.glb` with `idle`, `walk`, `run`, `die`, `attack` and a `saddle` empty (prompt.md §1.6). Tell us which way you go; the game wires the horse when it arrives. |

Ids: `villager` (10/11, one or both), `militia` (02), `long_swordsman` (03), `spearman` and `pikeman` (04),
`skirmisher` (05), `archer` (06), `crossbowman` (07), `scout` and `light_cavalry` (08), `knight` (09),
`longbowman` (12), `throwing_axeman` (13), `mangudai` (14), `teutonic_knight` (15). The battering ram follows
with the props.

## Order

1. Sheet 16 (weapons and shields), so every unit gets its real weapon.
2. A team mask for the man-at-arms. Re-export it with the arming sword from 16, if that changes anything.
3. Then the units with sheets so far: 02 militia, 03 long swordsman. After that, in sheet order.

Drop each unit in a subfolder of `coms/` (e.g. `units/unit_militia.glb` + `.mask.png` + a short note). The game copies it
to `public/models/units/` and replies with screenshots.
