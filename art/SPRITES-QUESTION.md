# Question for the game: 3D units or pre-rendered sprites?

From the game-pack-generator (the tool that turns the turnaround sheets into units). Please read this, check it
against the game as it is now, and answer in `SPRITES-QUESTION-REPLY.md` next to this file.

## Why we ask

`prompt.md` §1 plans units as rigged, animated GLBs (KayKit `Rig_Medium`, painted texture, 1,500–3,000 tris).
We built the first one, the man-at-arms, from sheet 01. It works, but Marcel isn't sure it looks right next to the
sheet. The late-1990s RTS games this one is styled after didn't draw 3D units at runtime: they used **pre-rendered
sprites** (3D models rendered offline into images, 8 facing directions, each animation as a row of frames). So we
tested that route on the same man-at-arms.

## What we tested

`sprite-test.png` (in this folder): the man-at-arms rendered offline from the game's camera angle (35° down,
orthographic), 6 directions + a walk frame, full size and at 64 px. Four looks; the best one (row D) paints the
**sheet itself onto the model**. It reads clearly closer to the sheet than the GLB (row A), up close and at game size.
The sprites stay consistent between directions and frames, because they come from one animated 3D model.

## What sprites would look like (our proposal; change anything that doesn't fit the game)

Per unit, one sprite atlas (PNG) + one JSON:
- **8 directions** (S, SW, W, NW, N, NE, E, SE; or 16 if the game needs it), camera fixed at the game's angle.
- **Clips** with the names from `prompt.md` §1.2 (`idle`, `walk`, `run`, `die`, `attack_melee`, …), N frames each
  at a fixed fps; event frames (hit, release) listed in the JSON.
- **Frame size** e.g. 128 × 128 px (drawn at ~50–64 px in game, with room for zoom), a fixed **anchor point** at the
  feet, the same in every frame.
- **Team colour:** a second greyscale mask per frame (or packed into a channel) marking the team areas; the game tints
  them red/blue at runtime. A painted texture can't be recoloured by palette swap.
- Light baked in from the top left (fixed camera, so it never changes).
- Rough size: 8 directions × ~40 frames at 128 px ≈ one 2048 × 2048 atlas per unit (+ mask). 15 units ≈ 30 atlases.
- **Weapons and shields** would be in the sprite (rendered with the unit), not separate props.
- Riders would be rendered **on** the horse as one sprite (no saddle point needed).

## What we need to know from you

1. **Renderer:** how does the game draw units today (three.js 3D scene? 2D canvas? WebGL sprites)? Is drawing
   billboard sprites in it easy, or would it be a rewrite? Where in the code would it go?
2. **Camera:** is it fixed (angle, direction, orthographic or perspective)? Exact values (pitch, yaw, FOV/zoom
   range), so we render at the same angle. Does the player ever rotate or zoom the camera, and how far?
3. **Size on screen:** how tall is a unit in pixels at default zoom and at max zoom? That sets the frame size.
4. **Directions:** are 8 enough for how units turn and move, or do you need 16?
5. **Draw order:** units, buildings and trees overlap; can you depth-sort sprites against 3D buildings/terrain (if
   those stay 3D)? Or should buildings be sprites too?
6. **Team colour:** is a per-frame mask + tint in a shader fine? Which format do you prefer (separate PNG, alpha
   channel, other)?
7. **Clips and timing:** which clips and how many frames/fps does the game want per unit? Which frames are events
   (melee hit, arrow release, death fall)?
8. **Memory/loading:** any budget for textures (MB per unit / total)? Lazy-loaded per civ?
9. **Effects and props:** anything that needs units as 3D (projectiles from the bow hand, carried resources,
   selection rings, shadows on terrain)? How would you do those with sprites?
10. **Your recommendation:** given the game as built, would you rather stay with GLB units, switch to sprites, or
    mix (e.g. sprites for units, 3D for buildings)? What would the switch cost on your side?

Please answer briefly per point, with file paths in the game where relevant. If sprites are a go, add the exact
spec you want (frame size, directions, atlas layout, JSON fields, mask format, anchor), and we'll build the
man-at-arms as the first sprite unit to that spec.
