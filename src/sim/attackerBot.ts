import { BALANCE, BOT_LINES_BY_AGE, WAVE_OVERRIDES } from '../data/balance';
import { STRUCTURES } from '../data/structures';
import { UNITS } from '../data/units';
import type { UnitClass, UnitId, UnitLineId } from '../data/types';
import { nextFloat } from '../core/rng';
import { structureCentre } from './combat';
import { costValue, lineUnit, structureStats, unitCost } from './stats';
import type { GameState, WavePlan, WaveUnitPlan } from './types';

/**
 * The attacker bot (plan §8): each wave it gets a budget, scans the defence and buys counters,
 * always at least two unit classes, and sends most of the wave down the weaker lane.
 */

export interface DefenceScan {
  /** Tower damage per second by damage type. */
  dps: { pierce: number; melee: number; siege: number };
  /** Tower damage per second covering each lane. */
  laneDps: number[];
  towers: Record<string, number>;
  /** The player's army by class. */
  army: Record<UnitClass, number>;
  pikes: number;
  knights: number;
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function scanDefence(s: GameState): DefenceScan {
  const dps = { pierce: 0, melee: 0, siege: 0 };
  const laneDps = s.map.lanes.map(() => 0);
  const towers: Record<string, number> = {};
  for (const b of s.structures) {
    if (b.destroyed) continue;
    const def = STRUCTURES[b.type];
    if (!def.attack || def.kind === 'tc') continue;
    towers[b.type] = (towers[b.type] ?? 0) + 1;
    const st = structureStats(s, b.type);
    const d = st.attack / st.reload;
    dps[def.attack.type] += d;
    const c = structureCentre(b);
    s.map.lanes.forEach((lane, i) => {
      // Only the stretch before the lanes merge tells the lanes apart.
      const wps = lane.waypoints;
      let best = Infinity;
      for (let k = 1; k < wps.length - 1; k++) best = Math.min(best, segDist(c.x, c.y, wps[k - 1]!.x, wps[k - 1]!.y, wps[k]!.x, wps[k]!.y));
      if (best <= st.range + 1) laneDps[i]! += d;
    });
  }
  const army: Record<UnitClass, number> = { infantry: 0, archer: 0, cavalry: 0, siege: 0, villager: 0 };
  let pikes = 0;
  let knights = 0;
  for (const u of s.units) {
    if (u.side !== 'def' || u.state === 'dead') continue;
    army[u.cls]++;
    if (u.type === 'spearman' || u.type === 'pikeman') pikes++;
    if (u.type === 'knight') knights++;
  }
  return { dps, laneDps, towers, army, pikes, knights };
}

/** How much the bot wants each line against this defence (1 = neutral). */
function lineWeights(scan: DefenceScan, lines: UnitLineId[], adaptive: number): Map<UnitLineId, number> {
  const total = scan.dps.pierce + scan.dps.melee + scan.dps.siege + 1;
  const arrows = scan.dps.pierce / total;
  const pikeTowers = (scan.towers['pike_garrison'] ?? 0) + scan.pikes * 0.5;
  const stones = scan.towers['mangonel_tower'] ?? 0;
  const w = new Map<UnitLineId, number>();
  for (const l of lines) w.set(l, 1);
  const bump = (l: UnitLineId, v: number): void => {
    if (w.has(l)) w.set(l, w.get(l)! + v * adaptive);
  };
  // Many arrow towers: skirmishers soak arrows, rams break towers, armoured infantry push through.
  bump('skirmisher', arrows * 2.5);
  bump('ram', arrows * 1.5 + Math.min(2, (scan.towers['watch_tower'] ?? 0) * 0.15));
  bump('swordsman', arrows * 1.2);
  // Pikes: archers and infantry.
  bump('archer', pikeTowers * 0.5);
  bump('swordsman', pikeTowers * 0.3);
  bump('scout', -pikeTowers * 0.3);
  bump('knight', -pikeTowers * 0.4);
  // Mangonels: spread-out, fast cavalry.
  bump('scout', stones * 0.8);
  bump('knight', stones * 0.8);
  // The player's knights: spears.
  bump('spear', scan.knights * 0.4 + scan.army.cavalry * 0.2);
  // The player's archers: skirmishers and riders.
  bump('skirmisher', scan.army.archer * 0.25);
  bump('scout', scan.army.archer * 0.2);
  // Big infantry blobs: archers.
  bump('archer', scan.army.infantry * 0.15);
  for (const [k, v] of w) w.set(k, Math.max(0.15, v));
  return w;
}

function pickWeighted<T>(s: GameState, items: [T, number][]): T {
  const total = items.reduce((a, [, w]) => a + w, 0);
  let r = nextFloat(s) * total;
  for (const [item, w] of items) {
    r -= w;
    if (r <= 0) return item;
  }
  return items[items.length - 1]![0];
}

export function waveBudget(s: GameState, wave: number): number {
  const diff = BALANCE.difficulty[s.setup.difficulty];
  const big = wave % BALANCE.bigWaveEvery === 0 ? BALANCE.bigWaveMultiplier : 1;
  return BALANCE.waveBudgetBase * Math.pow(BALANCE.waveBudgetGrowth, wave - 1) * diff.budget * big;
}

/** Bucket counts into the vague words of the scout report. */
function vague(n: number): 'few' | 'some' | 'many' {
  return n <= 3 ? 'few' : n <= 8 ? 'some' : 'many';
}

/** Order inside a lane group: rams and foot in front, archers behind, riders last (they catch up). */
const MARCH_ORDER: Record<UnitClass, number> = { siege: 0, infantry: 1, archer: 2, cavalry: 3, villager: 4 };

export function planWave(s: GameState, wave: number): WavePlan {
  const age = s.att.age;
  const adaptive = BALANCE.difficulty[s.setup.difficulty].adaptive;
  const lanes = s.map.lanes.length;
  const units: UnitId[] = [];
  const override = s.map.waveOverrides?.[String(wave)] ?? WAVE_OVERRIDES[wave];
  if (override) {
    for (const [line, n] of Object.entries(override.lines) as [UnitLineId, number][]) {
      const u = lineUnit(s, 'att', line, age);
      if (u) for (let i = 0; i < n; i++) units.push(u);
    }
  } else {
    const lines = BOT_LINES_BY_AGE[age].filter((l) => lineUnit(s, 'att', l, age));
    const scan = scanDefence(s);
    const weights = lineWeights(scan, lines, adaptive);
    let budget = waveBudget(s, wave);
    const classes = new Set<UnitClass>();
    let guard = 0;
    while (guard++ < 400) {
      const affordable = lines
        .map((l) => [l, lineUnit(s, 'att', l, age)!] as const)
        .filter(([, u]) => costValue(unitCost(s, 'att', u)) <= budget)
        .map(([l, u]) => [[l, u], weights.get(l) ?? 1] as [[UnitLineId, UnitId], number]);
      if (affordable.length === 0) break;
      // The last picks must add a second class if the wave has only one so far.
      let pool = affordable;
      const cheapest = Math.min(...affordable.map(([[, u]]) => costValue(unitCost(s, 'att', u))));
      if (classes.size === 1 && budget < cheapest * 3) {
        const other = affordable.filter(([[, u]]) => !classes.has(UNITS[u].class));
        if (other.length) pool = other;
      }
      const [, u] = pickWeighted(s, pool);
      units.push(u);
      classes.add(UNITS[u].class);
      budget -= costValue(unitCost(s, 'att', u));
    }
  }
  // Lanes: most of the budget down the weaker lane (more so the more adaptive the bot is).
  const scan = scanDefence(s);
  let weak = 0;
  for (let i = 1; i < lanes; i++) if (scan.laneDps[i]! < scan.laneDps[weak]!) weak = i;
  const tied = scan.laneDps.every((d) => Math.abs(d - scan.laneDps[0]!) < 0.01);
  if (tied) weak = Math.floor(nextFloat(s) * lanes);
  const share = lanes === 1 ? 1 : tied ? 1 / lanes : 0.5 + (BALANCE.weakLaneShare - 0.5) * (0.4 + 0.6 * adaptive);
  const plans: WaveUnitPlan[] = units.map((unit) => ({
    unit,
    lane: lanes === 1 || nextFloat(s) < share ? weak : (weak + 1 + Math.floor(nextFloat(s) * (lanes - 1))) % lanes,
  }));
  plans.sort((a, b) => a.lane - b.lane || MARCH_ORDER[UNITS[a.unit].class] - MARCH_ORDER[UNITS[b.unit].class]);
  const report = s.map.lanes.map((_, lane) => {
    const counts: Partial<Record<UnitClass, number>> = {};
    for (const p of plans) if (p.lane === lane) counts[UNITS[p.unit].class] = (counts[UNITS[p.unit].class] ?? 0) + 1;
    const classes: Partial<Record<UnitClass, 'few' | 'some' | 'many'>> = {};
    for (const [k, n] of Object.entries(counts) as [UnitClass, number][]) classes[k] = vague(n);
    return { lane, classes };
  });
  return { wave, units: plans, report };
}
