import * as THREE from 'three';
import type { MapDef, TerrainType } from '../data/schema';
import { TILE } from './camera';
import { assetUrl, hasAsset } from './manifest';

/**
 * The ground (plan §3): one mesh, a splat-map shader blending painted seamless textures with soft,
 * slightly ragged edges between terrain types (the key ground look of the classic games). Textures
 * come from `textures/terrain/<biome>/<name>.png` when present, else painted in code as placeholders.
 * Water scrolls gently; a foam band follows the shore.
 */
const LAYERS = ['grass', 'grass-dark', 'dirt', 'road', 'sand', 'water', 'farm'] as const;
type Layer = (typeof LAYERS)[number];

/** Weight of each layer for a terrain char (fords are shallow water over sand). */
const MIX: Record<TerrainType, Partial<Record<Layer, number>>> = {
  g: { grass: 1 },
  G: { 'grass-dark': 1 },
  d: { dirt: 1 },
  r: { road: 1 },
  s: { sand: 1 },
  w: { water: 1 },
  o: { water: 0.55, sand: 0.45 },
  f: { farm: 1 },
};

/** Texels of the weight maps per tile (then blurred: soft edges). */
const RES = 6;
/** Metres per texture repeat. */
const REPEAT_M = 9;

// ---------- Placeholder textures, painted in code ----------

function hash(x: number, y: number, s: number): number {
  let h = (x * 374761393 + y * 668265263 + s * 982451653) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Tileable value noise: the lattice wraps every `period` cells. */
function noise(x: number, y: number, period: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = (a: number): number => ((a % period) + period) % period;
  const a = hash(w(ix), w(iy), seed);
  const b = hash(w(ix + 1), w(iy), seed);
  const c = hash(w(ix), w(iy + 1), seed);
  const d = hash(w(ix + 1), w(iy + 1), seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, size: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const period = 4 << o;
    sum += noise((x / size) * period, (y / size) * period, period, seed + o * 17) * amp;
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

interface Paint {
  base: [number, number, number];
  dark: [number, number, number];
  light: [number, number, number];
  speck?: [number, number, number];
  speckRate?: number;
  rows?: boolean;
  ruts?: boolean;
}

const PAINT: Record<Layer, Paint> = {
  grass: { base: [104, 128, 58], dark: [72, 98, 40], light: [138, 156, 74], speck: [196, 186, 96], speckRate: 0.004 },
  'grass-dark': { base: [70, 96, 44], dark: [46, 70, 32], light: [96, 118, 56], speck: [120, 98, 60], speckRate: 0.006 },
  dirt: { base: [138, 112, 74], dark: [104, 82, 54], light: [164, 138, 96], speck: [92, 84, 76], speckRate: 0.02 },
  road: { base: [160, 136, 96], dark: [128, 104, 70], light: [184, 162, 120], speck: [120, 108, 92], speckRate: 0.012, ruts: true },
  sand: { base: [196, 176, 128], dark: [170, 148, 104], light: [216, 200, 154], speck: [150, 138, 110], speckRate: 0.01 },
  water: { base: [58, 98, 112], dark: [40, 74, 92], light: [86, 130, 138] },
  farm: { base: [120, 90, 58], dark: [88, 64, 40], light: [150, 128, 70], rows: true },
};

function paintTexture(layer: Layer, size = 256): THREE.Texture {
  const p = PAINT[layer];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const seed = LAYERS.indexOf(layer) * 101 + 7;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x, y, size, seed);
      const fine = noise((x / size) * 64, (y / size) * 64, 64, seed + 99);
      let t = n * 0.8 + fine * 0.2;
      if (p.rows) t = t * 0.6 + (Math.sin((y / size) * Math.PI * 2 * 16) * 0.5 + 0.5) * 0.4;
      if (p.ruts) {
        const r = Math.abs(Math.sin((x / size) * Math.PI * 2 * 3 + fbm(y, x, size, seed + 5, 2) * 2));
        if (r < 0.08) t *= 0.85;
      }
      const lo = t < 0.5;
      const k = lo ? t / 0.5 : (t - 0.5) / 0.5;
      const a = lo ? p.dark : p.base;
      const b = lo ? p.base : p.light;
      let r = a[0] + (b[0] - a[0]) * k;
      let g = a[1] + (b[1] - a[1]) * k;
      let bl = a[2] + (b[2] - a[2]) * k;
      if (p.speck && hash(x, y, seed + 3) < (p.speckRate ?? 0)) [r, g, bl] = p.speck;
      if (p.rows) {
        // Young wheat: green dots on the ridges.
        const ridge = Math.sin((y / size) * Math.PI * 2 * 16);
        if (ridge > 0.6 && hash(x, y, seed + 8) < 0.35) [r, g, bl] = [118 + fine * 30, 140 + fine * 30, 60];
      }
      const i = (y * size + x) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = bl;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

function loadLayer(biome: string, layer: Layer, loader: THREE.TextureLoader): THREE.Texture {
  const path = `textures/terrain/${biome}/${layer}.png`;
  if (hasAsset(path)) return loader.load(assetUrl(path));
  return paintTexture(layer);
}

// ---------- Weight maps ----------

function weightMaps(map: MapDef): [THREE.DataTexture, THREE.DataTexture] {
  const [w, h] = map.size;
  const W = w * RES;
  const H = h * RES;
  const raw = LAYERS.map(() => new Float32Array(W * H));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = map.terrain[Math.floor(y / RES)]![Math.floor(x / RES)] as TerrainType;
      const mix = MIX[t];
      LAYERS.forEach((l, li) => {
        raw[li]![y * W + x] = mix[l] ?? 0;
      });
    }
  }
  // Box blur (two passes) for soft transitions about half a tile wide.
  const blur = (src: Float32Array, r: number): Float32Array => {
    const tmp = new Float32Array(W * H);
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let s = 0;
        let n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = Math.min(W - 1, Math.max(0, x + k));
          s += src[y * W + xx]!;
          n++;
        }
        tmp[y * W + x] = s / n;
      }
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let s = 0;
        let n = 0;
        for (let k = -r; k <= r; k++) {
          const yy = Math.min(H - 1, Math.max(0, y + k));
          s += tmp[yy * W + x]!;
          n++;
        }
        out[y * W + x] = s / n;
      }
    }
    return out;
  };
  const soft = raw.map((r) => blur(blur(r, 2), 2));
  const pack = (layers: Float32Array[]): THREE.DataTexture => {
    const data = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) for (let c = 0; c < 4; c++) data[i * 4 + c] = Math.round((layers[c]?.[i] ?? 0) * 255);
    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };
  return [pack(soft.slice(0, 4)), pack(soft.slice(4))];
}

// ---------- Mesh ----------

export interface Terrain {
  mesh: THREE.Mesh;
  update(time: number): void;
}

export function createTerrain(map: MapDef, renderer: THREE.WebGLRenderer): Terrain {
  const [w, h] = map.size;
  const loader = new THREE.TextureLoader();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const textures = LAYERS.map((l) => {
    const t = loadLayer(map.biome, l, loader);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, aniso);
    return t;
  });
  const [wa, wb] = weightMaps(map);
  const noiseTex = paintNoise();
  const uniforms = {
    uWeightA: { value: wa },
    uWeightB: { value: wb },
    uNoise: { value: noiseTex },
    uTime: { value: 0 },
    uRepeat: { value: new THREE.Vector2((w * TILE) / REPEAT_M, (h * TILE) / REPEAT_M) },
    uTexel: { value: new THREE.Vector2(1 / (w * RES), 1 / (h * RES)) },
    ...Object.fromEntries(LAYERS.map((_, i) => [`uT${i}`, { value: textures[i] }])),
  };
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSplat;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvSplat = vec2(uv.x, 1.0 - uv.y);');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vSplat;
        uniform sampler2D uWeightA, uWeightB, uNoise;
        ${LAYERS.map((_, i) => `uniform sampler2D uT${i};`).join('\n')}
        uniform float uTime;
        uniform vec2 uRepeat, uTexel;
        float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }`,
      )
      .replace(
        '#include <map_fragment>',
        `{
          // Ragged edges: jitter where the weight maps are read, by a low-frequency noise.
          vec2 n = texture2D(uNoise, vSplat * 6.0).rg - 0.5;
          vec2 wuv = vSplat + n * uTexel * 5.0;
          vec4 wa = texture2D(uWeightA, wuv);
          vec4 wb = texture2D(uWeightB, wuv);
          vec2 uv = vSplat * uRepeat;
          vec2 wuv2 = uv + vec2(uTime * 0.012, uTime * 0.007) + n * 0.05;
          vec3 c0 = texture2D(uT0, uv).rgb;
          vec3 c1 = texture2D(uT1, uv * 0.93).rgb;
          vec3 c2 = texture2D(uT2, uv).rgb;
          vec3 c3 = texture2D(uT3, uv * 1.1).rgb;
          vec3 c4 = texture2D(uT4, uv).rgb;
          vec3 c5 = mix(texture2D(uT5, wuv2).rgb, texture2D(uT5, uv * 1.3 - vec2(uTime * 0.009, -uTime * 0.006)).rgb, 0.5);
          vec3 c6 = texture2D(uT6, uv * 1.5).rgb;
          // Height-based blending: brighter texels win at the borders, then sharpen.
          float w0 = wa.r * (0.6 + lum(c0));
          float w1 = wa.g * (0.6 + lum(c1));
          float w2 = wa.b * (0.6 + lum(c2));
          float w3 = wa.a * (0.6 + lum(c3));
          float w4 = wb.r * (0.6 + lum(c4));
          float w5 = wb.g * (0.75);
          float w6 = wb.b * (0.6 + lum(c6));
          w0 = pow(w0, 3.0); w1 = pow(w1, 3.0); w2 = pow(w2, 3.0); w3 = pow(w3, 3.0);
          w4 = pow(w4, 3.0); w5 = pow(w5, 3.0); w6 = pow(w6, 3.0);
          float sum = w0 + w1 + w2 + w3 + w4 + w5 + w6 + 1e-5;
          vec3 col = (c0 * w0 + c1 * w1 + c2 * w2 + c3 * w3 + c4 * w4 + c5 * w5 + c6 * w6) / sum;
          // Foam along the shore and a darker water body.
          float water = wb.g;
          float shore = smoothstep(0.15, 0.45, water) * (1.0 - smoothstep(0.45, 0.8, water));
          float ripple = texture2D(uNoise, vSplat * 14.0 + vec2(uTime * 0.02, 0.0)).b;
          col = mix(col, vec3(0.8, 0.85, 0.8), shore * smoothstep(0.5, 0.8, ripple) * 0.35);
          col *= mix(1.0, 0.85, smoothstep(0.6, 1.0, water));
          diffuseColor.rgb *= col;
        }`,
      );
  };
  const geo = new THREE.PlaneGeometry(w * TILE, h * TILE, 1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate((w * TILE) / 2, 0, (h * TILE) / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return {
    mesh,
    update(time: number) {
      uniforms.uTime.value = time;
    },
  };
}

/** A small tileable noise texture (rgb = three independent channels). */
function paintNoise(size = 128): THREE.Texture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      data[i] = fbm(x, y, size, 1, 3) * 255;
      data[i + 1] = fbm(x, y, size, 2, 3) * 255;
      data[i + 2] = fbm(x, y, size, 3, 4) * 255;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
