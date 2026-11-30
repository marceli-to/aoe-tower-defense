import { AGES } from '../data/progression';
import { STRUCTURES } from '../data/structures';
import type { CivId, Resource, StructureId, TechId } from '../data/types';
import { CIV_IDS } from '../data/progression';
import { int } from '../core/rng';
import { aliveStructure, structureCentre } from './combat';
import type { Command } from './commands';
import { placeError } from './commands';
import { canAfford, structureCost } from './stats';
import { popCap, techAvailable, villagerCount } from './structures';
import { siteOpen } from './villagers';
import type { GameState } from './types';

/**
 * A scripted defender (Heerschar's bot.ts idea): plays the economy and tower game well enough to
 * test balance headless and to autoplay with `?bot`. It never micro-manages units.
 */

/** Villager split by age: food-heavy early (villagers, Feudal), then wood and stone for towers. */
const SHARE: readonly Record<Resource, number>[] = [
  { food: 0.45, wood: 0.25, gold: 0.1, stone: 0.2 },
  { food: 0.3, wood: 0.3, gold: 0.15, stone: 0.25 },
  { food: 0.25, wood: 0.3, gold: 0.2, stone: 0.25 },
  { food: 0.2, wood: 0.3, gold: 0.25, stone: 0.25 },
];
/** Age up before these waves (if affordable). */
const AGE_AT = [0, 3, 8, 12];
const TECH_ORDER: TechId[] = ['fletching', 'bodkin_arrow', 'bracer', 'forging', 'scale_mail', 'iron_casting', 'chain_mail', 'blast_furnace', 'plate_mail'];

interface BotMemory {
  towerSpots: { x: number; y: number; score: number }[];
  bigSpots: { x: number; y: number; score: number }[];
}

const memory = new WeakMap<GameState, BotMemory>();

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Tiles scored by how much lane they cover (sampled every half tile), favouring the merged stretch. */
function scoreSpots(s: GameState, size: number, range: number): { x: number; y: number; score: number }[] {
  const samples: { x: number; y: number }[] = [];
  for (const lane of s.map.lanes) {
    const w = lane.waypoints;
    for (let i = 1; i < w.length; i++) {
      const a = w[i - 1]!;
      const b = w[i]!;
      const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2);
      for (let k = 0; k < n; k++) samples.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
    }
  }
  const out: { x: number; y: number; score: number }[] = [];
  const g = s.grid;
  for (let y = 0; y < g.h - size + 1; y++) {
    for (let x = 0; x < g.w - size + 1; x++) {
      let ok = true;
      for (let dy = 0; dy < size && ok; dy++) for (let dx = 0; dx < size && ok; dx++) if (g.buildable[(y + dy) * g.w + x + dx]! < 1) ok = false;
      if (!ok) continue;
      const cx = x + size / 2;
      const cy = y + size / 2;
      let score = 0;
      for (const p of samples) if (Math.hypot(p.x - cx, p.y - cy) <= range) score++;
      // Not right on the road's edge: leave room, and keep them a bit back.
      let near = Infinity;
      for (const lane of s.map.lanes) for (let i = 1; i < lane.waypoints.length; i++) near = Math.min(near, segDist(cx, cy, lane.waypoints[i - 1]!.x, lane.waypoints[i - 1]!.y, lane.waypoints[i]!.x, lane.waypoints[i]!.y));
      if (near < 1.6) score *= 0.6;
      out.push({ x, y, score });
    }
  }
  return out.sort((a, b) => b.score - a.score || a.y - b.y || a.x - b.x);
}

function mem(s: GameState): BotMemory {
  let m = memory.get(s);
  if (!m) {
    m = { towerSpots: scoreSpots(s, 1, 7), bigSpots: scoreSpots(s, 2, 7.5) };
    memory.set(s, m);
  }
  return m;
}

function count(s: GameState, types: StructureId[]): number {
  return s.structures.filter((b) => !b.destroyed && types.includes(b.type)).length;
}

function tryPlace(s: GameState, type: StructureId, spots: { x: number; y: number }[], out: Command[]): boolean {
  for (const p of spots) {
    if (placeError(s, type, p.x, p.y) === null) {
      out.push({ kind: 'place', structure: type, x: p.x, y: p.y });
      return true;
    }
  }
  return false;
}

/** A free 2×2 base tile close to the Town Center (for farms and buildings). */
function baseSpots(s: GameState, size: number): { x: number; y: number }[] {
  const tc = aliveStructure(s, s.tcId);
  if (!tc) return [];
  const c = structureCentre(tc);
  const out: { x: number; y: number; d: number }[] = [];
  for (let y = s.map.baseArea.y; y < s.map.baseArea.y + s.map.baseArea.h; y++) {
    for (let x = s.map.baseArea.x; x < s.map.baseArea.x + s.map.baseArea.w; x++) {
      out.push({ x, y, d: Math.hypot(x + size / 2 - c.x, y + size / 2 - c.y) });
    }
  }
  return out.filter((p) => p.d > 3).sort((a, b) => a.d - b.d);
}

/** Keep enough in reserve for the next age-up once it is due soon. */
function reserve(s: GameState): Partial<Record<Resource, number>> {
  const next = AGES[s.def.age + 1];
  if (!next || s.ageUp || s.wave + 1 < AGE_AT[next.index]!) return {};
  return next.cost;
}

function affordable(s: GameState, cost: Partial<Record<Resource, number>>): boolean {
  const r = reserve(s);
  return (Object.keys(cost) as Resource[]).every((k) => s.resources[k] - (r[k] ?? 0) >= (cost[k] ?? 0));
}

export function defenderBotCommands(s: GameState): Command[] {
  const out: Command[] = [];
  if (s.phase === 'draft') {
    const civ: CivId = s.setup.defenderCiv ?? CIV_IDS[int(s, CIV_IDS.length)]!;
    out.push({ kind: 'pickCiv', civ });
    return out;
  }
  if (s.phase !== 'build' && s.phase !== 'wave') return out;
  if (s.tick % 10 !== 0) return out;
  const m = mem(s);
  const tc = aliveStructure(s, s.tcId);
  if (!tc) return out;

  // Villagers: idle ones go to the resource we are shortest of.
  const vills = s.units.filter((u) => u.side === 'def' && u.cls === 'villager' && u.state !== 'dead');
  const assigned: Record<Resource, number> = { food: 0, wood: 0, gold: 0, stone: 0 };
  for (const v of vills) {
    if (v.job?.kind === 'gather') {
      const site = s.sites.find((x) => x.id === (v.job as { site: number }).site);
      if (site) assigned[site.resource]++;
    }
  }
  const share = SHARE[s.def.age]!;
  // Rebalance: a hoard of one resource and none of another moves a worker across (every 5 s).
  if (s.tick % 100 === 0) {
    const res = Object.keys(share) as Resource[];
    const rich = res.reduce((a, b) => (s.resources[a] > s.resources[b] ? a : b));
    const poor = res.reduce((a, b) => (s.resources[a] < s.resources[b] ? a : b));
    if (s.resources[rich] > 700 && s.resources[poor] < 200) {
      const mover = vills.find((v) => v.job?.kind === 'gather' && s.sites.find((x) => x.id === (v.job as { site: number }).site)?.resource === rich);
      const site = s.sites.filter((x) => x.resource === poor && x.amount > 0 && siteOpen(s, x)).sort((a, b) => Math.hypot(a.x - tc.x, a.y - tc.y) - Math.hypot(b.x - tc.x, b.y - tc.y))[0];
      if (mover && site) {
        out.push({ kind: 'gather', units: [mover.id], site: site.id });
        assigned[rich]--;
        assigned[poor]++;
      }
    }
  }
  for (const v of vills) {
    if (v.job || v.ordered || v.targetKind) continue;
    const want = (Object.keys(share) as Resource[]).sort((a, b) => assigned[a] / vills.length - share[a] - (assigned[b] / vills.length - share[b]));
    for (const r of want) {
      const sites = s.sites.filter((x) => x.resource === r && x.amount > 0 && siteOpen(s, x)).sort((a, b) => Math.hypot(a.x - tc.x, a.y - tc.y) - Math.hypot(b.x - tc.x, b.y - tc.y));
      if (sites.length) {
        out.push({ kind: 'gather', units: [v.id], site: sites[0]!.id });
        assigned[r]++;
        break;
      }
    }
  }
  // Farms once the berries run low.
  const food = s.sites.filter((x) => x.resource === 'food' && x.amount > 0);
  const foodLeft = food.reduce((a, x) => a + x.amount, 0);
  if (foodLeft < 300 + assigned.food * 40 && affordable(s, structureCost(s, 'farm'))) tryPlace(s, 'farm', baseSpots(s, 2), out);

  // More villagers.
  if (villagerCount(s) + tc.queue.length < 24 && tc.queue.length < 2 && !s.ageUp && affordable(s, { food: 50 })) {
    out.push({ kind: 'train', structure: tc.id, line: 'villager' });
  }
  // Age up on schedule.
  const next = AGES[s.def.age + 1];
  if (next && !s.ageUp && s.wave + 1 >= AGE_AT[next.index]! && canAfford(s, next.cost)) out.push({ kind: 'ageUp' });

  // An army by the Town Center: spearmen against raids, swordsmen against rams; bigger with each age.
  const army = s.units.filter((u) => u.side === 'def' && u.cls !== 'villager' && u.state !== 'dead');
  if (s.wave >= 1 && count(s, ['barracks']) === 0 && affordable(s, structureCost(s, 'barracks'))) tryPlace(s, 'barracks', baseSpots(s, 2), out);
  const barracks = s.structures.find((b) => !b.destroyed && b.type === 'barracks' && b.built >= 1);
  if (barracks) {
    // Rally where the lanes have merged, just in front of the Town Center.
    const merge = s.map.lanes[0]!.waypoints[s.map.lanes[0]!.waypoints.length - 2]!;
    if (barracks.rallyX < 0) out.push({ kind: 'rally', structure: barracks.id, x: (merge.x + tc.x + 1.5) / 2, y: (merge.y + tc.y + 1.5) / 2 });
    const spears = army.filter((u) => u.type === 'spearman' || u.type === 'pikeman').length;
    const line = s.def.age >= 1 && spears < army.length / 2 ? 'spear' : 'swordsman';
    const want = s.def.age === 0 ? 3 : Math.min(popCap(s) - 1, 4 + s.def.age * 3);
    if (army.length + barracks.queue.length < want && barracks.queue.length < 2 && affordable(s, { food: 60, wood: 25, gold: 20 })) out.push({ kind: 'train', structure: barracks.id, line });
  }
  // Repairs between waves: the most damaged tower gets two villagers.
  if (s.phase === 'build' && s.tick % 40 === 0) {
    const hurt = s.structures.filter((b) => !b.destroyed && b.built >= 1 && b.type !== 'farm' && b.hp < b.maxHp * 0.7).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurt && !vills.some((v) => v.job?.kind === 'repair')) {
      const near = vills.filter((v) => v.job?.kind === 'gather').sort((a, b) => Math.hypot(a.x - hurt.x, a.y - hurt.y) - Math.hypot(b.x - hurt.x, b.y - hurt.y)).slice(0, 2);
      if (near.length) out.push({ kind: 'repair', units: near.map((v) => v.id), structure: hurt.id });
    }
  }
  // Blacksmith and arrow techs from Feudal.
  if (s.def.age >= 1 && count(s, ['blacksmith']) === 0 && affordable(s, structureCost(s, 'blacksmith'))) tryPlace(s, 'blacksmith', baseSpots(s, 2), out);
  const smith = s.structures.find((b) => !b.destroyed && b.type === 'blacksmith' && b.built >= 1 && !b.research);
  if (smith) {
    const t = TECH_ORDER.find((t) => techAvailable(s, t));
    if (t) out.push({ kind: 'research', structure: smith.id, tech: t });
  }

  // Towers: upgrade, then add.
  const towers = s.structures.filter((b) => !b.destroyed && STRUCTURES[b.type].kind === 'tower');
  for (const b of towers) {
    const to = STRUCTURES[b.type].upgradeTo;
    if (!to || b.upgrading || b.built < 1 || STRUCTURES[to].age > s.def.age) continue;
    if (affordable(s, structureCost(s, to))) {
      out.push({ kind: 'upgrade', structure: b.id });
      break;
    }
  }
  const cavalryComing = s.plan?.report.some((r) => r.classes.cavalry) ?? false;
  const wishes: StructureId[] = [];
  if (s.def.age >= 3 && count(s, ['bombard_tower']) < 4) wishes.push('bombard_tower');
  if (s.def.age >= 2 && count(s, ['mangonel_tower']) < 4) wishes.push('mangonel_tower');
  if (s.def.age >= 2 && count(s, ['scorpion']) < 6) wishes.push('scorpion');
  if (s.def.age >= 1 && cavalryComing && count(s, ['pike_garrison']) < 3) wishes.push('pike_garrison');
  wishes.push('watch_tower');
  for (const type of wishes) {
    if (!affordable(s, structureCost(s, type))) continue;
    const spots = STRUCTURES[type].size[0] === 2 ? m.bigSpots : m.towerSpots;
    if (tryPlace(s, type, spots, out)) break;
  }
  // Ready as soon as the setup is done (keeps headless runs short).
  if (s.phase === 'build' && s.phaseTimer < (s.wave === 0 ? 45 : 20)) out.push({ kind: 'ready' });
  return out;
}
