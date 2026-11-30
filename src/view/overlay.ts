import * as THREE from 'three';
import type { GameState } from '../sim/types';
import { TILE, type IsoCamera } from './camera';
import type { Selection } from './gameView';

/**
 * The 2D layer over the battlefield, redrawn every frame: HP bars (on hover, selection or when
 * damaged), floating damage numbers and gold, construction progress and the drag-select box.
 */
interface Floater {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
}

export class Overlay {
  private readonly ctx: CanvasRenderingContext2D;
  private floaters: Floater[] = [];
  box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private dpr = 1;
  private readonly p = new THREE.Vector3();
  private readonly v = new THREE.Vector2();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly cam: IsoCamera,
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize(w: number, h: number): void {
    this.dpr = Math.min(window.devicePixelRatio, 2);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  damage(tx: number, ty: number, dmg: number, structure: boolean): void {
    if (this.floaters.length > 120) return;
    this.floaters.push({
      x: tx * TILE + (Math.random() - 0.5) * 0.8,
      y: structure ? 3 : 2,
      z: ty * TILE,
      text: dmg >= 1 ? String(Math.round(dmg)) : dmg.toFixed(1),
      color: structure ? '#ffd27a' : '#fff1d6',
      life: 0.9,
      max: 0.9,
      size: 12,
    });
  }

  bounty(tx: number, ty: number, gold: number): void {
    this.floaters.push({ x: tx * TILE, y: 2.6, z: ty * TILE, text: `+${gold}`, color: '#ffd84a', life: 1.4, max: 1.4, size: 13 });
  }

  private screen(x: number, y: number, z: number): THREE.Vector2 {
    this.p.set(x, y, z);
    return this.cam.toScreen(this.p, this.v);
  }

  private bar(x: number, y: number, w: number, frac: number, color: string, h = 4): void {
    const c = this.ctx;
    c.fillStyle = 'rgba(20,12,6,0.85)';
    c.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
    c.fillStyle = '#5a1a12';
    c.fillRect(x - w / 2, y, w, h);
    c.fillStyle = color;
    c.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, frac)), h);
  }

  draw(
    s: GameState,
    sel: Selection,
    hover: number | null,
    alpha: number,
    dt: number,
    barHeightOf: (unit: number) => number,
    structureHeightOf: (id: number) => number,
    showNumbers: boolean,
  ): void {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const zoom = 1 / this.cam.metresPerPx() / 28;
    for (const u of s.units) {
      if (u.state === 'dead') continue;
      const show = sel.units.has(u.id) || hover === u.id || sel.enemy === u.id || u.hp < u.maxHp;
      if (!show) continue;
      const x = (u.px + (u.x - u.px) * alpha) * TILE;
      const z = (u.py + (u.y - u.py) * alpha) * TILE;
      if (!this.cam.visible(x, 1, z, 0.05)) continue;
      const p = this.screen(x, barHeightOf(u.id), z);
      const w = Math.round((u.cls === 'cavalry' || u.cls === 'siege' ? 30 : 22) * Math.max(0.8, zoom));
      this.bar(p.x, p.y, w, u.hp / u.maxHp, u.side === 'def' ? '#58c94a' : '#e2492f', 3);
    }
    for (const b of s.structures) {
      if (b.destroyed) continue;
      const show = sel.structure === b.id || hover === b.id || b.hp < b.maxHp || b.built < 1 || !!b.upgrading;
      if (!show) continue;
      const x = (b.x + b.w / 2) * TILE;
      const z = (b.y + b.h / 2) * TILE;
      if (!this.cam.visible(x, 2, z, 0.05)) continue;
      const p = this.screen(x, structureHeightOf(b.id) + 0.6, z);
      const w = Math.round(Math.max(36, b.w * 26) * Math.max(0.8, zoom));
      this.bar(p.x, p.y, w, b.hp / b.maxHp, '#58c94a', 4);
      if (b.built < 1 || b.upgrading) {
        const f = b.built < 1 ? b.built : b.upgrading!.progress / b.upgrading!.time;
        this.bar(p.x, p.y + 7, w, f, '#e8c35a', 3);
      }
    }
    // Floating numbers.
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const keep: Floater[] = [];
    for (const f of this.floaters) {
      f.life -= dt;
      if (f.life <= 0) continue;
      keep.push(f);
      if (!showNumbers && f.color !== '#ffd84a') continue;
      const rise = (1 - f.life / f.max) * 1.4;
      const p = this.screen(f.x, f.y + rise, f.z);
      c.globalAlpha = Math.min(1, f.life / (f.max * 0.4));
      c.font = `bold ${f.size}px 'IM Fell English', Georgia, serif`;
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(25,14,6,0.9)';
      c.strokeText(f.text, p.x, p.y);
      c.fillStyle = f.color;
      c.fillText(f.text, p.x, p.y);
    }
    c.globalAlpha = 1;
    this.floaters = keep;
    if (this.box) {
      const { x0, y0, x1, y1 } = this.box;
      c.strokeStyle = 'rgba(244,241,208,0.95)';
      c.lineWidth = 1;
      c.fillStyle = 'rgba(244,241,208,0.08)';
      c.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      c.strokeRect(Math.min(x0, x1) + 0.5, Math.min(y0, y1) + 0.5, Math.abs(x1 - x0), Math.abs(y1 - y0));
    }
  }
}
