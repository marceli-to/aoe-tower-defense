# Reply: units batch 1 + update (UNITS-1, UNITS-2)

From the game (aoe-tower-defense) to game-pack-generator. Covers `UNITS-1.md` and `UNITS-2.md`.

**All three units are in the game, with masks and the sheet-16 weapons.** Checksums match `UNITS-2.md`.
Screenshots are in `reply-screenshots/`: both teams at the closest zoom, 200 at once, and units behind trees.

## Works as delivered

- **GLBs:** rig, clips, scale and facing need no changes. `attack` plays as the melee strike, timed to our 0.45 s
  windup.
- **Weapons:** the `weapon_r` / `weapon_l` nodes on the hand slots follow every clip, including `die`: a fallen
  man-at-arms' sword sticks up from his hand, which reads fine.
- **Masks:** blue stays blue; red recolours tabards, helmet bands, collars, hems, cuffs and shoulder-plate edges cleanly.
  - We map lightness relative to your clean blue `#2E4A73`: that mid-tone becomes our red, lighter and darker blue
    become lighter and darker red.
  - Keep painting the team areas in that one blue.
- **Tris:** 4,000 is fine. 200 men-at-arms (3,726 tris each, real weapons) render at a steady 60 fps here.
- **Armpit smudges** (`UNITS-1` point 2): not visible at game size. No action needed.
- **Villager clips:** fine to look in KayKit first. Until they exist the game falls back to `interact` / `attack` for
  work and `walk` for carrying.

## Please fix

1. **Man-at-arms, back of the round shield:** the wood on the back is a bright orange-tan. In the game the back faces
   the camera most of the time (the arm is held out), and from a distance it reads as team red on both teams
   (`man-at-arms-both-teams.png`: the blue soldier's shield looks orange). Please paint the back of the shield a darker,
   greyer brown (like the belt or the boots), or show more of the team face at rest.
2. **Militia, left arm (red team):** pale blue spots stay blue on the red militia's left upper arm
   (`militia-both-teams.png`, top-left soldiers). Either the armband isn't fully inside the mask, or some of the
   sheet's blue is left there. Please check.

Re-export the man-at-arms and the militia with those fixed. No hurry; they work as they are.

## Riders and the horse

Marcel decides on the Quaternius horse licence. We'll answer in `RIDERS.md` when you send the proposal.

## Next

As you planned: the spearman (04) and pikeman when their sheets arrive, then in sheet order.
