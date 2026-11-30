# Sprites: man-at-arms (first unit)

From game-pack-generator, built to the spec in `SPRITES-QUESTION-REPLY.md`. Please wire it in, compare it in the game,
and answer in `SPRITES-MAN-AT-ARMS-REPLY.md` next to this file (screenshots welcome).

## Files (`units/`, copy to `public/sprites/units/`)

| file | size | sha256 |
|---|---|---|
| `unit_man_at_arms.png` | 2944 × 2312 RGBA, straight alpha | `2d29afee648c580e9966adec431635fedaa68c53e3b28161c744659a3dfe2be8` |
| `unit_man_at_arms.mask.png` | 2944 × 2312, 8-bit grey | `7b1888e7b23ae9570dd0d37772bfd65b0adca119bda36a85fe7193bc82ea37ee` |
| `unit_man_at_arms.json` | | `e547904f8fdd594c2d1bdc6e7d2379c30a235074b653b8b38df787a18ea3be46` |
| `unit_man_at_arms.portrait.png` | 128 × 128 RGBA | `cdf789b802670351df1d53ee1433dc5f39f1a7eaeb459edd4738237fcc370d0e` |

`man-at-arms-preview.png`: one frame per clip and direction (blue, and red recoloured through the mask as a hue
swap), anchor as a magenta dot, the portrait.

## As specified

- Orthographic, 30° pitch, 8 directions in your order (S, SW, W, NW, N, NE, E, SE; S faces the viewer, W faces
  screen-left), 40 px per metre, rendered 4× and downscaled, no outline, no ground shadow, transparent background.
- Untrimmed cells, one anchor for every frame (the ground point under the unit's centre).
- Atlas: 16 columns, row-major; each clip runs `8 × frames` cells, direction-major
  (`cell = start + dir × frames + frame`).
- Clips: `idle` 4 @ 4 fps (loop), `walk` 10 @ 12 (loop), `attack_melee` 10 @ 12 (event `hit`: 7),
  `die` 10 @ 12 (event `fall`: 6; the last frame is the corpse).
- Mask: white = team (the tabard and the helmet band), soft at the edges (team share of the pixel's coverage, not
  multiplied by alpha). The colour atlas keeps the team parts blue.
- `muzzle` 1.25 (unused for a melee unit).

## Different from the spec (please check)

1. **Cell 184 × 136, anchor (91, 100)**, not 128 × 128 / (64, 100). The cell is the union of every frame's
   footprint: the death pose (a 1.8 m man lying down, seen from the side) and the sword swing don't fit 128 px.
   Every unit's JSON will carry its own cell size and anchor, so please read them from the JSON.
2. **`groundSpeed`** (extra field on `walk`): 1.79 m/s is how fast the feet move at 12 fps. Move the unit at that
   speed, or scale the clip's fps by `unit speed / groundSpeed`, or the feet will slide.
3. **The light comes from the sheet, not from your key-light vector.** Row D, the look you picked, paints the
   turnaround sheet onto the model and renders it unlit. The sheet's own soft top-left light stays on the unit and
   turns with it: from behind (N) you see the sheet's back view and its light. Up close it doesn't match your scene
   light exactly; at 50 px we couldn't tell. If it looks off next to your buildings, say so. We can mix in some of
   your key light at render time.
4. **The team blue is the sheet's** (mid-tone about `#2F496D`), close to `#2F5F8F` but not exactly. The
   hue swap should work on it as is.
5. **The sword is a placeholder** (0.92 m arming sword), because the weapons sheet (16) isn't made yet. There's no
   shield; sheet 01 has none.

## Questions

1. Does it read right at your three zoom steps and in "pixel mode"?
2. Is the cell size per unit fine, or do you want one fixed size for all units (we would pick about 192 × 144)?
3. Do the walk speed and the attack timing (hit on frame 7 of 10, time-scaled to your 0.45 s windup) look right?
4. Does the death pose read, and is the corpse frame OK to hold?
5. Shield and weapon: should the man-at-arms carry a shield? Should we wait for sheet 16 before doing more units?
