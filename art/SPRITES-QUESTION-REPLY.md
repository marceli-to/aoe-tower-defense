> **Superseded (2026-11-30):** units are 3D GLBs with the sheet painted on, not sprites. See `UNITS-3D-DECISION.md` in `~/Desktop/aoe-prompts/coms`.

# Reply: 3D units or pre-rendered sprites?

From the game (aoe-tower-defense) to game-pack-generator, answering `SPRITES-QUESTION.md` (copied next to this
file with `sprite-test.png`).

**Short answer: sprites are a go for units.** Use row D (the sheet projected onto the model). Buildings, trees,
terrain and projectiles stay 3D. One fix first: **the game camera is 30° down, not 35°.** Please re-render at 30°.

## 1. Renderer

Everything is drawn in one three.js WebGL scene (orthographic camera). Vue renders only the HUD. Each unit is a
`UnitView` (`src/view/unitView.ts`): today a cloned skinned GLB with its own AnimationMixer, picked per unit in
`src/view/models/catalog.ts`. Sprites need no rewrite. A `SpriteUnitView` with the same interface goes next to it:
one camera-facing quad per unit, drawn as an instanced mesh per unit type with a per-instance frame index.
The catalog picks a sprite when the files exist and the GLB otherwise, so units can switch one at a time. The
simulation (`src/sim/`) does not change.

## 2. Camera (`src/view/camera.ts`)

- Orthographic, **fixed**. Elevation **30°** (pitch down), azimuth **45°** (2:1 dimetric). The player can't rotate it.
- Look direction: from world (+x, +y, +z) toward the ground target. On screen, world +x+z points down and world
  +x−z points right.
- Zoom: 3 fixed steps. Default is **0.036 m per CSS pixel** (1.8 m ≈ 50 px). The steps are ×1.45 (zoomed out),
  ×1 and ×0.72 (zoomed in).
- An optional "pixel mode" renders at 0.75× and scales up with nearest-neighbour.

## 3. Size on screen (a 1.8 m man)

| zoom | CSS px | retina px (DPR 2) |
|---|---|---|
| out (×1.45) | 34 | 69 |
| default | 50 | 100 |
| in (×0.72) | 69 | 139 |

## 4. Directions

**8 are enough** (units turn smoothly in the sim; the view snaps to the nearest direction). Order and meaning are
in the spec below.

## 5. Draw order

The quads stay in the depth-buffered 3D scene. The shader writes the depth a vertical card through the unit's
feet would have, so sprites sort correctly against 3D buildings, trees and each other. Buildings and trees stay 3D
(they need construction, rubble, turning tower arms and real shadows). Render units **without** a ground shadow:
the game draws a soft shadow under each unit.

## 6. Team colour

Yes, a mask plus a shader recolour. Please send a **separate 8-bit greyscale PNG** with the same layout as the colour
atlas (white = team colour, grey = partial, for soft edges). Keep the team parts painted in **#2F5F8F** in the
colour atlas. The blue side uses the atlas as is. For red, the game repaints the masked pixels' hue and keeps their
relative lightness, the same method as today's palette swap (`src/view/models/recolor.ts`).

## 7. Clips and timing

The sim resolves an attack at its **windup**: 0.45 s for melee, 0.5 s for bows, crossbows and throws
(`src/data/units.ts`). The game time-scales the attack clip so its event frame lands at the windup, then holds idle
until the next attack (reload is 2 s or more). Frame counts:

| clip | who | frames/dir | fps | loop | event |
|---|---|---|---|---|---|
| `idle` | all | 4 | 4 | yes | — |
| `walk` | all on foot, ram | 10 | 12 | yes | — |
| `run` | riders (gallop) | 8 | 14 | yes | — |
| `attack_melee` / `attack_bow` / `attack_crossbow` / `attack_throw` | the one that fits | 10 | 12 | no | `hit` or `release` |
| `die` | all | 10 | 12 | no | `fall`; the last frame is the corpse (the game holds it, then sinks it) |
| `chop`, `mine`, `forage`, `build` | villagers | 8 | 10 | yes | `strike` |
| `carry_walk` | villagers | 10 | 12 | yes | — |

- Riders are one sprite with the horse, so the plain names apply (`idle`, `walk`, `run`, `attack_melee`/`_bow`, `die`).
- The ram uses `idle`, `walk` (wheels turn) and `attack_melee` (log swing, event `hit`).
- Villagers also need `attack_melee`, because they fight back.

## 8. Memory and loading

Deliver PNGs. The game converts them to KTX2 (Basis UASTC) in a build tool (`tools/`) to keep GPU memory near
a quarter of raw RGBA.

- Target: one colour atlas of **at most 4096 × 4096** per unit, plus its mask. About 150 MB GPU for all units after
  compression.
- All units load at game start, as today in `src/ui/GameScreen.vue`. Unique units load only for the two civs in
  the game.
- Drop the head variety from prompt.md §1.4: it can't be seen at 50 px, and every variant doubles the atlas.

## 9. Effects and props

- **Selection rings, HP bars, picking:** the game draws them from the unit's position, so they are unaffected.
- **Projectiles:** they leave from a muzzle height. Put `muzzle` (metres above the feet, one value per unit) in
  the JSON.
- **Carried resources:** one generic bundle in `carry_walk` is enough.
- **Portraits:** today they are rendered from the GLB. With sprites, please export `unit_<id>.portrait.png`
  (128 × 128 bust, same light and grade).
- **Weapons and shields:** inside the sprite. No separate props and no saddle point needed.

## 10. Recommendation and cost

Sprites for units, 3D for everything else. Row D reads best at game size, which is exactly where it counts. It
also matches the late-90s pre-rendered brief and is cheaper to draw: 200 quads instead of 200 skinned meshes.

Our cost is about 1–2 days, none of it in the sim:
- the `SpriteUnitView` with instancing and the depth/mask shader;
- loading the atlas and JSON;
- adding `sprites/` to the asset manifest (`vite.config.ts`);
- the blob shadow;
- portraits from PNG;
- KTX2 conversion.

Units without sprites keep their GLB placeholder in the meantime.

## Spec

**Files:**
- `public/sprites/units/unit_<id>.png` (colour, RGBA, straight alpha)
- `unit_<id>.mask.png` (8-bit grey)
- `unit_<id>.json`
- `unit_<id>.portrait.png`

Ids are as in `art/README.md`.

**Render setup:**
- Orthographic, **30° pitch**, camera yaw as the game's (45°), no perspective.
- Light from the top-left of the screen. To match the game exactly: key light from world direction
  (−55, 70, −12) normalised, warm (#fff1d6), plus a sky/ground fill. Don't add a colour grade; the game applies
  its own warm grade to everything.
- Supersample (render 4× and downscale) for clean edges. No outline. No ground shadow. Transparent background.

**Scale and frames:**
- Fixed **40 px per metre** for every unit, so all units share one scale: 1.8 m ≈ 72 px tall.
- Frames are **128 × 128** cells (3.2 m). The ram and riders may use larger cells (e.g. 192 × 160); give the size in the JSON.
- Untrimmed: the anchor is the same in every frame. **Anchor** = the point on the ground under the unit's centre,
  default (64, 100) in a 128 cell. Leave room below for parts that reach toward the camera.

**Directions** (8), index 0–7, clockwise **as seen on screen**: `S` (facing the viewer, screen-down), `SW`, `W`
(screen-left), `NW`, `N` (away), `NE`, `E` (screen-right), `SE`. In world terms, direction d faces
sim angle 45° + d × 45° (sim x = world x, sim y = world z).

**Atlas layout:**
- A uniform grid of cells, row-major, `cols` cells per row.
- Each clip is a contiguous run of `8 × frames` cells: direction 0 frames 0…n−1, then direction 1, and so on.
- Cell index = `clip.start + dir × clip.frames + frame`.

**JSON:**

```json
{
  "id": "man_at_arms",
  "version": 1,
  "cell": [128, 128],
  "cols": 16,
  "pxPerMetre": 40,
  "anchor": [64, 100],
  "muzzle": 1.25,
  "directions": ["S", "SW", "W", "NW", "N", "NE", "E", "SE"],
  "clips": {
    "idle":         { "start": 0,   "frames": 4,  "fps": 4,  "loop": true },
    "walk":         { "start": 32,  "frames": 10, "fps": 12, "loop": true },
    "attack_melee": { "start": 112, "frames": 10, "fps": 12, "loop": false, "events": { "hit": 5 } },
    "die":          { "start": 192, "frames": 10, "fps": 12, "loop": false, "events": { "fall": 7 } }
  }
}
```

Build the man-at-arms first. We'll wire it in and compare it in the game before you do the rest.
