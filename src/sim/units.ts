import { BALANCE } from '../data/balance';
import { UNITS } from '../data/units';
import type { Side, TargetClass, UnitId } from '../data/types';
import { range as rngRange } from '../core/rng';
import { aliveStructure, aliveUnit, damageStructure, damageUnit, distToStructure, structureCentre } from './combat';
import { chase, followPath, goTo, stepToward } from './movement';
import { clearLine } from './nav/astar';
import { fire } from './projectiles';
import { nearestUnit, type SpatialIndex } from './spatial';
import { unitStats } from './stats';
import type { GameState, Structure, Unit } from './types';
import { villagerThink } from './villagers';

/**
 * Unit behaviour (after Heerschar's ai.ts: acquire, approach, windup, attack). Attackers walk their
 * lane and fight what blocks them; defenders follow orders and their stance; villagers work
 * (`villagers.ts`).
 */

export function spawnUnit(s: GameState, type: UnitId, side: Side, x: number, y: number): Unit {
  const def = UNITS[type];
  const st = unitStats(s, side, type);
  const u: Unit = {
    id: s.nextId++,
    type,
    cls: def.class,
    side,
    x,
    y,
    px: x,
    py: y,
    facing: side === 'att' ? Math.PI / 4 : -Math.PI * 0.75,
    radius: def.radius,
    hp: st.hp,
    maxHp: st.hp,
    state: 'idle',
    swing: -1,
    cooldown: 0,
    target: 0,
    targetKind: null,
    lane: 0,
    waypoint: 1,
    offset: 0,
    path: [],
    pathIndex: 0,
    goalX: x,
    goalY: y,
    repathIn: 0,
    stance: 'defensive',
    homeX: x,
    homeY: y,
    ordered: false,
    job: null,
    carrying: 0,
    carryType: null,
    workTimer: 0,
    deadFor: 0,
    hurtAgo: 99,
    stuck: 0,
  };
  s.units.push(u);
  return u;
}

export function spawnAttacker(s: GameState, type: UnitId, laneIndex: number): Unit {
  const lane = s.map.lanes[laneIndex]!;
  const start = lane.waypoints[0]!;
  const u = spawnUnit(s, type, 'att', start.x, start.y);
  u.lane = laneIndex;
  u.waypoint = 1;
  u.offset = rngRange(s, -0.7, 0.7);
  return u;
}

interface TargetInfo {
  x: number;
  y: number;
  /** Edge-to-edge distance. */
  dist: number;
  cls: TargetClass;
}

export function targetInfo(s: GameState, u: Unit): TargetInfo | null {
  if (u.targetKind === 'unit') {
    const t = aliveUnit(s, u.target);
    if (!t) return null;
    return { x: t.x, y: t.y, dist: Math.hypot(t.x - u.x, t.y - u.y) - t.radius - u.radius, cls: t.cls };
  }
  if (u.targetKind === 'structure') {
    const b = aliveStructure(s, u.target);
    if (!b) return null;
    const c = structureCentre(b);
    return { x: c.x, y: c.y, dist: distToStructure(b, u.x, u.y) - u.radius, cls: 'building' };
  }
  return null;
}

function setTarget(u: Unit, id: number, kind: 'unit' | 'structure' | null): void {
  if (u.target === id && u.targetKind === kind) return;
  u.target = id;
  u.targetKind = kind;
  u.path = [];
  u.pathIndex = 0;
}

export function clearTarget(u: Unit): void {
  setTarget(u, 0, null);
}

/** Contact distance for melee hits. */
const MELEE_REACH = 0.18;

/**
 * Attack the current target: approach (if allowed), wind up, then strike or shoot.
 * Returns 'attack' while in range, 'approach' while closing in, 'none' when there is no valid target.
 */
export function fight(s: GameState, u: Unit, dt: number, mayChase: boolean): 'attack' | 'approach' | 'none' {
  const info = targetInfo(s, u);
  if (!info) {
    clearTarget(u);
    if (u.swing >= 0) u.swing = -1;
    return 'none';
  }
  const st = unitStats(s, u.side, u.type);
  const reach = st.range > 0 ? st.range : MELEE_REACH;
  if (u.swing >= 0) {
    u.swing += dt;
    u.facing = Math.atan2(info.y - u.y, info.x - u.x);
    if (u.swing >= st.windup) {
      u.swing = -1;
      u.cooldown = Math.max(0.1, st.reload - st.windup);
      strike(s, u, info, reach);
    }
    u.state = 'attack';
    return 'attack';
  }
  if (info.dist <= reach && (st.minRange <= 0 || info.dist >= st.minRange)) {
    u.state = 'attack';
    u.path = [];
    u.facing = Math.atan2(info.y - u.y, info.x - u.x);
    if (u.cooldown <= 0) {
      u.swing = 0;
      s.events.push({ kind: 'swing', unit: u.id });
    }
    return 'attack';
  }
  if (!mayChase) return 'none';
  u.state = 'move';
  // Aim at the target's near side, not its centre (buildings are big).
  chase(s, u, info.x, info.y, info.dist, reach * 0.9, dt);
  return 'approach';
}

function strike(s: GameState, u: Unit, info: TargetInfo, reach: number): void {
  const def = UNITS[u.type];
  const st = unitStats(s, u.side, u.type);
  if (def.attack.projectile) {
    fire(s, {
      kind: def.attack.projectile,
      side: u.side,
      source: u.id,
      x: u.x,
      y: u.y,
      z: 0.7,
      damage: st.attack,
      damageType: st.damageType,
      bonus: def.attack.bonus,
      speed: def.attack.projectileSpeed ?? 9,
      splash: def.attack.splash ?? 0,
      line: false,
      ballistic: false,
      range: st.range,
      target: u.target,
      targetKind: u.targetKind!,
      tx: info.x,
      ty: info.y,
    });
    return;
  }
  // Melee: the blow lands if the target is still close.
  const now = targetInfo(s, u);
  if (!now || now.dist > reach + 0.5) return;
  if (u.targetKind === 'unit') {
    const t = aliveUnit(s, u.target);
    if (t) damageUnit(s, t, st.attack, st.damageType, def.attack.bonus);
  } else {
    const b = aliveStructure(s, u.target);
    if (b) damageStructure(s, b, st.attack, st.damageType, def.attack.bonus);
  }
}

function nearestStructure(s: GameState, x: number, y: number, r: number, filter?: (b: Structure) => boolean): Structure | null {
  let best: Structure | null = null;
  let bestD = Infinity;
  for (const b of s.structures) {
    if (b.destroyed || (filter && !filter(b))) continue;
    const d = distToStructure(b, x, y);
    if (d <= r && d < bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

/** Re-think at most twice a second per unit, staggered by id. */
function thinkTick(s: GameState, u: Unit): boolean {
  return (s.tick + u.id) % 10 === 0;
}

function laneDone(s: GameState, u: Unit): boolean {
  return u.waypoint >= s.map.lanes[u.lane]!.waypoints.length;
}

function attackerAcquire(s: GameState, idx: SpatialIndex, u: Unit): void {
  const def = UNITS[u.type];
  const st = unitStats(s, u.side, u.type);
  const tc = aliveStructure(s, s.tcId);
  if (def.targets === 'buildings') {
    const b = nearestStructure(s, u.x, u.y, def.sight, (b) => b.type !== 'farm');
    if (b) return setTarget(u, b.id, 'structure');
    if (laneDone(s, u) && tc) return setTarget(u, tc.id, 'structure');
    return clearTarget(u);
  }
  // Keep fighting a unit that is still close.
  if (u.targetKind === 'unit') {
    const info = targetInfo(s, u);
    if (info && info.dist <= Math.max(BALANCE.attackerAggro, st.range) + 1) return;
  }
  const aggro = Math.max(BALANCE.attackerAggro, st.range + 0.3);
  const raid = def.raidRange ?? 0;
  const foe = nearestUnit(idx, u.x, u.y, Math.max(aggro, raid), 'def', (v) => {
    const d = Math.hypot(v.x - u.x, v.y - u.y) - v.radius;
    return v.cls === 'villager' ? d <= Math.max(raid, 1.2) : d <= aggro;
  });
  if (foe) return setTarget(u, foe.id, 'unit');
  if (def.harassTowers) {
    const b = nearestStructure(s, u.x, u.y, st.range + 0.2, (b) => b.type !== 'farm');
    if (b) return setTarget(u, b.id, 'structure');
  }
  // Walls and buildings right in the way get hit.
  const block = nearestStructure(s, u.x, u.y, 0.35, (b) => b.type !== 'farm');
  if (block) return setTarget(u, block.id, 'structure');
  if (laneDone(s, u) && tc) return setTarget(u, tc.id, 'structure');
  if (u.targetKind === 'structure' && u.target !== s.tcId) return; // keep hitting the tower in range
  clearTarget(u);
}

function walkLane(s: GameState, u: Unit, dt: number): void {
  const lane = s.map.lanes[u.lane]!;
  const wps = lane.waypoints;
  if (u.waypoint >= wps.length) return;
  const wp = wps[u.waypoint]!;
  const prev = wps[u.waypoint - 1] ?? wp;
  const dx = wp.x - prev.x;
  const dy = wp.y - prev.y;
  const len = Math.hypot(dx, dy) || 1;
  // Sideways offset, tapering to the centre line at the last waypoint (the Town Center).
  const last = u.waypoint === wps.length - 1;
  const off = last ? 0 : u.offset;
  const tx = wp.x + (-dy / len) * off;
  const ty = wp.y + (dx / len) * off;
  u.state = 'move';
  if (u.path.length && u.pathIndex < u.path.length) {
    // Rejoining the lane after a fight.
    if (followPath(s, u, dt)) u.path = [];
    return;
  }
  if (stepToward(s, u, tx, ty, dt, 0.5)) {
    u.waypoint++;
    return;
  }
  if (u.repathIn <= 0 && (u.stuck > 0.6 || (thinkTick(s, u) && !clearLine(s.grid, u.x, u.y, tx, ty)))) {
    u.stuck = 0;
    goTo(s, u, tx, ty);
  }
}

function attackerThink(s: GameState, idx: SpatialIndex, u: Unit, dt: number): void {
  if (u.swing < 0 && (u.targetKind === null || thinkTick(s, u))) attackerAcquire(s, idx, u);
  if (u.targetKind) {
    const r = fight(s, u, dt, true);
    if (r !== 'none') {
      // Lane progress: skip waypoints we have walked past while fighting.
      advanceWaypoint(s, u);
      return;
    }
  }
  walkLane(s, u, dt);
}

/** After a detour, continue from the nearest waypoint ahead. */
function advanceWaypoint(s: GameState, u: Unit): void {
  const wps = s.map.lanes[u.lane]!.waypoints;
  if (u.waypoint < wps.length) {
    const wp = wps[u.waypoint]!;
    if (Math.hypot(wp.x - u.x, wp.y - u.y) < 1.2) u.waypoint++;
  }
}

function defenderThink(s: GameState, idx: SpatialIndex, u: Unit, dt: number): void {
  const st = unitStats(s, u.side, u.type);
  // Move order: walk, ignore enemies.
  if (u.ordered && u.targetKind === null) {
    u.state = 'move';
    if (followPath(s, u, dt, 0.1)) {
      u.ordered = false;
      u.homeX = u.x;
      u.homeY = u.y;
      u.state = 'idle';
    }
    return;
  }
  // Attack order: chase until it is dead.
  if (u.ordered) {
    if (fight(s, u, dt, true) === 'none') {
      u.ordered = false;
      u.homeX = u.x;
      u.homeY = u.y;
    }
    return;
  }
  if (u.swing < 0 && (u.targetKind === null || thinkTick(s, u))) {
    const r =
      u.stance === 'aggressive' ? BALANCE.aggressiveSight : u.stance === 'defensive' ? UNITS[u.type].sight : Math.max(st.range, MELEE_REACH + 0.4);
    const foe = nearestUnit(idx, u.x, u.y, r, 'att');
    if (foe) {
      if (foe.id !== u.target) setTarget(u, foe.id, 'unit');
    } else if (u.targetKind) {
      // Keep the current target only while it is still in sight.
      const info = targetInfo(s, u);
      if (!info || info.dist > r + 1) clearTarget(u);
    }
  }
  if (u.targetKind) {
    // Defensive stance: give up a chase that pulls too far from home.
    if (u.stance === 'defensive' && Math.hypot(u.x - u.homeX, u.y - u.homeY) > BALANCE.leash) {
      clearTarget(u);
    } else if (fight(s, u, dt, u.stance !== 'ground') !== 'none') {
      return;
    }
  }
  // Return to the post.
  const away = Math.hypot(u.x - u.homeX, u.y - u.homeY);
  if (away > 0.4 && u.stance !== 'ground') {
    u.state = 'move';
    if (u.repathIn <= 0 && (u.path.length === 0 || u.pathIndex >= u.path.length || Math.hypot(u.goalX - u.homeX, u.goalY - u.homeY) > 0.1)) goTo(s, u, u.homeX, u.homeY);
    if (followPath(s, u, dt, 0.1)) u.path = [];
    return;
  }
  u.state = 'idle';
}

export function updateUnits(s: GameState, idx: SpatialIndex, dt: number): void {
  for (const u of s.units) {
    u.px = u.x;
    u.py = u.y;
    if (u.state === 'dead') {
      u.deadFor += dt;
      continue;
    }
    u.hurtAgo += dt;
    if (u.cooldown > 0) u.cooldown -= dt;
    if (u.repathIn > 0) u.repathIn -= dt;
    if (u.side === 'att') attackerThink(s, idx, u, dt);
    else if (u.cls === 'villager') villagerThink(s, idx, u, dt);
    else defenderThink(s, idx, u, dt);
  }
  // Corpses fade out.
  if (s.tick % 20 === 0) s.units = s.units.filter((u) => u.state !== 'dead' || u.deadFor < BALANCE.corpseTime);
}

export { setTarget };
