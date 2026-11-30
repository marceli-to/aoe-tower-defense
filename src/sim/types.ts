import type {
  AgeIndex,
  CivId,
  Cost,
  DamageType,
  Difficulty,
  ProjectileKind,
  Resource,
  Side,
  StructureId,
  TechId,
  UnitClass,
  UnitId,
  UnitLineId,
} from '../data/types';
import type { MapDef } from '../data/schema';
import type { Grid } from './map';

export type Stance = 'aggressive' | 'defensive' | 'ground';
export type Phase = 'draft' | 'build' | 'wave' | 'won' | 'lost';

/** Resolved stats of a unit type for one side (civ, techs and age applied). */
export interface UnitStats {
  hp: number;
  attack: number;
  damageType: DamageType;
  range: number;
  minRange: number;
  reload: number;
  windup: number;
  meleeArmor: number;
  pierceArmor: number;
  speed: number;
}

export interface StructureStats {
  hp: number;
  attack: number;
  range: number;
  minRange: number;
  reload: number;
  splash: number;
  meleeArmor: number;
  pierceArmor: number;
}

export type UnitState = 'idle' | 'move' | 'attack' | 'gather' | 'return' | 'repair' | 'dead';

export type VillagerJob = { kind: 'gather'; site: number } | { kind: 'repair'; structure: number } | null;

export interface Unit {
  id: number;
  type: UnitId;
  cls: UnitClass;
  side: Side;
  x: number;
  y: number;
  /** Position at the previous tick, for interpolation in the view. */
  px: number;
  py: number;
  facing: number;
  radius: number;
  hp: number;
  maxHp: number;
  state: UnitState;
  /** Seconds into the current attack (windup), or -1. */
  swing: number;
  cooldown: number;
  /** Current target id; `targetKind` says whether it is a unit or a structure. */
  target: number;
  targetKind: 'unit' | 'structure' | null;
  /** Attackers: lane and the next waypoint index. */
  lane: number;
  waypoint: number;
  /** Sideways offset from the lane's centre line, so a wave does not walk in single file. */
  offset: number;
  /** Path being followed (tile centres), next index. */
  path: { x: number; y: number }[];
  pathIndex: number;
  /** Where the path leads (to repath when the goal moves). */
  goalX: number;
  goalY: number;
  repathIn: number;
  /** Defenders. */
  stance: Stance;
  homeX: number;
  homeY: number;
  /** Player move order in progress: ignore enemies until arrived. */
  ordered: boolean;
  /** Villagers. */
  job: VillagerJob;
  carrying: number;
  carryType: Resource | null;
  workTimer: number;
  /** Seconds since death (corpse) . */
  deadFor: number;
  /** Seconds since last damage, for HP bar display. */
  hurtAgo: number;
  /** Seconds stuck (no progress) — triggers a repath. */
  stuck: number;
}

export interface TrainingItem {
  line: UnitLineId;
  unit: UnitId;
  progress: number;
  time: number;
}

export interface Structure {
  id: number;
  type: StructureId;
  side: Side;
  /** Top-left tile and footprint. */
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  /** 0..1; below 1 the structure is a construction site. */
  built: number;
  buildTime: number;
  /** Tower upgrade in progress. */
  upgrading: { to: StructureId; progress: number; time: number } | null;
  cooldown: number;
  swing: number;
  /** Attack target (unit id) or ground point for ballistic shots. */
  target: number;
  facing: number;
  queue: TrainingItem[];
  research: { tech: TechId; progress: number; time: number } | null;
  rallyX: number;
  rallyY: number;
  /** Farms: food left. */
  food: number;
  /** What it cost, for selling. */
  spent: Cost;
  destroyed: boolean;
  deadFor: number;
  hurtAgo: number;
}

export interface ResourceSite {
  id: number;
  type: 'berries' | 'wood' | 'gold' | 'stone' | 'farm';
  resource: Resource;
  x: number;
  y: number;
  amount: number;
  /** Farm sites belong to a structure. */
  structure: number;
  /** Trees: index into `map.decor` (the view removes the tree when it is felled). */
  decor?: number;
}

export interface Projectile {
  id: number;
  kind: ProjectileKind;
  side: Side;
  x: number;
  y: number;
  /** Height in tiles above the ground (for the view's arc). */
  z: number;
  px: number;
  py: number;
  pz: number;
  sx: number;
  sy: number;
  sz: number;
  /** Ground target point. */
  tx: number;
  ty: number;
  /** Homing target (unit or structure), or 0. */
  target: number;
  targetKind: 'unit' | 'structure' | null;
  speed: number;
  /** 0..1 along the flight. */
  t: number;
  duration: number;
  damage: number;
  damageType: DamageType;
  bonus: Partial<Record<UnitClass | 'building', number>>;
  splash: number;
  line: boolean;
  /** Line shots: direction and units already hit. */
  dirX: number;
  dirY: number;
  hit: number[];
  range: number;
  /** Who fired (for kill credit). */
  source: number;
}

export type GameEvent =
  | { kind: 'shot'; projectile: ProjectileKind; x: number; y: number; source: number }
  | { kind: 'swing'; unit: number }
  | { kind: 'hit'; x: number; y: number; damage: number; damageType: DamageType; targetKind: 'unit' | 'structure'; target: number }
  | { kind: 'splash'; x: number; y: number; radius: number }
  | { kind: 'death'; unit: number; side: Side; type: UnitId; x: number; y: number }
  | { kind: 'destroyed'; structure: number; type: StructureId; x: number; y: number; w: number; h: number }
  | { kind: 'built'; structure: number; type: StructureId }
  | { kind: 'trained'; unit: number; type: UnitId }
  | { kind: 'researched'; tech: TechId }
  | { kind: 'ageStarted'; age: AgeIndex }
  | { kind: 'ageReached'; age: AgeIndex; side: Side }
  | { kind: 'waveStart'; wave: number }
  | { kind: 'waveCleared'; wave: number }
  | { kind: 'tcAttacked' }
  | { kind: 'bounty'; gold: number; x: number; y: number }
  | { kind: 'deposit'; resource: Resource; amount: number }
  | { kind: 'treeFelled'; decor: number; x: number; y: number }
  | { kind: 'won' }
  | { kind: 'lost' }
  | { kind: 'notice'; text: string };

export interface WaveUnitPlan {
  unit: UnitId;
  lane: number;
}

export interface WavePlan {
  wave: number;
  units: WaveUnitPlan[];
  /** What the scout report says (rough composition by class, per lane). */
  report: { lane: number; classes: Partial<Record<UnitClass, 'few' | 'some' | 'many'>> }[];
}

export interface GameSetup {
  seed: number;
  map: MapDef;
  difficulty: Difficulty;
  attackerCiv: CivId;
  defenderCiv: CivId | null;
  /** Debug: start at this wave (with a resource boost). */
  startWave?: number;
}

export interface SideState {
  civ: CivId | null;
  age: AgeIndex;
  techs: TechId[];
}

export interface Stats {
  kills: number;
  lost: number;
  gathered: Record<Resource, number>;
  structuresBuilt: number;
  structuresLost: number;
}

export interface GameState {
  rngState: number;
  setup: GameSetup;
  map: MapDef;
  grid: Grid;
  /** Bumped whenever the blocking layout changes (structures built or destroyed), for flow fields. */
  gridVersion: number;
  time: number;
  tick: number;
  phase: Phase;
  /** Seconds left in the build phase. */
  phaseTimer: number;
  wave: number;
  plan: WavePlan | null;
  /** Units of the current wave still to spawn, with their spawn time offsets. */
  spawnQueue: { unit: UnitId; lane: number; at: number }[];
  waveTime: number;
  resources: Record<Resource, number>;
  def: SideState;
  att: SideState;
  /** Defender age-up in progress. */
  ageUp: { to: AgeIndex; progress: number; time: number } | null;
  units: Unit[];
  structures: Structure[];
  sites: ResourceSite[];
  projectiles: Projectile[];
  nextId: number;
  events: GameEvent[];
  stats: Stats;
  /** Stat caches, cleared on research / age change. */
  cache: { units: Map<string, UnitStats>; structures: Map<string, StructureStats> };
  tcId: number;
}
