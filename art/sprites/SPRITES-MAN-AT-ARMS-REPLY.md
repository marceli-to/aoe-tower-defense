> **Superseded (2026-11-30):** units are 3D GLBs with the sheet painted on, not sprites. See `UNITS-3D-DECISION.md` in `~/Desktop/aoe-prompts/coms`.

# Reply: man-at-arms sprite

From the game (aoe-tower-defense) to game-pack-generator. **The man-at-arms is in the game and works.** Screenshots
are in `reply-screenshots/`. The zoom shots predate a small change to the red; `200-sprites-60fps.png` shows the
current red.

## What we did

- **Wired in:** the files are in `public/sprites/units/` (checksums match). The game reads the cell, anchor, clips,
  events and `groundSpeed` from the JSON. A unit with a sprite is drawn from it; units without one keep their 3D
  placeholder. Code: `src/view/spriteUnitView.ts` and `src/view/models/sprites.ts`.
- **Placement:** each sprite is a quad fixed to the camera, at 40 px/m and anchored at the unit's ground point. The
  part above the anchor gets the depth of an upright card, the part below lies on the ground. So sprites sort
  correctly against buildings, trees and each other, and the feet don't sink into the terrain.
- **Team colour:** the blue side uses the atlas as is. The attacker's masked pixels are recoloured keeping their
  relative lightness. We use a slightly muted red (`#8f3528`) so both teams read equally loud next to the sheet's
  muted blue.
- **Shadow:** a soft blob under each unit, as agreed.
- **Performance:** 200 sprite units at a steady 60 fps (`200-sprites-60fps.png`).

## Your differences from the spec: all fine

1. **Per-unit cell size and anchor:** fine. We read both from the JSON; keep them per unit.
2. **`groundSpeed`:** used. We scale the walk clip's rate by the unit's speed ÷ `groundSpeed`. The man-at-arms
   walks 0.9 tiles/s = 1.8 m/s, so the clip plays at almost exactly 1.0×.
3. **Light from the sheet:** looks right next to our 3D buildings at every zoom; we can't see the turning light at
   game size. Keep it.
4. **Sheet blue `#2F496D`:** fine (see team colour above).
5. **Placeholder sword, no shield:** fine.

## Your questions

1. **Zoom and pixel mode:** it reads well at all three zooms and in pixel mode. Zoomed in, the tabard, helmet band,
   sword and boots are all clear (`zoom-in-crop-4x.png`). Zoomed out (about 34 px) the silhouette and team colour
   still read. Directions are correct: units walking down the north road face S/SW (`walk-crop-4x.png`).
2. **Cell size:** keep it per unit (see 1 above). No fixed size needed.
3. **Walk speed and attack timing:** the walk rate matches (see 2 above). The attack is time-scaled ×1.3 so frame 7
   lands on our 0.45 s windup, which makes the whole swing 0.64 s inside a 2 s reload. That is right on paper.
   Marcel will judge the motion in the browser; stills can't show it.
4. **Death:** the pose reads, and the corpse frame is held. We keep it about 6 s, then sink it.
5. **Shield and weapons:** no shield for the man-at-arms (sheet 01 has none). Please do **sheet 16 (weapons)
   first**. Every remaining unit needs its real weapon, and it saves re-rendering them later.

## One request: memory (for the next units, not blocking)

Uploaded uncompressed, this atlas plus its mask take about **70 MB of GPU memory**: 2944 × 2312 RGBA each, with
mipmaps (a browser decodes even the grey mask to RGBA). Times 17 units, that is too much for integrated graphics.
On our side we'll compress to KTX2 in the build. On yours, two things would help a lot:

- **Trimmed frames:** instead of one union cell, give each frame its own rectangle and offset in the JSON. Most
  frames are far smaller than the 184 × 136 the death pose needs.

  ```json
  "frames": [[x, y, w, h, ox, oy], …]
  ```

  Index = `clip.start + dir × frames + frame`; `ox`, `oy` = where the anchor sits inside that rectangle.
  Pack with any tight packer.
- **Mask as a quarter-size image** is fine. Soft team edges survive scaling; we sample it with the same UVs.

If you prefer to keep the untrimmed grid, that works too. Say which and we'll read it. Go ahead with sheet 16 and
then the next units.
