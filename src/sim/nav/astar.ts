import { walkable, type Grid } from '../map';

/**
 * A* over the tile grid with 8-way moves (after Tin Wolf's nav, simplified to a flat map: no step
 * heights, no ceilings). Diagonals only when both orthogonal neighbours are free, so units never
 * cut corners of buildings or trees. A binary heap keeps it cheap enough for many units.
 */
export function findPath(
  g: Grid,
  sx: number,
  sy: number,
  gx: number,
  gy: number,
  maxNodes = 2500,
): { x: number; y: number }[] | null {
  const w = g.w;
  const sxi = Math.floor(sx);
  const syi = Math.floor(sy);
  let gxi = Math.floor(gx);
  let gyi = Math.floor(gy);
  if (!walkable(g, gxi, gyi)) {
    // Goal inside a building or a tree: aim for the closest free neighbour on our side.
    let best = -1;
    let bestD = Infinity;
    for (let r = 1; r <= 4 && best < 0; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !walkable(g, gxi + dx, gyi + dy)) continue;
          const d = Math.hypot(gxi + dx - sxi, gyi + dy - syi);
          if (d < bestD) {
            bestD = d;
            best = (gyi + dy) * w + gxi + dx;
          }
        }
      }
    }
    if (best < 0) return null;
    gxi = best % w;
    gyi = Math.floor(best / w);
  }
  const start = syi * w + sxi;
  const goal = gyi * w + gxi;
  if (start === goal) return [{ x: gx, y: gy }];
  const n = w * g.h;
  const gScore = new Float32Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const heap = new Heap();
  gScore[start] = 0;
  heap.push(start, octile(sxi, syi, gxi, gyi));
  let expanded = 0;
  while (heap.size > 0) {
    const cur = heap.pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (++expanded > maxNodes) return null;
    const cx = cur % w;
    const cy = (cur - cx) / w;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        // The start tile may be blocked (a unit pushed into a corner); leaving it is allowed.
        if (!walkable(g, nx, ny)) continue;
        if (dx && dy && (!walkable(g, cx + dx, cy) || !walkable(g, cx, cy + dy))) continue;
        const nk = ny * w + nx;
        if (closed[nk]) continue;
        const ng = gScore[cur]! + (dx && dy ? Math.SQRT2 : 1);
        if (ng >= gScore[nk]!) continue;
        gScore[nk] = ng;
        came[nk] = cur;
        heap.push(nk, ng + octile(nx, ny, gxi, gyi));
      }
    }
  }
  if (came[goal] === -1) return null;
  const tiles: number[] = [];
  for (let k = goal; k !== start && k !== -1; k = came[k]!) tiles.push(k);
  tiles.reverse();
  const path = smoothPath(
    g,
    sx,
    sy,
    tiles.map((k) => ({ x: (k % w) + 0.5, y: Math.floor(k / w) + 0.5 })),
  );
  // End exactly on the asked point when it was walkable.
  if (path.length && Math.floor(gx) === gxi && Math.floor(gy) === gyi) path[path.length - 1] = { x: gx, y: gy };
  return path;
}

function octile(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}

/** Drops waypoints that a straight walk can skip (string pulling by line of sight on the grid). */
function smoothPath(g: Grid, sx: number, sy: number, pts: { x: number; y: number }[]): { x: number; y: number }[] {
  if (pts.length <= 2) return pts;
  const out: { x: number; y: number }[] = [];
  let ax = sx;
  let ay = sy;
  let i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !clearLine(g, ax, ay, pts[j]!.x, pts[j]!.y)) j--;
    out.push(pts[j]!);
    ax = pts[j]!.x;
    ay = pts[j]!.y;
    i = j + 1;
  }
  return out;
}

/** Walkable all the way, sampled with a margin for the unit's body. */
export function clearLine(g: Grid, ax: number, ay: number, bx: number, by: number): boolean {
  const d = Math.hypot(bx - ax, by - ay);
  const steps = Math.ceil(d / 0.25);
  const m = 0.2;
  for (let s = 0; s <= steps; s++) {
    const t = steps ? s / steps : 0;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    if (!walkable(g, Math.floor(x - m), Math.floor(y - m))) return false;
    if (!walkable(g, Math.floor(x + m), Math.floor(y - m))) return false;
    if (!walkable(g, Math.floor(x - m), Math.floor(y + m))) return false;
    if (!walkable(g, Math.floor(x + m), Math.floor(y + m))) return false;
  }
  return true;
}

class Heap {
  private keys: number[] = [];
  private pri: number[] = [];
  get size(): number {
    return this.keys.length;
  }
  push(k: number, p: number): void {
    const keys = this.keys;
    const pri = this.pri;
    let i = keys.length;
    keys.push(k);
    pri.push(p);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (pri[parent]! <= p) break;
      keys[i] = keys[parent]!;
      pri[i] = pri[parent]!;
      i = parent;
    }
    keys[i] = k;
    pri[i] = p;
  }
  pop(): number {
    const keys = this.keys;
    const pri = this.pri;
    const top = keys[0]!;
    const lk = keys.pop()!;
    const lp = pri.pop()!;
    if (keys.length) {
      let i = 0;
      const n = keys.length;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && pri[r]! < pri[l]! ? r : l;
        if (pri[c]! >= lp) break;
        keys[i] = keys[c]!;
        pri[i] = pri[c]!;
        i = c;
      }
      keys[i] = lk;
      pri[i] = lp;
    }
    return top;
  }
}
