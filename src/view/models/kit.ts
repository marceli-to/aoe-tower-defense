import * as THREE from 'three';

/**
 * A tiny modelling kit for placeholder buildings (boxes, cylinders, roofs), in metres. Materials are
 * shared per colour so a hundred towers cost a handful of materials.
 */
const mats = new Map<string, THREE.MeshLambertMaterial>();

export function mat(color: string, opts: { flat?: boolean } = {}): THREE.MeshLambertMaterial {
  const key = `${color}:${opts.flat ? 1 : 0}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, flatShading: opts.flat ?? true });
    mats.set(key, m);
  }
  return m;
}

function mesh(geo: THREE.BufferGeometry, color: string | THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color) : color);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function box(g: THREE.Object3D, w: number, h: number, d: number, color: string | THREE.Material, x = 0, y = 0, z = 0, ry = 0): THREE.Mesh {
  const m = mesh(new THREE.BoxGeometry(w, h, d), color);
  m.position.set(x, y + h / 2, z);
  m.rotation.y = ry;
  g.add(m);
  return m;
}

export function cyl(g: THREE.Object3D, rTop: number, rBot: number, h: number, color: string | THREE.Material, x = 0, y = 0, z = 0, seg = 10): THREE.Mesh {
  const m = mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), color);
  m.position.set(x, y + h / 2, z);
  g.add(m);
  return m;
}

export function cone(g: THREE.Object3D, r: number, h: number, color: string | THREE.Material, x = 0, y = 0, z = 0, seg = 10): THREE.Mesh {
  const m = mesh(new THREE.ConeGeometry(r, h, seg), color);
  m.position.set(x, y + h / 2, z);
  g.add(m);
  return m;
}

/** A gable roof: a triangular prism `w` wide (x), `d` deep (z), ridge along z. */
export function gable(g: THREE.Object3D, w: number, h: number, d: number, color: string | THREE.Material, x = 0, y = 0, z = 0, ry = 0): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, h);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d / 2);
  const m = mesh(geo, color);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  g.add(m);
  return m;
}

/** A four-sided pyramid roof. */
export function hip(g: THREE.Object3D, w: number, h: number, color: string | THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = mesh(new THREE.ConeGeometry(w * 0.72, h, 4), color);
  m.position.set(x, y + h / 2, z);
  m.rotation.y = Math.PI / 4;
  g.add(m);
  return m;
}

/** Battlements around a square top. */
export function crenels(g: THREE.Object3D, size: number, y: number, color: string, n = 3): void {
  const s = size / (n * 2 - 1);
  for (let i = 0; i < n; i++) {
    const o = -size / 2 + s / 2 + i * 2 * s;
    for (const [x, z] of [
      [o, -size / 2 + s / 2],
      [o, size / 2 - s / 2],
      [-size / 2 + s / 2, o],
      [size / 2 - s / 2, o],
    ] as const) {
      box(g, s, s * 0.9, s, color, x, y, z);
    }
  }
}

/** Battlements around a round top. */
export function ringCrenels(g: THREE.Object3D, r: number, y: number, color: string, n = 8): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    box(g, r * 0.45, r * 0.35, r * 0.3, color, Math.cos(a) * r * 0.92, y, Math.sin(a) * r * 0.92, -a);
  }
}

/** A banner on a pole, cloth in the team colour. Returns the cloth (it flutters). */
export function banner(g: THREE.Object3D, team: THREE.Material, x: number, y: number, z: number, h = 1.6, size = 0.7): THREE.Mesh {
  cyl(g, 0.04, 0.05, h, '#4a3420', x, y, z, 5);
  const cloth = mesh(new THREE.PlaneGeometry(size, size * 0.7, 4, 1), team);
  (cloth.material as THREE.Material).side = THREE.DoubleSide;
  cloth.geometry.translate(size / 2, 0, 0);
  cloth.position.set(x + 0.04, y + h - size * 0.4, z);
  cloth.castShadow = false;
  cloth.userData['flutter'] = true;
  g.add(cloth);
  return cloth;
}

export function teamMaterial(color: string): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  return m;
}
