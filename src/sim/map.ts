import type { MapDef, TerrainType } from '../data/schema';
import type { PlaceMask } from '../data/types';

/**
 * The tile grid built from a map file: what blocks movement, where things may be built, and which
 * structure stands on each tile. Flat map, 1 tile = 2 m; positions are in tiles (float).
 */
export interface Grid {
  w: number;
  h: number;
  terrain: TerrainType[];
  /** Water, trees, rocks and mines: never walkable. */
  staticBlock: Uint8Array;
  /** Structure id on the tile, or 0. */
  occupant: Int32Array;
  /** 0 none, 1 towers and walls, 2 anything. */
  buildable: Uint8Array;
}

export function buildGrid(map: MapDef): Grid {
  const [w, h] = map.size;
  const terrain: TerrainType[] = [];
  const staticBlock = new Uint8Array(w * h);
  const buildable = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = map.terrain[y]![x] as TerrainType;
      terrain.push(t);
      if (t === 'w') staticBlock[y * w + x] = 1;
      const b = map.buildable[y]![x];
      buildable[y * w + x] = b === 'b' ? 2 : b === 't' ? 1 : 0;
    }
  }
  for (const d of map.decor) {
    if (!d.blocking) continue;
    const i = Math.floor(d.y) * w + Math.floor(d.x);
    staticBlock[i] = 1;
    buildable[i] = 0;
  }
  for (const r of map.resources) {
    const i = r.y * w + r.x;
    // Mines and bushes block their tile; wood sites are a clearing in the trees.
    if (r.type !== 'wood') staticBlock[i] = 1;
    buildable[i] = 0;
  }
  return { w, h, terrain, staticBlock, occupant: new Int32Array(w * h), buildable };
}

export function inBounds(g: Grid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < g.w && y < g.h;
}

/** Can a unit stand on tile (x, y)? */
export function walkable(g: Grid, x: number, y: number): boolean {
  if (!inBounds(g, x, y)) return false;
  const i = y * g.w + x;
  return g.staticBlock[i] === 0 && g.occupant[i]! <= 0;
}

export function walkableAt(g: Grid, fx: number, fy: number): boolean {
  return walkable(g, Math.floor(fx), Math.floor(fy));
}

/** Is the footprint free and allowed for this mask? */
export function canPlace(g: Grid, x: number, y: number, w: number, h: number, mask: PlaceMask): boolean {
  const need = mask === 'building' ? 2 : 1;
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const tx = x + dx;
      const ty = y + dy;
      if (!inBounds(g, tx, ty)) return false;
      const i = ty * g.w + tx;
      if (g.buildable[i]! < need || g.occupant[i] !== 0 || g.staticBlock[i] !== 0) return false;
    }
  }
  return true;
}

export function occupy(g: Grid, x: number, y: number, w: number, h: number, id: number): void {
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) g.occupant[(y + dy) * g.w + x + dx] = id;
}

/** Nearest walkable tile centre to (fx, fy), searching outwards. */
export function nearestWalkable(g: Grid, fx: number, fy: number, maxR = 6): { x: number; y: number } | null {
  const cx = Math.floor(fx);
  const cy = Math.floor(fy);
  if (walkable(g, cx, cy)) return { x: cx + 0.5, y: cy + 0.5 };
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (let r = 1; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!walkable(g, cx + dx, cy + dy)) continue;
        const d = Math.hypot(cx + dx + 0.5 - fx, cy + dy + 0.5 - fy);
        if (d < bestD) {
          bestD = d;
          best = { x: cx + dx + 0.5, y: cy + dy + 0.5 };
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/**
 * Would a blocking footprint at (x, y, w, h) cut anything off? Flood-fills the walkable tiles from
 * the Town Center's surroundings with the footprint blocked and checks that every tile in `mustReach`
 * (or one of its neighbours, for blocking sites) is still reachable.
 */
export function wouldSeal(
  g: Grid,
  x: number,
  y: number,
  w: number,
  h: number,
  from: { x: number; y: number; w: number; h: number },
  mustReach: readonly { x: number; y: number; touch: boolean }[],
): boolean {
  const inside = (tx: number, ty: number): boolean => tx >= x && tx < x + w && ty >= y && ty < y + h;
  const free = (tx: number, ty: number): boolean => walkable(g, tx, ty) && !inside(tx, ty);
  const seen = new Uint8Array(g.w * g.h);
  const q: number[] = [];
  for (let ty = from.y - 1; ty <= from.y + from.h; ty++) {
    for (let tx = from.x - 1; tx <= from.x + from.w; tx++) {
      if (!free(tx, ty)) continue;
      seen[ty * g.w + tx] = 1;
      q.push(ty * g.w + tx);
    }
  }
  for (let i = 0; i < q.length; i++) {
    const k = q[i]!;
    const cx = k % g.w;
    const cy = (k - cx) / g.w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!free(nx, ny) || seen[ny * g.w + nx]) continue;
      seen[ny * g.w + nx] = 1;
      q.push(ny * g.w + nx);
    }
  }
  const reached = (tx: number, ty: number): boolean => inBounds(g, tx, ty) && seen[ty * g.w + tx] === 1;
  for (const t of mustReach) {
    if (reached(t.x, t.y)) continue;
    if (t.touch && (reached(t.x + 1, t.y) || reached(t.x - 1, t.y) || reached(t.x, t.y + 1) || reached(t.x, t.y - 1))) continue;
    return true;
  }
  return false;
}
