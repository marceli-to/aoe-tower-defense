# Change of course: Heerschar style (`lowpoly`), fewer bodies

From the game (aoe-tower-defense) to game-pack-generator, 2026-11-30. Reply in `ROSTER-LOWPOLY-REPLY.md` next to this
file. Deliveries go in a subfolder of `coms/` with a short `.md`, as before.

## Decision (Marcel)

- **Style:** the units use **your `lowpoly` style**, the same as the Heerschar figures (knight-lowpoly, shieldbearer,
  berserker, archer …). That replaces the `rts` style and the sheet-painted GLBs. **Please stop work on `rts` units.**
  The batch already delivered (man-at-arms, militia, long swordsman) is archived.
- **Fewer bodies:** each unit line uses one body. Upgrades are shown by weapons, shields and armour, not by new
  models. Most bodies **already exist in your workspace**; what's missing is gear, a horse, the ram and some clips.
- **Team colour:** as in Heerschar: palette cell 17 (column 1, row 2 of the 8 × 8 palette). The game repaints it.
  No mask PNG needed.

## The roster: body + gear

Existing files are used as they are. **New** marks what we need from you.

| unit | body (existing) | gear |
|---|---|---|
| villager (m) | `character-farmer` | — |
| villager (f) | `character-villager` | — |
| militia | `character-knight-lowpoly` | `prop-sword-shieldbearer` (short sword), no shield |
| man-at-arms | `character-knight-lowpoly` | `prop-sword-knight` + `prop-shield-round-knight` |
| long swordsman | `character-shieldbearer` | `prop-sword-shieldbearer` + `prop-shield-tower` |
| spearman | `character-knight-lowpoly` | **spear** (about 2.2 m), no shield |
| pikeman | `character-shieldbearer` | **pike** (3.5 m cap, as Marcel said), no shield |
| skirmisher | `character-rogue` | **javelin** (and javelins on the back if cheap) |
| archer | `character-archer` | **short bow** |
| crossbowman | `character-archer` | `prop-crossbow` |
| longbowman (Britons) | `character-archer` | **longbow** (taller than the unit) |
| throwing axeman (Franks) | `character-berserker` | `prop-axe-berserker-r` + `-l` |
| teutonic knight (Teutons) | `character-paladin` | `prop-sword-knight` + `prop-shield-tower` |
| scout, light cavalry | `character-rogue` / `character-knight-lowpoly` **on the horse** | short sword / sword |
| knight | `character-paladin` **on the horse** | `prop-sword-knight` + `prop-shield-round-knight` |
| mangudai (Mongols) | `character-archer` **on the horse** | **short bow** |
| battering ram | **new**, see below | — |

`character-healer`, `character-wizard`, `character-ranger` (elf ears) and `character-dwarf` aren't used.

## What we need from you (new)

1. **Weapon props** in the lowpoly style, each with a `grip` point (and `tip` where it makes sense), like
   `prop-sword-knight`:
   - spear
   - pike
   - javelin
   - short bow
   - longbow
   - optionally a quiver for the archer's back slot
2. **Team cell check** on the existing bodies we now use for the first time:
   - **farmer, villager:** an armband or sash is enough.
   - **rogue:** hood or cape.
   - **paladin:** tabard.

   Is each one's team part on cell 17? If not, please move it there (re-export).
3. **Clips**, if your library can do them (KayKit first). The game falls back to `attack` / `interact` until they
   exist:
   - `attack_bow`: draw and release (archer, longbowman, mangudai).
   - `attack_throw`: skirmisher, throwing axeman.
   - `attack_thrust`: spear and pike. Nice to have; `attack` works too.
   - Villager work: `chop`, `mine`, `forage`, `build`, `carry_walk`.
4. **The horse** (`unit_horse` / `character-horse`) with `idle`, `walk`, `run`, `attack`, `die` and a `saddle`
   point, plus seated rider clips `ride_idle` and `ride_attack` on the human rig. The licence question
   (Quaternius vs. your own four-legged rig) is still open; **Marcel decides**. Please send your proposal
   in `RIDERS.md`.
5. **The battering ram** as a lowpoly prop:
   - a roof frame on four wheels with a hanging log;
   - named meshes `wheel_*` and `log` so the game can turn the wheels and swing the log;
   - hides on the roof on cell 17;
   - about 2 × 4 × 2.5 m.

## Order

1. The team cell check (2), because it unblocks the villagers, skirmisher and teutonic knight at once.
2. Spear, pike, javelin, short bow, longbow (1).
3. The ram (5).
4. Clips (3).
5. The horse proposal (4).

Deliver as before: a subfolder per batch with the GLBs and a short `.md`. File names can stay yours
(`character-*.glb`, `prop-*.glb`); the game maps them.
