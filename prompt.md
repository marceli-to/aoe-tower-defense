# Tower Defense – AoE Edition · prompt.md

Asset prompts and pipeline. Goal: one consistent look in the style of a classic late-90s isometric RTS:
detailed but readable at a small size, warm earthy colours, soft top-left sunlight, a slightly painterly
"pre-rendered" feel.

> Don't name the original game in prompts and don't attach screenshots of it. Describe the style instead.

---

## 0. Pipeline (same as Tin Wolf)

| What | How | Output |
|---|---|---|
| Units, villagers, unique units | ChatGPT **turnaround sheet** (§2) → **game-pack-generator** → rigged, animated GLB | `public/models/units/*.glb` |
| Towers, buildings, siege, resources, decor | ChatGPT **prop sheet** (§3) → game-pack-generator prop mode → GLB | `public/models/props/*.glb` |
| Horse (cavalry mount) | not from a sheet: Quaternius "Horse" (CC0, animated) or a gpg quadruped once available (§1.6) | GLB |
| Terrain | image generation → seamless textures for the splat shader (§4) | `public/textures/terrain/*` |
| UI textures, icons, emblems | image generation (§5–6) | `public/ui/*` |

Rules for the sheets (from Tin Wolf):
- **One new ChatGPT message per prompt.** Attach the first approved character sheet (the Man-at-arms) and, for buildings, the first approved building sheet, so style and palette match.
- Approved sheets go into `art/characters/sheets/` and `art/props/sheets/`, numbered like the prompt files (`art/characters/prompts/01-man-at-arms.txt` …).
- Then write a handoff md for the generator (`art/GENERATOR.md`, §1). The generator replies with a `*-REPLY.md` and the GLBs.

---

## 1. Handoff for game-pack-generator → `art/GENERATOR.md`

### 1.1 New style `rts` (folder `styles/rts/`)
- **Look:** medieval, realistic-ish proportions (**not chibi**), about **6.5 heads tall**, slightly broad shoulders and
  slightly oversized hands, weapons and shields, so silhouettes read when the unit is only ~50 px tall on screen.
- **Surface:** like `painted`: a baked hand-painted texture with soft light from the top-left, gentle wear,
  slightly desaturated earthy colours. This is what gives the pre-rendered 90s RTS feel.
- **Budget:** 1,500–3,000 tris per unit (up to ~200 on screen), 1 material, a texture of 512² or smaller. Siege/buildings: see §3.
- **Skeleton:** the standard KayKit `Rig_Medium` (same as Heerschar), so the clips and the `handslot.r/l` props work as in Heerschar.
- **Team colour:** everything drawn **#2F5F8F blue** on the sheets (tabard, shield face, banner, plume) goes onto one
  **team palette cell** (same mechanism as Heerschar's team cell 17). The game swaps it to red for the attacker with `recolor.ts`.
- **Archetypes:** `soldier-m` (all military units), `villager-m` and `villager-f`.

### 1.2 Clips the game needs (fixed names in the GLB)

| Name | For | Note |
|---|---|---|
| `idle`, `walk`, `run`, `die` | everyone | as in Heerschar |
| `attack_melee` | swords, spears, axes | one swing, with the hit frame marked |
| `attack_bow` | archer, longbowman | draw + release, release frame marked |
| `attack_crossbow` | crossbowman | aim + shoot |
| `attack_throw` | throwing axeman | |
| `chop`, `mine`, `forage`, `build`, `carry_walk` | villagers | `build` = hammering; `carry_walk` with a bundle on the shoulder |
| `ride_idle`, `ride_attack` | riders (scout, knight, mangudai) | sitting pose, legs fixed for the saddle; the game parents the rider to the horse's `saddle` point |

Search KayKit `Rig_Medium` clips first (Heerschar already uses many). Hand-keyframe only as a last resort.

### 1.3 Weapons & shields as separate prop GLBs
Like Heerschar's knight: sword, spear/pike, longsword, axe, throwing axe, bow, longbow, crossbow, round shield,
kite shield, all sized in metres with the `grip` point. Units share weapons, so a Militia and a Man-at-arms differ only in body and helmet.

### 1.4 Shared parts (build once, reuse)
| Slot | Parts |
|---|---|
| torso | padded gambeson, mail shirt + team tabard, plate + team surcoat (knight/teuton), leather jerkin (archer/skirmisher), peasant tunic (villager m), dress + apron (villager f), steppe coat (mongol) |
| head | 3–4 neutral faces + beards; the game mixes them per unit for variety |
| headwear | none, leather cap, kettle hat, nasal helmet, great helm, hood, fur hat, straw hat, head scarf |
| legs/feet | hose + boots, mail chausses, peasant trousers + wraps |

### 1.5 Prop mode (buildings, towers, siege)
- Size in metres (1 tile = 2 m), origin at the centre of the footprint on the ground.
- Named points: `muzzle` (where projectiles leave: tower windows, scorpion bolt, mangonel arm tip), `banner` (team flag), `door` (unit spawn).
- Team colour: banners, flags and roof trim on the team cell.
- Destroyed state: a separate `*-rubble.glb` per footprint size (2×2, 3×3, 4×4) is enough.
- Rams/mangonel/scorpion: separate wheel and arm meshes, named (`wheel_*`, `arm`), so the game can turn them in code.
- Budget: 2,000–6,000 tris per tower or building, the Castle up to 10,000.

### 1.6 Open question for the generator
Cavalry needs a horse with walk/run/idle/die/attack clips and a `saddle` point. Either import Quaternius' CC0 horse and add
the saddle point, or build a quadruped mode. Decide what's cheaper and report back.

---

## 2. Character sheets (ChatGPT)

### 2.1 Template: copy it, fill in [UNIT] and [OUTFIT]

```
Character turnaround sheet of one original game character: [UNIT] for a medieval
real-time strategy game seen from a high isometric camera.

Style: stylised 3D game asset in the look of late-1990s pre-rendered strategy games:
realistic-ish proportions, NOT chibi: about 6.5 heads tall, slightly broad shoulders,
slightly oversized hands, weapons and shield so the silhouette reads at a small size.
Hand-painted textures with soft light from the top left, gentle wear and dirt,
slightly desaturated earthy colours. Simple neutral face, no gore.

Outfit: [OUTFIT]
Every part in the team colour is a flat strong blue (#2F5F8F): [TEAM PARTS].
Colour palette limited to about 7 colours, including the team blue.

Layout: three views side by side in one row, left to right: FRONT view, SIDE view
(character facing left), BACK view. Strict orthographic views, no perspective, no
three-quarter angles. Same character, same size and same height in all three views,
feet resting on the same horizontal line, whole body visible with space around it.
Pose: standing straight, legs slightly apart, arms hanging down and slightly away from
the body so the hands don't touch the torso. Empty hands, no weapon, no shield
(weapons and shields are separate sheets).

Plain flat light grey background (#E8E8E8), no ground shadow, no floor, no text,
no labels, no frames, no extra characters.
```

For **riders**, add: `Pose: sitting astride an invisible horse, legs apart and bent at the knee as if in a saddle, arms forward holding invisible reins. No horse.`

### 2.2 Units

| # | File | [UNIT] | [OUTFIT] | [TEAM PARTS] |
|---|---|---|---|---|
| 01 | `01-man-at-arms` | a medieval man-at-arms foot soldier | knee-length mail shirt over a padded gambeson, team tabard over the mail, leather belt, nasal helmet, leather gloves, brown boots | tabard, helmet band |
| 02 | `02-militia` | a lightly equipped militia soldier | quilted padded gambeson, simple leather cap, rope belt, brown hose, worn shoes | gambeson trim, armband |
| 03 | `03-long-swordsman` | a veteran long swordsman | full mail with plate shoulder pieces and greaves, team surcoat, kettle hat, mail coif | surcoat, shoulder trim |
| 04 | `04-spearman` | a spearman / pikeman | padded jacket with small mail collar, team tabard, kettle hat, cloth leg wraps | tabard |
| 05 | `05-skirmisher` | a light skirmisher with javelins | short leather jerkin, team sash, hood down on the shoulders, bare forearms with bracers | sash, hood lining |
| 06 | `06-archer` | an archer | green-brown tunic, leather jerkin, team hood, quiver on the back, bracer on the left arm | hood |
| 07 | `07-crossbowman` | a crossbowman | padded gambeson, team tabard, round kettle helmet, bolt case at the hip | tabard |
| 08 | `08-scout-rider` | a light cavalry scout (rider only) | leather armour, team cape, open helmet, riding boots | cape |
| 09 | `09-knight-rider` | a heavy knight (rider only) | full plate armour, team surcoat, great helm with team plume | surcoat, plume |
| 10 | `10-villager-m` | a male medieval peasant villager | rough linen tunic, brown trousers with leg wraps, straw hat, leather belt with pouch | none (villagers have a blue armband only) |
| 11 | `11-villager-f` | a female medieval peasant villager | long brown dress, apron, head scarf, simple shoes | armband |
| 12 | `12-longbowman` | an English longbowman (Britons unique) | green hood, leather jerkin, team tabard, quiver of long arrows at the hip | tabard |
| 13 | `13-throwing-axeman` | a Frankish throwing axeman (Franks unique) | short mail, team cloak, long hair and moustache, belt with axe loops | cloak |
| 14 | `14-mangudai-rider` | a Mongol horse archer (Mongols unique, rider only) | fur-trimmed steppe coat, pointed fur hat, quiver at the hip | coat trim |
| 15 | `15-teutonic-knight` | a heavily armoured Teutonic knight on foot (Teutons unique) | full plate, white surcoat with a team-colour cross, great helm | cross, helm crest |

Weapon/shield sheet (one sheet, all items): use the prop template (§3) with `Item: a set of medieval weapons laid out side by side: arming sword, longsword, spear, pike, hand axe, throwing axe, short bow, longbow, crossbow, round shield (team blue face), kite shield (team blue face).` and `Layout: each item once, side view, in one row, same scale.`

---

## 3. Building, tower & siege sheets (ChatGPT)

### 3.1 Template

```
Prop reference sheet of one original game object, made to match the art style of the
attached sheets exactly. It belongs to a medieval real-time strategy game seen from a
high isometric camera.

Style: stylised 3D game asset in the look of late-1990s pre-rendered strategy games:
hand-painted textures, soft light from the top left, gentle wear, slightly desaturated
earthy colours (warm stone grey, timber brown, terracotta and slate roofs, thatch),
bold readable silhouette, details chunky enough to read when small.

Object: [OBJECT], [SIZE].
Team colour parts are a flat strong blue (#2F5F8F): [TEAM PARTS].

Layout: three views side by side in one row, left to right: FRONT view, SIDE view, TOP view.
Strict orthographic views, no perspective, no three-quarter angles. Same object at the same
scale in all views, standing on the same horizontal line, the whole object visible with
space around it. No characters, no effects, no ground.

Plain flat light grey background (#E8E8E8), no shadow, no floor, no text, no labels, no frames.
```

### 3.2 Objects (1 tile = 2 m)

| # | File | [OBJECT] | [SIZE] | [TEAM PARTS] |
|---|---|---|---|---|
| 20 | `20-watch-tower` | a simple wooden watch tower on four log stilts with a thatched roof and a small fighting platform | 1×1 tile, 2 × 2 × 6 m | a small pennant |
| 21 | `21-guard-tower` | a square stone guard tower with a wooden crenellated top and arrow slits | 1×1 tile, 2 × 2 × 8 m | banner on the top |
| 22 | `22-keep` | a tall round stone keep with battlements and a conical slate roof | 2×2 tiles, 4 × 4 × 12 m | two banners |
| 23 | `23-pike-garrison` | a small square wooden palisade enclosure with sharpened stakes facing out and pike racks | 2×2 tiles, 4 × 4 × 2.5 m | flag on a pole |
| 24 | `24-mangonel-tower` | a low round stone platform with a wooden mangonel on top (the arm as a separate piece) | 2×2 tiles, 4 × 4 × 6 m | banner |
| 25 | `25-scorpion-tower` | a wooden platform on a stone base with a large mounted bolt thrower | 1×1 tile, 2 × 2 × 4 m | pennant |
| 26 | `26-bombard-tower` | a squat round stone tower with a black iron cannon on top, smoke stains | 2×2 tiles, 4 × 4 × 8 m | banner |
| 27 | `27-palisade` | one straight section of sharpened log palisade wall | 1 tile long, 2 × 0.6 × 2.5 m | none |
| 28 | `28-stone-wall` | one straight section of grey stone wall with battlements, plus a matching corner piece | 1 tile long, 2 × 1 × 4 m | none |
| 30 | `30-town-center-dark` | a medieval town center in the Dark Age: a long timber hall with a thatched roof and a fenced yard | 3×3 tiles, 6 × 6 × 6 m | a banner by the door |
| 31 | `31-town-center-feudal` | the same town center in the Feudal Age: timber-framed hall on a stone foundation, wooden bell tower | 3×3 tiles | banner, roof trim |
| 32 | `32-town-center-castle` | the same town center in the Castle Age: stone hall with tiled roof and a small stone tower | 3×3 tiles | two banners |
| 33 | `33-town-center-imperial` | the same town center in the Imperial Age: grand stone hall with a tall spire and ornate details | 3×3 tiles | banners |
| 34 | `34-barracks` | a timber barracks on a stone base with weapon racks and a training dummy | 2×2 tiles, 4 × 4 × 5 m | banner, door awning |
| 35 | `35-archery-range` | an open timber hall with straw archery targets in front | 2×2 tiles | banner |
| 36 | `36-stable` | a timber stable with open stalls, hay bales and a wooden fence | 2×2 tiles | banner |
| 37 | `37-blacksmith` | a stone and timber workshop with an anvil, glowing forge and a smoking chimney | 2×2 tiles | sign |
| 38 | `38-castle` | a stone castle with four corner towers, a central keep and a gate | 4×4 tiles, 8 × 8 × 12 m | banners on all towers |
| 39 | `39-rubble` | piles of collapsed stone and broken timber in three footprint sizes, side by side | 2×2, 3×3, 4×4 tiles | none |
| 40 | `40-battering-ram` | a covered battering ram: a wooden roof frame on four wheels with a hanging log ram (wheels and log as separate pieces) | 1×2 tiles, 2 × 4 × 2.5 m | hides on the roof |
| 41 | `41-resources` | a set side by side: berry bush, gold mine pile, stone mine pile, small farm plot with wheat, stack of logs | 1×1 tile each | none |
| 42 | `42-trees` | a set side by side: two oaks, two pines, one birch, one tree stump | about 4–7 m tall | none |

Order: 20 first (it sets the building style together with sheet 01), then 30 (the Town Center sets the base look), then the rest.

---

## 4. Terrain textures (image generation, used directly)

Seamless square textures for the splat shader. 1024², top-down, no perspective. Afterwards check the tiling (2×2 tile it) and fix the seams.

```
Seamless tileable top-down ground texture for a late-1990s isometric strategy game,
hand-painted look, soft even light, slightly desaturated earthy colours,
[MATERIAL], no objects, no shadows from objects, no perspective, flat orthographic top view.
```

| File | [MATERIAL] |
|---|---|
| `grass` | short meadow grass with subtle colour variation and a few tiny flowers |
| `grass-dark` | darker lush grass for forest floors |
| `dirt` | dry trampled dirt with small pebbles |
| `road` | packed dirt road with faint wheel ruts |
| `sand` | sandy riverbank |
| `farm` | tilled soil rows with young wheat |
| `water` | shallow clear river water with soft ripples (also used animated in the shader) |
| `shore-foam` | a thin band of light water foam, for the water edge |

Future maps: one set per biome (`snow`, `desert`, `coastal`) with the same prompt and different materials. Folder: `textures/terrain/<biome>/`.

---

## 5. UI textures (image generation)

```
Seamless tileable texture for a medieval strategy game interface, flat front view,
[MATERIAL], soft even light, no text.
```
- `dark weathered wooden planks with iron rivets` (bottom panel)
- `carved grey stone blocks, slightly mossy` (top bar, frames)
- `aged parchment paper, warm beige, subtle stains and fibres` (tooltips, dialogs, draft cards)
- `ornate bronze frame corner piece, transparent background` (9-slice for panels)
- `diamond-shaped ornate stone frame with a transparent centre` (minimap)

Buttons: build the states (normal/hover/pressed/disabled) in CSS from one stone button texture.

---

## 6. Icons, portraits, emblems (image generation)

**Command and resource icons** (48×48 in game; generate at 512², downscale):
```
Classic late-1990s medieval strategy game command icon, square, painted illustration,
[SUBJECT], warm lighting, dark bevelled frame, readable at 48 pixels, no text.
```
- Resources: `roast meat leg` (food) · `stack of chopped logs` (wood) · `pile of gold coins` (gold) · `grey stone block` (stone) · `small peasant figure with tool` (villager)
- One per tower and building (a close-up of the building), age-ups (`wooden shield` → `iron helmet` → `castle silhouette` → `golden crown`), `hammer repairing wall`, `bell` (ready).
- Stances: `charging soldier silhouette`, `raised shield`, `planted spear`. Blacksmith: `sword on anvil`, `chainmail shirt`, `arrowhead`, `horse barding`.

**Unit portraits** for the info panel: render them from the GLBs in the game (bust camera), not from image generation, so they always match the models.

**Civ emblems** (256×256):
```
Medieval heraldic emblem on a shield, flat painted style with slight texture, [SYMBOL],
colours [COLOURS], centered, transparent background, no text.
```
| Civ | [SYMBOL] | [COLOURS] |
|---|---|---|
| Britons | three golden lions passant | red and gold |
| Franks | golden fleur-de-lis | royal blue and gold |
| Mongols | stylised horse and bow | deep blue and white |
| Teutons | black cross pattée | white and black |
| Byzantines (P2) | double-headed eagle | purple and gold |
| Japanese (P2) | stylised round crest with blossoms | red and white |

**Draft card background:** `Vertical aged parchment card with torn edges and a wax seal at the bottom, empty center area, flat front view, no text.`

---

## 7. Checklist before handing anything to the game

1. Sheets: three views line up, feet on one line, team parts in #2F5F8F, no stray props in the hands.
2. GLBs (from the generator): tris budget, clips under the fixed names (§1.2), `grip`/`muzzle`/`banner`/`saddle` points present, team cell set.
3. Textures: tiled 2×2 without visible seams. Icons readable at 48 px.
4. File names = data IDs (`unit_man_at_arms.glb` ↔ `units.ts: id: 'man_at_arms'`).
5. Add every source and licence to CREDITS.md.
