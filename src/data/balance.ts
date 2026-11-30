import type { AgeIndex, Difficulty, Resource, UnitLineId } from './types';

/** Every tuning number that is not a unit, structure or tech stat (plan §14). */
export const BALANCE = {
  /** Simulation tick, seconds. */
  dt: 1 / 20,
  waves: 20,
  /** Build phase before each wave; the first one is longer so the player can set up. */
  buildTime: 30,
  firstBuildTime: 60,
  villagerCap: 30,
  startVillagers: 6,
  /** Gathering: units per second while working, how much a villager carries, per resource. */
  gatherRate: { food: 1.2, wood: 1.05, gold: 0.95, stone: 0.95 } satisfies Record<Resource, number>,
  carry: 12,
  /** Wood in each tree (every blocking oak, pine and birch on the map is a wood source). */
  treeWood: 100,
  /** Repair: hit points per second per villager, and what a full repair costs as a share of the build cost's main resource. */
  repairRate: 12,
  repairCostPerHp: 0.5,
  /** Corpse stays this long (seconds). */
  corpseTime: 8,
  /** Defensive stance: how far units chase before they return (tiles). */
  leash: 6,
  /** Aggressive stance: how far units look for enemies (tiles). */
  aggressiveSight: 7,
  /** Attackers engage defender units this close to their path (tiles). */
  attackerAggro: 3.5,
  /** Selling a structure refunds this share of what it cost. */
  sellRefund: 0.5,
  /** Spawning: seconds between units of one group. */
  spawnInterval: 0.55,
  /** Wave budget = base * growth^wave * difficulty (plan §8). */
  waveBudgetBase: 170,
  waveBudgetGrowth: 1.18,
  /** Every fifth wave is a big one. */
  bigWaveEvery: 5,
  bigWaveMultiplier: 1.35,
  /** The bot reaches Feudal / Castle / Imperial before these waves (plan §7). */
  botAgeWaves: [4, 9, 14] as readonly number[],
  difficulty: {
    easy: { budget: 0.7, adaptive: 0.3 },
    standard: { budget: 1.0, adaptive: 0.7 },
    hard: { budget: 1.3, adaptive: 1.0 },
  } satisfies Record<Difficulty, { budget: number; adaptive: number }>,
  /** Share of a wave's budget the bot sends down its chosen weak lane. */
  weakLaneShare: 0.65,
} as const;

/** What the attacker bot may buy at each of its ages (unique unit from Castle Age). */
export const BOT_LINES_BY_AGE: Record<AgeIndex, UnitLineId[]> = {
  0: ['swordsman'],
  1: ['swordsman', 'spear', 'archer', 'skirmisher', 'scout'],
  2: ['swordsman', 'spear', 'archer', 'skirmisher', 'scout', 'knight', 'ram', 'unique'],
  3: ['swordsman', 'spear', 'archer', 'skirmisher', 'scout', 'knight', 'ram', 'unique'],
};

/** Hand-set first waves so the opening is gentle and readable; later waves come from the bot. */
export const WAVE_OVERRIDES: Record<number, { lines: Partial<Record<UnitLineId, number>> }> = {
  1: { lines: { swordsman: 4 } },
  2: { lines: { swordsman: 6 } },
};
