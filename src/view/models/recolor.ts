import * as THREE from 'three';

/**
 * KayKit textures are swatch atlases: 8 columns x 4 rows of vertical gradients, one per colour
 * of the character (cape, hat, trim ...). A swap repaints one swatch in a new colour and keeps
 * its gradient, so the model's shading stays as drawn. game-pack-generator palettes are 8 x 8
 * flat cells (`rows: 8`); on a flat cell the swap lands exactly on the new colour.
 */
export interface Swap {
  /** Swatch column 0..7 and row 0..rows-1 (row 0 at the top, as in the image and the glTF UVs). */
  cell: readonly [number, number];
  color: string;
  /** Rows of the atlas: 4 (KayKit, the default) or 8 (gpg palette). */
  rows?: number;
}

const cache = new Map<string, THREE.Texture>();

/** The texture with the swaps applied; one per (source, swaps), shared by every unit that wears it. */
export function recolored(src: THREE.Texture, swaps: readonly Swap[], key: string): THREE.Texture {
  if (swaps.length === 0) return src;
  const hit = cache.get(key);
  if (hit) return hit;
  const img = src.image as CanvasImageSource & { width: number; height: number };
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const cw = img.width / 8;
  const hsl = { h: 0, s: 0, l: 0 };
  const target = { h: 0, s: 0, l: 0 };
  const c = new THREE.Color();
  const rgb = { r: 0, g: 0, b: 0 };
  for (const swap of swaps) {
    const [col, row] = swap.cell;
    const ch = img.height / (swap.rows ?? 4);
    const data = ctx.getImageData(col * cw, row * ch, cw, ch);
    const px = data.data;
    // Mean lightness of the swatch, so the new colour sits at its own lightness.
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) {
      c.setRGB(px[i]! / 255, px[i + 1]! / 255, px[i + 2]! / 255, THREE.SRGBColorSpace).getHSL(hsl, THREE.SRGBColorSpace);
      sum += hsl.l;
    }
    const mean = sum / (px.length / 4);
    new THREE.Color(swap.color).getHSL(target, THREE.SRGBColorSpace);
    for (let i = 0; i < px.length; i += 4) {
      c.setRGB(px[i]! / 255, px[i + 1]! / 255, px[i + 2]! / 255, THREE.SRGBColorSpace).getHSL(hsl, THREE.SRGBColorSpace);
      const l = THREE.MathUtils.clamp(target.l + (hsl.l - mean), 0, 1);
      c.setHSL(target.h, target.s, l, THREE.SRGBColorSpace).getRGB(rgb, THREE.SRGBColorSpace);
      px[i] = Math.round(rgb.r * 255);
      px[i + 1] = Math.round(rgb.g * 255);
      px[i + 2] = Math.round(rgb.b * 255);
    }
    ctx.putImageData(data, col * cw, row * ch);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = src.flipY;
  tex.colorSpace = src.colorSpace;
  tex.magFilter = src.magFilter;
  tex.minFilter = src.minFilter;
  tex.wrapS = src.wrapS;
  tex.wrapT = src.wrapT;
  tex.generateMipmaps = src.generateMipmaps;
  cache.set(key, tex);
  return tex;
}

/**
 * For painted textures without a palette cell (game-pack-generator's sheet-painted GLBs): every
 * clearly blue pixel takes the team colour's hue and saturation and keeps its own lightness.
 */
export function recoloredBlue(src: THREE.Texture, color: string, key: string): THREE.Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const img = src.image as CanvasImageSource & { width: number; height: number };
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height);
  const px = data.data;
  const c = new THREE.Color();
  const hsl = { h: 0, s: 0, l: 0 };
  const target = { h: 0, s: 0, l: 0 };
  new THREE.Color(color).getHSL(target, THREE.SRGBColorSpace);
  const rgb = { r: 0, g: 0, b: 0 };
  const smooth = (a: number, b: number, x: number): number => Math.min(1, Math.max(0, (x - a) / (b - a)));
  for (let i = 0; i < px.length; i += 4) {
    c.setRGB(px[i]! / 255, px[i + 1]! / 255, px[i + 2]! / 255, THREE.SRGBColorSpace).getHSL(hsl, THREE.SRGBColorSpace);
    const hue = hsl.h * 360;
    // Blue band 190–250°, soft at its ends; greys and the steel stay as they are.
    const w = smooth(185, 200, hue) * (1 - smooth(245, 260, hue)) * smooth(0.12, 0.25, hsl.s);
    if (w <= 0) continue;
    c.setHSL(target.h, Math.min(1, target.s * (hsl.s / 0.45)), hsl.l, THREE.SRGBColorSpace).getRGB(rgb, THREE.SRGBColorSpace);
    px[i] = Math.round(px[i]! + (rgb.r * 255 - px[i]!) * w);
    px[i + 1] = Math.round(px[i + 1]! + (rgb.g * 255 - px[i + 1]!) * w);
    px[i + 2] = Math.round(px[i + 2]! + (rgb.b * 255 - px[i + 2]!) * w);
  }
  ctx.putImageData(data, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = src.flipY;
  tex.colorSpace = src.colorSpace;
  tex.magFilter = src.magFilter;
  tex.minFilter = src.minFilter;
  tex.wrapS = src.wrapS;
  tex.wrapT = src.wrapT;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/**
 * Team colour from a greyscale mask in the texture's UV layout (white = team): the masked pixels
 * take the team colour at their own relative lightness (the sheets paint the team parts blue).
 */
export function recoloredMask(src: THREE.Texture, mask: CanvasImageSource & { width: number; height: number }, color: string, key: string): THREE.Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const img = src.image as CanvasImageSource & { width: number; height: number };
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(mask, 0, 0, img.width, img.height);
  const m = ctx.getImageData(0, 0, img.width, img.height).data;
  ctx.clearRect(0, 0, img.width, img.height);
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height);
  const px = data.data;
  const c = new THREE.Color();
  const hsl = { h: 0, s: 0, l: 0 };
  const target = { h: 0, s: 0, l: 0 };
  new THREE.Color(color).getHSL(target, THREE.SRGBColorSpace);
  const rgb = { r: 0, g: 0, b: 0 };
  for (let i = 0; i < px.length; i += 4) {
    const w = m[i]! / 255;
    if (w <= 0) continue;
    c.setRGB(px[i]! / 255, px[i + 1]! / 255, px[i + 2]! / 255, THREE.SRGBColorSpace).getHSL(hsl, THREE.SRGBColorSpace);
    c.setHSL(target.h, target.s, hsl.l, THREE.SRGBColorSpace).getRGB(rgb, THREE.SRGBColorSpace);
    px[i] = Math.round(px[i]! + (rgb.r * 255 - px[i]!) * w);
    px[i + 1] = Math.round(px[i + 1]! + (rgb.g * 255 - px[i + 1]!) * w);
    px[i + 2] = Math.round(px[i + 2]! + (rgb.b * 255 - px[i + 2]!) * w);
  }
  ctx.putImageData(data, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = src.flipY;
  tex.colorSpace = src.colorSpace;
  tex.magFilter = src.magFilter;
  tex.minFilter = src.minFilter;
  tex.wrapS = src.wrapS;
  tex.wrapT = src.wrapT;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}
