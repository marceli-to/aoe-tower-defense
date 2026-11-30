import { CIVS, TECHS } from '../data/progression';
import { STRUCTURES } from '../data/structures';
import { UNIT_LINES, UNITS } from '../data/units';
import type { AgeIndex, Cost, Modifier, Resource, Side, StatKey, StructureId, UnitId, UnitLineId } from '../data/types';
import type { GameState, StructureStats, UnitStats } from './types';

/** Every modifier that applies to a side: its civ's bonus for its role, then its techs. */
function sideMods(s: GameState, side: Side): Modifier[] {
  const st = side === 'att' ? s.att : s.def;
  const mods: Modifier[] = [];
  if (st.civ) mods.push(...(side === 'att' ? CIVS[st.civ].attacker : CIVS[st.civ].defender));
  for (const t of st.techs) mods.push(...TECHS[t].mods);
  return mods;
}

function touchesUnit(m: Modifier, id: UnitId): boolean {
  if (!m.units) return false;
  if (m.units === 'all') return true;
  const def = UNITS[id];
  return m.units.includes(def.class) || m.units.includes(id);
}

function touchesStructure(m: Modifier, id: StructureId): boolean {
  if (!m.structures) return false;
  if (m.structures === 'towers') return STRUCTURES[id].kind === 'tower';
  return m.structures.includes(id);
}

function apply(base: number, mods: Modifier[], stat: StatKey): number {
  let v = base;
  for (const m of mods) if (m.stat === stat && m.add) v += m.add;
  for (const m of mods) if (m.stat === stat && m.mul) v *= m.mul;
  return v;
}

export function unitStats(s: GameState, side: Side, id: UnitId): UnitStats {
  const key = `${side}:${id}`;
  const hit = s.cache.units.get(key);
  if (hit) return hit;
  const def = UNITS[id];
  const mods = sideMods(s, side).filter((m) => touchesUnit(m, id));
  // Range bonuses only help ranged units.
  const ranged = def.attack.range > 0;
  const stats: UnitStats = {
    hp: Math.round(apply(def.hp, mods, 'hp')),
    attack: apply(def.attack.damage, mods, 'attack'),
    damageType: def.attack.type,
    range: ranged ? apply(def.attack.range, mods, 'range') : def.attack.range,
    minRange: def.attack.minRange ?? 0,
    reload: apply(def.attack.reload, mods, 'reload'),
    windup: def.attack.windup,
    meleeArmor: apply(def.meleeArmor, mods, 'meleeArmor'),
    pierceArmor: apply(def.pierceArmor, mods, 'pierceArmor'),
    speed: apply(def.speed, mods, 'speed'),
  };
  s.cache.units.set(key, stats);
  return stats;
}

/** Structures always belong to the defender. */
export function structureStats(s: GameState, id: StructureId): StructureStats {
  const hit = s.cache.structures.get(id);
  if (hit) return hit;
  const def = STRUCTURES[id];
  const mods = sideMods(s, 'def').filter((m) => touchesStructure(m, id));
  const a = def.attack;
  const stats: StructureStats = {
    hp: Math.round(apply(def.hp, mods, 'hp')),
    attack: a ? apply(a.damage, mods, 'attack') : 0,
    range: a ? (a.aura ? a.range : apply(a.range, mods, 'range')) : 0,
    minRange: a?.minRange ?? 0,
    reload: a ? apply(a.reload, mods, 'reload') : 0,
    splash: a?.splash ? apply(a.splash, mods, 'splash') : 0,
    meleeArmor: apply(def.meleeArmor, mods, 'meleeArmor'),
    pierceArmor: apply(def.pierceArmor, mods, 'pierceArmor'),
  };
  s.cache.structures.set(id, stats);
  return stats;
}

function scaleCost(cost: Cost, mul: number): Cost {
  const out: Cost = {};
  for (const [k, v] of Object.entries(cost) as [Resource, number][]) out[k] = Math.round(v * mul);
  return out;
}

export function structureCost(s: GameState, id: StructureId): Cost {
  const mods = sideMods(s, 'def').filter((m) => touchesStructure(m, id) && m.stat === 'cost');
  return scaleCost(STRUCTURES[id].cost, apply(1, mods, 'cost'));
}

export function unitCost(s: GameState, side: Side, id: UnitId): Cost {
  const mods = sideMods(s, side).filter((m) => touchesUnit(m, id) && m.stat === 'cost');
  return scaleCost(UNITS[id].cost, apply(1, mods, 'cost'));
}

export function costValue(c: Cost): number {
  return (c.food ?? 0) + (c.wood ?? 0) + (c.gold ?? 0) + (c.stone ?? 0);
}

export function canAfford(s: GameState, c: Cost): boolean {
  return (Object.entries(c) as [Resource, number][]).every(([k, v]) => s.resources[k] >= v);
}

export function pay(s: GameState, c: Cost): void {
  for (const [k, v] of Object.entries(c) as [Resource, number][]) s.resources[k] -= v;
}

export function refund(s: GameState, c: Cost, share: number): void {
  for (const [k, v] of Object.entries(c) as [Resource, number][]) s.resources[k] += Math.floor(v * share);
}

/** The unit a training line yields for a side at an age (`unique` resolves through the civ). */
export function lineUnit(s: GameState, side: Side, line: UnitLineId, age: AgeIndex): UnitId | null {
  if (line === 'unique') {
    const civ = (side === 'att' ? s.att : s.def).civ;
    if (!civ) return null;
    const u = CIVS[civ].uniqueUnit;
    return UNITS[u].age <= age ? u : null;
  }
  let best: UnitId | null = null;
  for (const u of UNIT_LINES[line].steps) if (UNITS[u].age <= age) best = u;
  return best;
}

export function clearStatCache(s: GameState): void {
  s.cache.units.clear();
  s.cache.structures.clear();
}
