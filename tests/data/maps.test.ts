import { describe, expect, it } from 'vitest';
import { MAPS } from '../../src/data/maps';
import { buildGrid, walkable } from '../../src/sim/map';

/** Every map: lanes walkable, every resource site and spawn reachable from the Town Center. */
describe.each(Object.values(MAPS))('map $id', (map) => {
  const g = buildGrid(map);
  // Flood fill from the tiles around the Town Center.
  const seen = new Uint8Array(g.w * g.h);
  const q: number[] = [];
  const tc = map.townCenter;
  for (let y = tc.y - 1; y <= tc.y + 3; y++) for (let x = tc.x - 1; x <= tc.x + 3; x++) if (walkable(g, x, y)) { seen[y * g.w + x] = 1; q.push(y * g.w + x); }
  while (q.length) {
    const k = q.shift()!;
    const x = k % g.w;
    const y = (k - x) / g.w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (!walkable(g, nx, ny) || seen[ny * g.w + nx]) continue;
      seen[ny * g.w + nx] = 1;
      q.push(ny * g.w + nx);
    }
  }
  const reach = (x: number, y: number): boolean => seen[y * g.w + x] === 1;
  const touch = (x: number, y: number): boolean => reach(x, y) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reach(x + dx!, y + dy!));

  it('every spawn reaches the Town Center', () => {
    for (const s of map.spawns) expect(reach(Math.floor(s.x), Math.floor(s.y)), s.id).toBe(true);
  });
  it('every lane waypoint is walkable', () => {
    for (const l of map.lanes) for (const w of l.waypoints) expect(walkable(g, Math.floor(w.x), Math.floor(w.y)), `${l.id} ${w.x},${w.y}`).toBe(true);
  });
  it('every resource can be worked', () => {
    for (const r of map.resources) expect(touch(r.x, r.y), `${r.type} ${r.x},${r.y}`).toBe(true);
  });
});
