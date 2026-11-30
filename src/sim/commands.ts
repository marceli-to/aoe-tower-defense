import { BALANCE } from '../data/balance';
import { AGES, TECHS } from '../data/progression';
import { STRUCTURES } from '../data/structures';
import { UNITS } from '../data/units';
import type { AgeIndex, CivId, Resource, StructureId, TechId, UnitLineId } from '../data/types';
import { aliveStructure, aliveUnit, destroyStructure } from './combat';
import { canPlace, wouldSeal } from './map';
import { formationSlots, goTo } from './movement';
import { canAfford, lineUnit, pay, refund, structureCost, unitCost } from './stats';
import { addStructure, refreshStats, techAvailable } from './structures';
import type { GameState, Stance } from './types';
import { clearTarget, setTarget } from './units';
import { siteById, siteStand } from './villagers';
import { enterBuild, startWave } from './waves';

/** Player commands: the only way input reaches the simulation (plan §2). Invalid ones are ignored with a notice. */
export type Command =
  | { kind: 'pickCiv'; civ: CivId }
  | { kind: 'place'; structure: StructureId; x: number; y: number }
  | { kind: 'upgrade'; structure: number }
  | { kind: 'sell'; structure: number }
  | { kind: 'train'; structure: number; line: UnitLineId }
  | { kind: 'cancelTrain'; structure: number; index: number }
  | { kind: 'research'; structure: number; tech: TechId }
  | { kind: 'ageUp' }
  | { kind: 'move'; units: number[]; x: number; y: number }
  | { kind: 'attack'; units: number[]; target: number; targetKind: 'unit' | 'structure' }
  | { kind: 'stance'; units: number[]; stance: Stance }
  | { kind: 'stop'; units: number[] }
  | { kind: 'gather'; units: number[]; site: number }
  | { kind: 'repair'; units: number[]; structure: number }
  | { kind: 'rally'; structure: number; x: number; y: number }
  | { kind: 'ready' };

const RES_NAMES: Record<Resource, string> = { food: 'food', wood: 'wood', gold: 'gold', stone: 'stone' };

function notice(s: GameState, text: string): void {
  s.events.push({ kind: 'notice', text });
}

function missing(s: GameState, cost: Partial<Record<Resource, number>>): string {
  const lack = (Object.entries(cost) as [Resource, number][]).filter(([k, v]) => s.resources[k] < v).map(([k]) => RES_NAMES[k]);
  return `Not enough ${lack.join(' and ')}.`;
}

function countOf(s: GameState, type: StructureId): number {
  return s.structures.filter((b) => !b.destroyed && b.type === type).length;
}

export function placeError(s: GameState, type: StructureId, x: number, y: number): string | null {
  const def = STRUCTURES[type];
  if (!def.buildable) return 'That cannot be built.';
  if (def.age > s.def.age) return `Requires the ${AGES[def.age]!.name}.`;
  if (def.limit && countOf(s, type) >= def.limit) return `Only ${def.limit} ${def.name} allowed.`;
  if (!canPlace(s.grid, x, y, def.size[0], def.size[1], def.mask)) return def.mask === 'building' ? 'Build that inside your base.' : 'Cannot build there.';
  // It must not seal off the Town Center, a resource or one of our units (farms are walked over).
  if (def.kind !== 'farm') {
    const tc = s.structures.find((b) => b.id === s.tcId && !b.destroyed);
    if (tc) {
      const must: { x: number; y: number; touch: boolean }[] = [];
      for (const site of s.sites) if (site.amount > 0 && site.type !== 'farm' && site.decor === undefined) must.push({ x: site.x, y: site.y, touch: site.type !== 'wood' });
      for (const u of s.units) {
        if (u.side !== 'def' || u.state === 'dead') continue;
        const tx = Math.floor(u.x);
        const ty = Math.floor(u.y);
        // Units under the new footprint step out; check where they would go instead.
        if (tx >= x && tx < x + def.size[0] && ty >= y && ty < y + def.size[1]) continue;
        must.push({ x: tx, y: ty, touch: true });
      }
      for (const lane of s.map.lanes) {
        const last = lane.waypoints[lane.waypoints.length - 1]!;
        must.push({ x: Math.floor(last.x), y: Math.floor(last.y), touch: true });
      }
      if (wouldSeal(s.grid, x, y, def.size[0], def.size[1], tc, must)) return 'That would block the way.';
    }
  }
  // Nobody may stand where it goes.
  for (const u of s.units) {
    if (u.state === 'dead' || u.side !== 'att') continue;
    if (u.x > x - u.radius && u.x < x + def.size[0] + u.radius && u.y > y - u.radius && u.y < y + def.size[1] + u.radius) return 'Enemies are in the way.';
  }
  const cost = structureCost(s, type);
  if (!canAfford(s, cost)) return missing(s, cost);
  return null;
}

export function applyCommand(s: GameState, c: Command): void {
  if (s.phase === 'won' || s.phase === 'lost') return;
  if (s.phase === 'draft' && c.kind !== 'pickCiv') return;
  switch (c.kind) {
    case 'pickCiv': {
      if (s.phase !== 'draft') return;
      s.def.civ = c.civ;
      refreshStats(s);
      // New stats apply to the units already standing (villagers).
      enterBuild(s, s.setup.startWave ? BALANCE.buildTime : BALANCE.firstBuildTime);
      return;
    }
    case 'place': {
      const err = placeError(s, c.structure, c.x, c.y);
      if (err) return notice(s, err);
      const cost = structureCost(s, c.structure);
      pay(s, cost);
      addStructure(s, c.structure, c.x, c.y, 0, cost);
      return;
    }
    case 'upgrade': {
      const b = aliveStructure(s, c.structure);
      if (!b || b.built < 1 || b.upgrading) return;
      const to = STRUCTURES[b.type].upgradeTo;
      if (!to) return;
      const def = STRUCTURES[to];
      if (def.age > s.def.age) return notice(s, `Requires the ${AGES[def.age]!.name}.`);
      const cost = structureCost(s, to);
      if (!canAfford(s, cost)) return notice(s, missing(s, cost));
      pay(s, cost);
      for (const [k, v] of Object.entries(cost) as [Resource, number][]) b.spent[k] = (b.spent[k] ?? 0) + v;
      b.upgrading = { to, progress: 0, time: def.buildTime };
      return;
    }
    case 'sell': {
      const b = aliveStructure(s, c.structure);
      if (!b || b.id === s.tcId) return;
      refund(s, b.spent, b.built < 1 ? 1 : BALANCE.sellRefund);
      for (const it of b.queue) refund(s, unitCost(s, 'def', it.unit), 1);
      if (b.research) refund(s, TECHS[b.research.tech].cost, 1);
      destroyStructure(s, b);
      // Selling is not losing.
      s.stats.structuresLost--;
      return;
    }
    case 'train': {
      const b = aliveStructure(s, c.structure);
      if (!b || b.built < 1) return;
      if (!STRUCTURES[b.type].trains?.includes(c.line)) return;
      const unit = lineUnit(s, 'def', c.line, s.def.age);
      if (!unit) return notice(s, 'Not available yet.');
      if (b.queue.length >= 5) return notice(s, 'The queue is full.');
      const cost = unitCost(s, 'def', unit);
      if (!canAfford(s, cost)) return notice(s, missing(s, cost));
      pay(s, cost);
      b.queue.push({ line: c.line, unit, progress: 0, time: UNITS[unit].trainTime });
      return;
    }
    case 'cancelTrain': {
      const b = aliveStructure(s, c.structure);
      const it = b?.queue[c.index];
      if (!b || !it) return;
      refund(s, unitCost(s, 'def', it.unit), 1);
      b.queue.splice(c.index, 1);
      return;
    }
    case 'research': {
      const b = aliveStructure(s, c.structure);
      if (!b || b.built < 1 || b.research || !STRUCTURES[b.type].researches?.includes(c.tech)) return;
      if (!techAvailable(s, c.tech)) return notice(s, 'Not available yet.');
      if (s.structures.some((x) => x.research?.tech === c.tech)) return;
      const t = TECHS[c.tech];
      if (!canAfford(s, t.cost)) return notice(s, missing(s, t.cost));
      pay(s, t.cost);
      b.research = { tech: c.tech, progress: 0, time: t.time };
      return;
    }
    case 'ageUp': {
      if (s.ageUp || s.def.age >= 3) return;
      const next = AGES[s.def.age + 1]!;
      if (!canAfford(s, next.cost)) return notice(s, missing(s, next.cost));
      pay(s, next.cost);
      s.ageUp = { to: next.index as AgeIndex, progress: 0, time: next.time };
      s.events.push({ kind: 'ageStarted', age: next.index });
      return;
    }
    case 'move': {
      const units = c.units.map((id) => aliveUnit(s, id)).filter((u) => u && u.side === 'def') as NonNullable<ReturnType<typeof aliveUnit>>[];
      const slots = formationSlots(units.length, c.x, c.y);
      // Nearest unit takes the nearest slot, roughly: sort both by the same axis.
      const order = [...units].sort((a, b) => a.x + a.y - (b.x + b.y));
      const slotOrder = [...slots].sort((a, b) => a.x + a.y - (b.x + b.y));
      order.forEach((u, i) => {
        const slot = slotOrder[i]!;
        clearTarget(u);
        u.job = null;
        u.ordered = true;
        u.swing = -1;
        u.homeX = slot.x;
        u.homeY = slot.y;
        goTo(s, u, slot.x, slot.y);
      });
      return;
    }
    case 'attack': {
      for (const id of c.units) {
        const u = aliveUnit(s, id);
        if (!u || u.side !== 'def') continue;
        if (u.type === 'villager' && c.targetKind === 'structure') continue;
        setTarget(u, c.target, c.targetKind);
        u.ordered = true;
        u.job = null;
      }
      return;
    }
    case 'stance': {
      for (const id of c.units) {
        const u = aliveUnit(s, id);
        if (u && u.side === 'def' && u.cls !== 'villager') u.stance = c.stance;
      }
      return;
    }
    case 'stop': {
      for (const id of c.units) {
        const u = aliveUnit(s, id);
        if (!u || u.side !== 'def') continue;
        clearTarget(u);
        u.ordered = false;
        u.path = [];
        u.job = null;
        u.homeX = u.x;
        u.homeY = u.y;
        u.state = 'idle';
      }
      return;
    }
    case 'gather': {
      const site = siteById(s, c.site);
      if (!site || site.amount <= 0) return;
      for (const id of c.units) {
        const u = aliveUnit(s, id);
        if (!u || u.cls !== 'villager') continue;
        clearTarget(u);
        u.ordered = false;
        u.job = { kind: 'gather', site: site.id };
        u.state = u.carrying > 0 && u.carryType !== site.resource ? 'gather' : u.state === 'return' ? 'return' : 'gather';
        const at = siteStand(site);
        goTo(s, u, at.x, at.y);
      }
      return;
    }
    case 'repair': {
      const b = aliveStructure(s, c.structure);
      if (!b) return;
      for (const id of c.units) {
        const u = aliveUnit(s, id);
        if (!u || u.cls !== 'villager') continue;
        clearTarget(u);
        u.ordered = false;
        u.job = { kind: 'repair', structure: b.id };
        u.state = 'move';
        u.path = [];
      }
      return;
    }
    case 'rally': {
      const b = aliveStructure(s, c.structure);
      if (!b) return;
      b.rallyX = c.x;
      b.rallyY = c.y;
      return;
    }
    case 'ready': {
      if (s.phase === 'build') startWave(s);
      return;
    }
  }
}
