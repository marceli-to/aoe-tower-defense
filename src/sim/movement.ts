import { walkable, walkableAt } from './map';
import { clearLine, findPath } from './nav/astar';
import { forEachNear, type SpatialIndex } from './spatial';
import { unitStats } from './stats';
import type { GameState, Unit } from './types';

/**
 * Movement (after Heerschar's movement.ts: seek + separation), on the tile grid: units walk
 * straight when the line is clear and follow an A* path otherwise. Blocked tiles stop the step
 * on that axis so units slide along walls instead of sticking.
 */

export function speedOf(s: GameState, u: Unit): number {
  return unitStats(s, u.side, u.type).speed;
}

/** Steps toward (tx, ty) at the unit's speed. Returns true when arrived (within `stopAt`). */
export function stepToward(s: GameState, u: Unit, tx: number, ty: number, dt: number, stopAt = 0.1): boolean {
  const dx = tx - u.x;
  const dy = ty - u.y;
  const d = Math.hypot(dx, dy);
  if (d <= stopAt) return true;
  const step = Math.min(d - stopAt * 0.5, speedOf(s, u) * dt);
  const nx = u.x + (dx / d) * step;
  const ny = u.y + (dy / d) * step;
  u.facing = Math.atan2(dy, dx);
  const g = s.grid;
  if (walkableAt(g, nx, ny)) {
    u.x = nx;
    u.y = ny;
  } else if (walkableAt(g, nx, u.y)) {
    u.x = nx;
  } else if (walkableAt(g, u.x, ny)) {
    u.y = ny;
  } else if (!walkableAt(g, u.x, u.y)) {
    // Standing inside something (a building went up on top): walk out regardless.
    u.x = nx;
    u.y = ny;
  } else {
    u.stuck += dt;
  }
  return false;
}

/** Sets a destination: a straight line if clear, else an A* path. */
export function goTo(s: GameState, u: Unit, gx: number, gy: number): boolean {
  u.goalX = gx;
  u.goalY = gy;
  u.repathIn = 0.3;
  u.stuck = 0;
  if (clearLine(s.grid, u.x, u.y, gx, gy)) {
    u.path = [{ x: gx, y: gy }];
    u.pathIndex = 0;
    return true;
  }
  const p = findPath(s.grid, u.x, u.y, gx, gy);
  if (!p) {
    // No way there: wait a moment before trying again (A* on a failed search is the costly case).
    u.path = [];
    u.repathIn = 2;
    return false;
  }
  u.path = p;
  u.pathIndex = 0;
  return true;
}

/** Follows the current path. Returns true when at its end (or there is none). */
export function followPath(s: GameState, u: Unit, dt: number, stopAt = 0.15): boolean {
  if (u.pathIndex >= u.path.length) return true;
  const p = u.path[u.pathIndex]!;
  const last = u.pathIndex === u.path.length - 1;
  const arrived = stepToward(s, u, p.x, p.y, dt, last ? stopAt : 0.3);
  if (arrived) {
    u.pathIndex++;
    return u.pathIndex >= u.path.length;
  }
  if (u.stuck > 0.8 && u.repathIn <= 0) {
    u.stuck = 0;
    goTo(s, u, u.goalX, u.goalY);
  }
  return false;
}

/** Moves toward a moving goal, repathing now and then. Returns true when within `range`. */
export function chase(s: GameState, u: Unit, gx: number, gy: number, dist: number, range: number, dt: number): boolean {
  if (dist <= range) return true;
  const moved = Math.hypot(gx - u.goalX, gy - u.goalY) > 1;
  if (u.repathIn <= 0 && (u.path.length === 0 || u.pathIndex >= u.path.length || moved)) goTo(s, u, gx, gy);
  followPath(s, u, dt, 0.05);
  return false;
}

/**
 * Pushes overlapping units apart (Heerschar's separation). Units that are attacking hold their
 * ground a little more, so a melee scrum spreads around the target instead of jittering.
 */
export function separate(s: GameState, idx: SpatialIndex, dt: number): void {
  const g = s.grid;
  for (const u of s.units) {
    if (u.state === 'dead') continue;
    let px = 0;
    let py = 0;
    forEachNear(idx, u.x, u.y, u.radius + 0.45, (o, d) => {
      if (o === u) return;
      const min = u.radius + o.radius;
      if (d >= min) return;
      const push = (min - d) / min;
      if (d < 1e-4) {
        // Exactly on top of each other: split by id so it is deterministic.
        px += u.id < o.id ? push : -push;
        return;
      }
      px += ((u.x - o.x) / d) * push;
      py += ((u.y - o.y) / d) * push;
    });
    if (px === 0 && py === 0) continue;
    const k = (u.state === 'attack' || u.state === 'gather' ? 0.8 : 1.6) * dt;
    const nx = u.x + px * k;
    const ny = u.y + py * k;
    if (walkable(g, Math.floor(nx), Math.floor(ny))) {
      u.x = nx;
      u.y = ny;
    }
  }
}

/** Formation slots for a group move: a filled square around the goal, nearest slot first. */
export function formationSlots(n: number, gx: number, gy: number, spacing = 0.75): { x: number; y: number }[] {
  const side = Math.ceil(Math.sqrt(n));
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / side);
    const c = i % side;
    out.push({ x: gx + (c - (side - 1) / 2) * spacing, y: gy + (r - (side - 1) / 2) * spacing });
  }
  return out;
}
