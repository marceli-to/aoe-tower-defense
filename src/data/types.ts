/**
 * Shapes of the game's content. Every number that tunes the game lives in `src/data/`; the
 * simulation only reads these definitions (plan §14: no balance numbers in logic code).
 */
export type DamageType = 'melee' | 'pierce' | 'siege';
export type UnitClass = 'infantry' | 'archer' | 'cavalry' | 'siege' | 'villager';
/** What a hit is resolved against: a unit class, or a structure. */
export type TargetClass = UnitClass | 'building';
export type Resource = 'food' | 'wood' | 'gold' | 'stone';
export type Cost = Partial<Record<Resource, number>>;
export type AgeIndex = 0 | 1 | 2 | 3;
export type Side = 'def' | 'att';
export type CivId = 'britons' | 'franks' | 'mongols' | 'teutons';
export type Difficulty = 'easy' | 'standard' | 'hard';

export type ProjectileKind = 'arrow' | 'bolt' | 'stone' | 'cannonball' | 'axe' | 'javelin';

export type UnitId =
  | 'villager'
  | 'militia'
  | 'man_at_arms'
  | 'long_swordsman'
  | 'spearman'
  | 'pikeman'
  | 'skirmisher'
  | 'archer'
  | 'crossbowman'
  | 'scout'
  | 'light_cavalry'
  | 'knight'
  | 'battering_ram'
  | 'longbowman'
  | 'throwing_axeman'
  | 'mangudai'
  | 'teutonic_knight';

export type StructureId =
  | 'town_center'
  | 'watch_tower'
  | 'guard_tower'
  | 'keep'
  | 'pike_garrison'
  | 'mangonel_tower'
  | 'scorpion'
  | 'bombard_tower'
  | 'palisade'
  | 'stone_wall'
  | 'barracks'
  | 'archery_range'
  | 'stable'
  | 'blacksmith'
  | 'castle'
  | 'farm';

export type TechId =
  | 'forging'
  | 'iron_casting'
  | 'blast_furnace'
  | 'fletching'
  | 'bodkin_arrow'
  | 'bracer'
  | 'scale_mail'
  | 'chain_mail'
  | 'plate_mail'
  | 'scale_barding'
  | 'chain_barding'
  | 'plate_barding'
  | 'padded_archer'
  | 'leather_archer'
  | 'ring_archer';

/** A ranged or melee attack, shared by units and structures. */
export interface AttackDef {
  damage: number;
  type: DamageType;
  /** Tiles. 0 = melee contact. */
  range: number;
  minRange?: number;
  /** Seconds between attacks. */
  reload: number;
  /** Seconds from the start of an attack to the moment it lands or the projectile leaves. */
  windup: number;
  projectile?: ProjectileKind;
  /** Projectile speed in tiles per second. */
  projectileSpeed?: number;
  /** Splash radius in tiles (mangonel). */
  splash?: number;
  /** The projectile flies on in a line and hits everything on its way (scorpion). */
  line?: boolean;
  /** Hits every enemy in range at once (pike garrison). */
  aura?: boolean;
  /** Ballistic shots land where the target was (they can miss); homing ones always hit. */
  ballistic?: boolean;
  /** Damage multiplier by target class (plan §4). Missing = 1. */
  bonus?: Partial<Record<TargetClass, number>>;
}

export interface UnitDef {
  id: UnitId;
  name: string;
  class: UnitClass;
  hp: number;
  meleeArmor: number;
  pierceArmor: number;
  /** Tiles per second. */
  speed: number;
  /** Collision radius in tiles. */
  radius: number;
  /** How far the unit notices enemies, in tiles. */
  sight: number;
  attack: AttackDef;
  /** `buildings`: only ever attacks structures (rams). */
  targets: 'any' | 'buildings';
  cost: Cost;
  trainTime: number;
  pop: number;
  /** Gold the defender earns when one dies. */
  bounty: number;
  age: AgeIndex;
  /** Unique unit of this civ (both sides can field it). */
  unique?: CivId;
  /** Ranged units: shoot at towers in range while walking the lane. */
  harassTowers?: boolean;
  /** Cavalry raiders leave the lane for villagers this close (tiles). */
  raidRange?: number;
  /** Placeholder or final art: see `view/models/catalog.ts`. */
  look: string;
  blurb: string;
}

export type StructureKind = 'tc' | 'tower' | 'wall' | 'production' | 'blacksmith' | 'farm';
/** Where on the map a structure may be placed (`buildable` mask in the map file). */
export type PlaceMask = 'tower' | 'building';

export interface StructureDef {
  id: StructureId;
  name: string;
  kind: StructureKind;
  size: [number, number];
  hp: number;
  meleeArmor: number;
  pierceArmor: number;
  cost: Cost;
  buildTime: number;
  age: AgeIndex;
  mask: PlaceMask;
  attack?: AttackDef;
  /** Tower line: the structure this one turns into, and the age that unlocks it. */
  upgradeTo?: StructureId;
  /** Shown in the build menu (upgrades like Guard Tower are reached through `upgradeTo`). */
  buildable: boolean;
  trains?: UnitLineId[];
  researches?: TechId[];
  /** Only one may stand at a time (castle). */
  limit?: number;
  /** Farms: food in the field. */
  food?: number;
  hotkey: string;
  look: string;
  blurb: string;
}

/** A training line: the best version the trainer's age allows is trained (plan §4 roster). */
export type UnitLineId = 'villager' | 'swordsman' | 'spear' | 'skirmisher' | 'archer' | 'scout' | 'knight' | 'ram' | 'unique';

export interface UnitLineDef {
  id: UnitLineId;
  /** In age order; the last whose age is reached is trained. `unique` is resolved through the civ. */
  steps: UnitId[];
  hotkey: string;
}

/** Stat changes from civs and techs. */
export type StatKey = 'hp' | 'attack' | 'range' | 'meleeArmor' | 'pierceArmor' | 'speed' | 'reload' | 'splash' | 'cost';

export interface Modifier {
  /** Which units (by class or id) or structures (by id or `towers`) it touches. */
  units?: 'all' | readonly (UnitClass | UnitId)[];
  structures?: 'towers' | readonly StructureId[];
  stat: StatKey;
  add?: number;
  mul?: number;
}

export interface CivDef {
  id: CivId;
  name: string;
  /** Short line on the draft card. */
  attackerText: string;
  defenderText: string;
  attacker: Modifier[];
  defender: Modifier[];
  uniqueUnit: UnitId;
  emblem: string;
  colors: [string, string];
}

export interface TechDef {
  id: TechId;
  name: string;
  age: AgeIndex;
  cost: Cost;
  time: number;
  requires?: TechId;
  mods: Modifier[];
  hotkey: string;
  blurb: string;
}

export interface AgeDef {
  index: AgeIndex;
  name: string;
  cost: Cost;
  time: number;
  popCap: number;
}
