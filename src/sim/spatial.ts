import type { Side } from '../data/types';
import type { GameState, Unit } from './types';

/**
 * A bucket grid over the living units, rebuilt once per tick: target acquisition and separation
 * only look at nearby buckets instead of every unit.
 */
const CELL = 2;

export interface SpatialIndex {
  cols: number;
  rows: number;
  buckets: Unit[][];
}

export function buildIndex(s: GameState): SpatialIndex {
  const cols = Math.ceil(s.grid.w / CELL);
  const rows = Math.ceil(s.grid.h / CELL);
  const buckets: Unit[][] = Array.from({ length: cols * rows }, () => []);
  for (const u of s.units) {
    if (u.state === 'dead') continue;
    const cx = Math.min(cols - 1, Math.max(0, Math.floor(u.x / CELL)));
    const cy = Math.min(rows - 1, Math.max(0, Math.floor(u.y / CELL)));
    buckets[cy * cols + cx]!.push(u);
  }
  return { cols, rows, buckets };
}

/** Calls `f` for every living unit whose centre is within `r` of (x, y). */
export function forEachNear(idx: SpatialIndex, x: number, y: number, r: number, f: (u: Unit, d: number) => void): void {
  const x0 = Math.max(0, Math.floor((x - r) / CELL));
  const x1 = Math.min(idx.cols - 1, Math.floor((x + r) / CELL));
  const y0 = Math.max(0, Math.floor((y - r) / CELL));
  const y1 = Math.min(idx.rows - 1, Math.floor((y + r) / CELL));
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      for (const u of idx.buckets[cy * idx.cols + cx]!) {
        const d = Math.hypot(u.x - x, u.y - y);
        if (d <= r) f(u, d);
      }
    }
  }
}

/** The nearest living unit of `side` within `r` (edge distance: minus its radius) that passes `filter`. */
export function nearestUnit(
  idx: SpatialIndex,
  x: number,
  y: number,
  r: number,
  side: Side,
  filter?: (u: Unit) => boolean,
): Unit | null {
  let best: Unit | null = null;
  let bestD = Infinity;
  forEachNear(idx, x, y, r + 0.6, (u, d) => {
    if (u.side !== side) return;
    const e = d - u.radius;
    if (e > r || e >= bestD) return;
    if (filter && !filter(u)) return;
    // Ties broken by id so the pick never depends on bucket order.
    if (e === bestD && best && u.id > best.id) return;
    best = u;
    bestD = e;
  });
  return best;
}
