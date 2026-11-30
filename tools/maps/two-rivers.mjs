// Generates src/data/maps/two-rivers.json, the v1 map (plan §9). Run: node tools/maps/two-rivers.mjs
// The JSON is the source of truth the game loads; this script only drafted it (hand edits are fine,
// but re-running overwrites them). Deterministic: same output every run.
//
// Layout in the isometric view: tile (0,0) is the top corner of the diamond, (39,39) the bottom one.
// The Town Center sits near the bottom corner; two lanes enter from the middle of the top-left edge
// (x = 0) and the top-right edge (y = 0), cross a river at two fords and merge before the base.
import fs from 'node:fs';

const W = 40, H = 40;
const TC = { x: 31, y: 31 };
const BASE = { x: 24, y: 24, w: 16, h: 16 };

// Small deterministic hash noise.
const hash = (x, y, s = 0) => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (x, y, s, scale) => {
  const fx = x / scale, fy = y / scale;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = fx - ix, ty = fy - iy;
  const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

const lanes = [
  {
    id: 'west',
    name: 'West road',
    spawn: 'west',
    waypoints: [
      { x: 0.5, y: 17.5 },
      { x: 6.5, y: 18.5 },
      { x: 12.5, y: 21.5 },
      { x: 16.5, y: 23.5 },
      { x: 21.5, y: 25.5 },
      { x: 26.5, y: 27.5 },
      { x: 30.0, y: 30.0 },
    ],
  },
  {
    id: 'north',
    name: 'North road',
    spawn: 'north',
    waypoints: [
      { x: 17.5, y: 0.5 },
      { x: 18.5, y: 6.5 },
      { x: 21.5, y: 12.5 },
      { x: 23.5, y: 16.5 },
      { x: 25.5, y: 21.5 },
      { x: 27.5, y: 26.5 },
      { x: 30.0, y: 30.0 },
    ],
  },
];
const spawns = [
  { id: 'west', x: 0.5, y: 17.5 },
  { id: 'north', x: 17.5, y: 0.5 },
];

const terrain = Array.from({ length: H }, () => Array(W).fill('g'));
const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) terrain[y][x] = c; };
const get = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? terrain[y][x] : null);

// Base grass variation: dark grass patches and dirt specks.
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const n = smooth(x, y, 1, 5);
  if (n > 0.72) set(x, y, 'G');
  else if (n < 0.16) set(x, y, 'd');
}

// River: a band along x + y = 40 with a gentle meander, sand banks beside it.
const riverCentre = (x, y) => (x + y) - 40 - Math.sin((x - y) * 0.22) * 1.6;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const d = Math.abs(riverCentre(x, y));
  if (d < 1.6) set(x, y, 'w');
  else if (d < 2.6) set(x, y, 's');
}

// Distance from a point to a polyline.
const segDist = (px, py, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
};
const laneDist = (px, py) => Math.min(...lanes.map((l) => Math.min(...l.waypoints.slice(1).map((b, i) => segDist(px, py, l.waypoints[i], b)))));

// Roads: about two tiles wide; where they cross water they become fords.
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const d = laneDist(x + 0.5, y + 0.5);
  if (d < 1.15) set(x, y, get(x, y) === 'w' ? 'o' : 'r');
  else if (d < 1.7 && get(x, y) === 'w') set(x, y, 'o');
  else if (d < 1.8 && get(x, y) === 'g') set(x, y, 'd');
}
// Trampled ground around the Town Center.
for (let y = TC.y - 2; y < TC.y + 5; y++) for (let x = TC.x - 2; x < TC.x + 5; x++) {
  if (get(x, y) === 'g' || get(x, y) === 'G') set(x, y, hash(x, y, 9) < 0.55 ? 'd' : 'g');
}

// Resources around the Town Center.
const resources = [
  { type: 'berries', x: 27, y: 35, amount: 250 },
  { type: 'berries', x: 28, y: 36, amount: 250 },
  { type: 'berries', x: 26, y: 34, amount: 250 },
  { type: 'gold', x: 36, y: 27, amount: 2500 },
  { type: 'gold', x: 37, y: 28, amount: 2500 },
  { type: 'stone', x: 34, y: 37, amount: 2000 },
  { type: 'stone', x: 35, y: 37, amount: 2000 },
  { type: 'wood', x: 37, y: 33, amount: 3000 },
  { type: 'wood', x: 37, y: 35, amount: 3000 },
  { type: 'wood', x: 30, y: 37, amount: 3000 },
  { type: 'wood', x: 25, y: 37, amount: 3000 },
];

// Forest: the map edges (except where the lanes enter) and clumps; the woodline behind the base.
const forest = Array.from({ length: H }, () => Array(W).fill(false));
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
  const n = smooth(x, y, 3, 3.2);
  let f = edge < 2 + Math.floor(n * 2.2);
  // Clumps in the open field.
  if (smooth(x, y, 5, 4) > 0.8 && edge > 3) f = true;
  // Woodline behind the base (bottom-right and bottom-left sides of the TC).
  if ((x >= 38 || y >= 38) && x > 22 && y > 22) f = true;
  if (laneDist(x + 0.5, y + 0.5) < 3.0) f = false;
  const t = get(x, y);
  if (t === 'w' || t === 'o' || t === 'r') f = false;
  // Keep the base open, except its far edges.
  if (x >= TC.x - 6 && x <= TC.x + 6 && y >= TC.y - 6 && y <= TC.y + 5) f = false;
  forest[y][x] = f;
}
// Resources stand free.
for (const r of resources) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
  if (r.type !== 'wood' && forest[r.y + dy]?.[r.x + dx] !== undefined) forest[r.y + dy][r.x + dx] = false;
}
// Wood sites sit on the forest edge: the tile itself is free, trees around it.
for (const r of resources.filter((r) => r.type === 'wood')) {
  forest[r.y][r.x] = false;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1], [1, -1]]) if (forest[r.y + dy]?.[r.x + dx] !== undefined) forest[r.y + dy][r.x + dx] = true;
}
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (forest[y][x]) set(x, y, 'G');

const decor = [];
const kinds = ['oak', 'pine', 'oak', 'birch', 'pine'];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (forest[y][x]) {
    const k = kinds[Math.floor(hash(x, y, 11) * kinds.length)];
    decor.push({ type: k, x: +(x + 0.3 + hash(x, y, 12) * 0.4).toFixed(2), y: +(y + 0.3 + hash(x, y, 13) * 0.4).toFixed(2), blocking: true, scale: +(0.85 + hash(x, y, 14) * 0.35).toFixed(2), rot: +(hash(x, y, 15) * 6.28).toFixed(2) });
  }
}
// Scattered non-blocking bushes and a few rocks in the open.
for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
  const t = get(x, y);
  if (forest[y][x] || t === 'w' || t === 'o' || t === 'r' || t === 's') continue;
  if (x >= TC.x - 3 && x <= TC.x + 5 && y >= TC.y - 3 && y <= TC.y + 5) continue;
  if (resources.some((r) => Math.abs(r.x - x) <= 1 && Math.abs(r.y - y) <= 1)) continue;
  const h = hash(x, y, 21);
  if (h < 0.035) decor.push({ type: 'bush', x: +(x + 0.5).toFixed(2), y: +(y + 0.5).toFixed(2), blocking: false, scale: 1, rot: +(hash(x, y, 22) * 6.28).toFixed(2) });
  else if (h > 0.985) decor.push({ type: 'rock', x: +(x + 0.5).toFixed(2), y: +(y + 0.5).toFixed(2), blocking: false, scale: +(0.7 + hash(x, y, 23) * 0.5).toFixed(2), rot: +(hash(x, y, 24) * 6.28).toFixed(2) });
}

// Buildable mask: anything in the base, towers and walls near the lanes, nothing elsewhere.
const blockedByDecor = new Set(decor.filter((d) => d.blocking).map((d) => `${Math.floor(d.x)},${Math.floor(d.y)}`));
const buildable = [];
for (let y = 0; y < H; y++) {
  let row = '';
  for (let x = 0; x < W; x++) {
    const t = get(x, y);
    let c = '.';
    const open = !(t === 'w' || t === 'o' || t === 'r' || t === 's') && !blockedByDecor.has(`${x},${y}`) && !resources.some((r) => r.x === x && r.y === y);
    const inBase = x >= BASE.x && y >= BASE.y && x < BASE.x + BASE.w && y < BASE.y + BASE.h;
    if (open && inBase) c = 'b';
    else if (open && laneDist(x + 0.5, y + 0.5) < 4.6) c = 't';
    row += c;
  }
  buildable.push(row);
}

const map = {
  id: 'two-rivers',
  name: 'Two Rivers',
  description: 'Two roads cross a river at its fords and meet before your village.',
  size: [W, H],
  biome: 'temperate',
  terrain: terrain.map((r) => r.join('')),
  buildable,
  decor,
  baseArea: BASE,
  townCenter: TC,
  spawns,
  lanes,
  resources,
  startResources: { food: 200, wood: 350, gold: 100, stone: 300 },
};
fs.writeFileSync(new URL('../../src/data/maps/two-rivers.json', import.meta.url), JSON.stringify(map, null, 1) + '\n');
console.log(map.terrain.join('\n'));
console.log();
console.log(map.buildable.join('\n'));
console.log('decor', decor.length);
