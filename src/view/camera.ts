import * as THREE from 'three';

/** One tile is 2 m (plan §3). Sim positions are in tiles; the view works in metres. */
export const TILE = 2;

/**
 * The classic fixed isometric view (plan §3): orthographic, azimuth 45°, elevation 30° (2:1
 * dimetric). No rotation or tilt. Pans by edge scroll, arrow keys and middle-drag, clamped to the
 * map; three zoom steps, the middle one the classic scale (a 1.8 m unit is about 50 px tall).
 */
export const ELEVATION = THREE.MathUtils.degToRad(30);
export const AZIMUTH = THREE.MathUtils.degToRad(45);
/** Metres of world per screen pixel at the default zoom (a 1.8 m unit ≈ 50 px). */
const METRES_PER_PX = 1.8 / 50;
export const ZOOM_STEPS = [1.45, 1, 0.72] as const;
const EDGE = 14;
const PAN_SPEED = 900; // px per second at any zoom

export class IsoCamera {
  readonly camera: THREE.OrthographicCamera;
  /** Ground point at the centre of the screen (metres). */
  readonly target = new THREE.Vector3();
  zoomIndex = 1;
  private zoom = 1;
  private width = 1;
  private height = 1;
  private readonly offset: THREE.Vector3;
  private readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Screen axes projected onto the ground, for panning in screen directions. */
  private readonly right = new THREE.Vector3();
  private readonly down = new THREE.Vector3();
  shakeTime = 0;
  shakeAmp = 0;

  constructor(mapW: number, mapH: number) {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
    this.offset = new THREE.Vector3(Math.sin(AZIMUTH) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(AZIMUTH) * Math.cos(ELEVATION)).multiplyScalar(150);
    this.bounds = { minX: 0, maxX: mapW * TILE, minZ: 0, maxZ: mapH * TILE };
    // Screen right is world (+x, -z) normalised; screen down on the ground is (+x, +z) normalised, stretched by 1/sin(elevation).
    this.right.set(1, 0, -1).normalize();
    this.down.set(1, 0, 1).normalize().multiplyScalar(1 / Math.sin(ELEVATION));
    this.target.set((mapW * TILE) / 2, 0, (mapH * TILE) / 2);
  }

  setSize(w: number, h: number): void {
    this.width = w;
    this.height = h;
    this.updateProjection();
  }

  private updateProjection(): void {
    this.zoom = ZOOM_STEPS[this.zoomIndex]!;
    const halfW = (this.width * METRES_PER_PX * this.zoom) / 2;
    const halfH = (this.height * METRES_PER_PX * this.zoom) / 2;
    const c = this.camera;
    c.left = -halfW;
    c.right = halfW;
    c.top = halfH;
    c.bottom = -halfH;
    c.updateProjectionMatrix();
  }

  /** Metres per screen pixel at the current zoom. */
  metresPerPx(): number {
    return METRES_PER_PX * this.zoom;
  }

  zoomBy(dir: number): void {
    const next = THREE.MathUtils.clamp(this.zoomIndex + dir, 0, ZOOM_STEPS.length - 1);
    if (next === this.zoomIndex) return;
    this.zoomIndex = next;
    this.updateProjection();
  }

  /** Pan by a screen-space delta in pixels. */
  panPixels(dx: number, dy: number): void {
    const m = this.metresPerPx();
    this.target.addScaledVector(this.right, dx * m);
    this.target.addScaledVector(this.down, dy * m);
    this.clamp();
  }

  /** Edge scroll and keys: `dir` is the screen direction (-1..1 per axis). */
  panDirection(dirX: number, dirY: number, dt: number): void {
    if (dirX === 0 && dirY === 0) return;
    this.panPixels(dirX * PAN_SPEED * dt, dirY * PAN_SPEED * dt);
  }

  /** Edge-scroll direction for a mouse position (only while the mouse is inside the window). */
  edgeDirection(mx: number, my: number): [number, number] {
    let x = 0;
    let y = 0;
    if (mx <= EDGE) x = -1;
    else if (mx >= this.width - EDGE) x = 1;
    if (my <= EDGE) y = -1;
    else if (my >= this.height - EDGE) y = 1;
    return [x, y];
  }

  lookAt(x: number, z: number): void {
    this.target.set(x, 0, z);
    this.clamp();
  }

  private clamp(): void {
    const b = this.bounds;
    this.target.x = THREE.MathUtils.clamp(this.target.x, b.minX, b.maxX);
    this.target.z = THREE.MathUtils.clamp(this.target.z, b.minZ, b.maxZ);
  }

  shake(amp: number, time = 0.3): void {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeTime = Math.max(this.shakeTime, time);
  }

  update(dt: number): void {
    const c = this.camera;
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const a = this.shakeAmp * Math.max(0, this.shakeTime) * 3;
      sx = (Math.random() * 2 - 1) * a;
      sy = (Math.random() * 2 - 1) * a;
      if (this.shakeTime <= 0) this.shakeAmp = 0;
    }
    c.position.copy(this.target).add(this.offset);
    c.position.addScaledVector(this.right, sx);
    c.position.y += sy;
    c.lookAt(this.target.x + this.right.x * sx, sy, this.target.z + this.right.z * sx);
  }

  /** Ground point (y = 0) under a screen pixel, in metres. */
  groundAt(mx: number, my: number, out = new THREE.Vector3()): THREE.Vector3 {
    const ndc = new THREE.Vector2((mx / this.width) * 2 - 1, -(my / this.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const t = -ray.ray.origin.y / ray.ray.direction.y;
    return out.copy(ray.ray.origin).addScaledVector(ray.ray.direction, t);
  }

  /** Screen pixel of a world point. */
  toScreen(p: THREE.Vector3, out = new THREE.Vector2()): THREE.Vector2 {
    const v = p.clone().project(this.camera);
    return out.set(((v.x + 1) / 2) * this.width, ((1 - v.y) / 2) * this.height);
  }

  /** Is a world point (roughly) on screen? `margin` in NDC units around the edges. */
  visible(x: number, y: number, z: number, margin = 0.15): boolean {
    const v = this.tmp.set(x, y, z).project(this.camera);
    return v.x > -1 - margin && v.x < 1 + margin && v.y > -1 - margin && v.y < 1 + margin;
  }
  private readonly tmp = new THREE.Vector3();

  get size(): { w: number; h: number } {
    return { w: this.width, h: this.height };
  }
}
