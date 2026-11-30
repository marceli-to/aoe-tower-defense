import { BALANCE } from '../data/balance';
import { STRUCTURES } from '../data/structures';
import { UNITS } from '../data/units';
import type { DamageType, TargetClass } from '../data/types';
import { occupy } from './map';
import { structureStats, unitStats } from './stats';
import type { GameState, Structure, Unit } from './types';

/**
 * Hit resolution (plan §4): `max(1, attack - armour[type]) * bonus(target class)`. Siege ignores
 * armour. Bonus multipliers come from the attack's definition.
 */
export function damageAgainst(
  attack: number,
  type: DamageType,
  bonus: Partial<Record<TargetClass, number>> | undefined,
  meleeArmor: number,
  pierceArmor: number,
  cls: TargetClass,
): number {
  const armor = type === 'melee' ? meleeArmor : type === 'pierce' ? pierceArmor : 0;
  return Math.max(1, attack - armor) * (bonus?.[cls] ?? 1);
}

export function damageUnit(
  s: GameState,
  u: Unit,
  attack: number,
  type: DamageType,
  bonus: Partial<Record<TargetClass, number>> | undefined,
): number {
  if (u.state === 'dead') return 0;
  const st = unitStats(s, u.side, u.type);
  const dmg = damageAgainst(attack, type, bonus, st.meleeArmor, st.pierceArmor, u.cls);
  u.hp -= dmg;
  u.hurtAgo = 0;
  s.events.push({ kind: 'hit', x: u.x, y: u.y, damage: dmg, damageType: type, targetKind: 'unit', target: u.id });
  if (u.hp <= 0) killUnit(s, u);
  return dmg;
}

export function killUnit(s: GameState, u: Unit): void {
  u.hp = 0;
  u.state = 'dead';
  u.deadFor = 0;
  u.path = [];
  u.target = 0;
  u.targetKind = null;
  s.events.push({ kind: 'death', unit: u.id, side: u.side, type: u.type, x: u.x, y: u.y });
  if (u.side === 'att') {
    const gold = UNITS[u.type].bounty;
    s.resources.gold += gold;
    s.stats.kills++;
    s.events.push({ kind: 'bounty', gold, x: u.x, y: u.y });
  } else {
    s.stats.lost++;
  }
}

export function damageStructure(
  s: GameState,
  b: Structure,
  attack: number,
  type: DamageType,
  bonus: Partial<Record<TargetClass, number>> | undefined,
): number {
  if (b.destroyed) return 0;
  const st = structureStats(s, b.type);
  const dmg = damageAgainst(attack, type, bonus, st.meleeArmor, st.pierceArmor, 'building');
  b.hp -= dmg;
  b.hurtAgo = 0;
  s.events.push({ kind: 'hit', x: b.x + b.w / 2, y: b.y + b.h / 2, damage: dmg, damageType: type, targetKind: 'structure', target: b.id });
  if (b.id === s.tcId && s.tick % 40 === 0) s.events.push({ kind: 'tcAttacked' });
  if (b.hp <= 0) destroyStructure(s, b);
  return dmg;
}

export function destroyStructure(s: GameState, b: Structure): void {
  b.hp = 0;
  b.destroyed = true;
  occupy(s.grid, b.x, b.y, b.w, b.h, 0);
  s.gridVersion++;
  s.stats.structuresLost++;
  // Farms take their field with them.
  for (const site of s.sites) if (site.structure === b.id) site.amount = 0;
  s.events.push({ kind: 'destroyed', structure: b.id, type: b.type, x: b.x, y: b.y, w: b.w, h: b.h });
  if (b.id === s.tcId && s.phase !== 'won') {
    s.phase = 'lost';
    s.events.push({ kind: 'lost' });
  }
}

/** Distance from a point to a structure's footprint (0 inside). */
export function distToStructure(b: Structure, x: number, y: number): number {
  const dx = Math.max(b.x - x, 0, x - (b.x + b.w));
  const dy = Math.max(b.y - y, 0, y - (b.y + b.h));
  return Math.hypot(dx, dy);
}

export function structureCentre(b: Structure): { x: number; y: number } {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

export function unitById(s: GameState, id: number): Unit | undefined {
  // Units are appended in id order: binary search.
  const list = s.units;
  let lo = 0;
  let hi = list.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const u = list[mid]!;
    if (u.id === id) return u;
    if (u.id < id) lo = mid + 1;
    else hi = mid - 1;
  }
  return undefined;
}

export function structureById(s: GameState, id: number): Structure | undefined {
  return s.structures.find((b) => b.id === id);
}

export function aliveUnit(s: GameState, id: number): Unit | null {
  const u = unitById(s, id);
  return u && u.state !== 'dead' ? u : null;
}

export function aliveStructure(s: GameState, id: number): Structure | null {
  const b = structureById(s, id);
  return b && !b.destroyed ? b : null;
}

/** A structure's max hit points while under construction scale with progress. */
export function constructionHp(b: Structure): number {
  return Math.max(1, b.maxHp * (0.1 + 0.9 * b.built));
}

export { BALANCE, STRUCTURES };
