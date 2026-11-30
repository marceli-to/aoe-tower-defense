import { reactive, shallowReactive } from 'vue';
import { BALANCE } from '../data/balance';
import { AGES, CIVS } from '../data/progression';
import { STRUCTURES } from '../data/structures';
import { UNITS } from '../data/units';
import type { CivId, Cost, Difficulty, Resource, StructureId, UnitClass } from '../data/types';
import type { MapDef } from '../data/schema';
import { startLoop, type RunningLoop } from '../core/loop';
import { aliveStructure, aliveUnit, distToStructure } from '../sim/combat';
import { applyCommand, placeError, type Command } from '../sim/commands';
import { defenderBotCommands } from '../sim/defenderBot';
import { createGame } from '../sim/state';
import { spawnAttacker } from '../sim/units';
import { step } from '../sim/step';
import { structureStats, unitStats } from '../sim/stats';
import { armyPop, popCap, villagerCount } from '../sim/structures';
import type { GameEvent, GameState, Stance, Structure, Unit } from '../sim/types';
import { siteDistance } from '../sim/villagers';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { playEvents } from '../audio/sounds';
import { settings } from '../settings/settings';
import { TILE } from '../view/camera';
import { GameView, type Selection } from '../view/gameView';
import { commandSlots, GRID_KEYS, type Slot, type SlotAction } from './commandGrid';
import { PARAMS } from './params';

/**
 * Runs one game: the fixed-timestep loop (Heerschar's loop.ts), the sim, the view, mouse and
 * keyboard (classic RTS controls, plan §4/§10), and a reactive HUD snapshot for the Vue UI.
 * Input never touches the sim directly: it queues commands that the next tick applies.
 */
export interface SelectionInfo {
  kind: 'none' | 'units' | 'structure' | 'enemy' | 'site';
  /** The selected structure's id (for queue cancels). */
  id: number;
  title: string;
  subtitle: string;
  portrait: string | null;
  icon: string;
  hp: number;
  maxHp: number;
  stats: { label: string; value: string }[];
  queue: { icon: string; progress: number }[];
  progress: { label: string; value: number } | null;
  group: { id: number; type: string; hp: number; icon: string }[];
}

export interface Notice {
  id: number;
  text: string;
  tone: 'info' | 'warn' | 'good';
}

export interface Hud {
  phase: GameState['phase'];
  wave: number;
  waves: number;
  timer: number;
  resources: Record<Resource, number>;
  army: number;
  popCap: number;
  villagers: number;
  villagerCap: number;
  idleVillagers: number;
  age: string;
  ageIndex: number;
  ageUp: { name: string; progress: number } | null;
  defCiv: CivId | null;
  attCiv: CivId;
  attAge: string;
  report: { lane: string; classes: [UnitClass, string][] }[];
  attackersLeft: number;
  slots: Slot[];
  selection: SelectionInfo;
  notices: Notice[];
  banner: { title: string; sub: string; key: number } | null;
  placing: StructureId | null;
  repairMode: boolean;
  paused: boolean;
  fps: number;
  tick: number;
  stats: GameState['stats'];
  tcHp: number;
  tcMaxHp: number;
}

export interface GameSetupInput {
  seed: number;
  map: MapDef;
  difficulty: Difficulty;
  attackerCiv: CivId;
  defenderCiv: CivId;
  startWave?: number;
  bot?: boolean;
}

const NO_SELECTION: SelectionInfo = { kind: 'none', id: 0, title: '', subtitle: '', portrait: null, icon: '', hp: 0, maxHp: 0, stats: [], queue: [], progress: null, group: [] };

const CLASS_ORDER: UnitClass[] = ['infantry', 'archer', 'cavalry', 'siege'];

function costText(c: Cost): string {
  return (Object.entries(c) as [Resource, number][])
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${v} ${k}`)
    .join(', ');
}

export class GameController {
  readonly state: GameState;
  readonly view: GameView;
  readonly hud: Hud;
  private loop: RunningLoop | null = null;
  private pending: Command[] = [];
  private frameEvents: GameEvent[] = [];
  private sel = { units: new Set<number>(), structure: null as number | null, enemy: null as number | null };
  private groups = new Map<number, number[]>();
  private placing: StructureId | null = null;
  private repairMode = false;
  private paused = false;
  private mouse = { x: -1, y: -1, inside: false };
  private drag: { x0: number; y0: number; active: boolean } | null = null;
  private middle: { x: number; y: number } | null = null;
  private keys = new Set<string>();
  private hover: number | null = null;
  private lastClick = { t: 0, id: 0 };
  private lastGroupKey = { n: -1, t: 0 };
  private hudTimer = 0;
  private fpsFrames = 0;
  private fpsTime = 0;
  private noticeId = 0;
  private bannerKey = 0;
  private portraits = new Map<string, string>();
  private readonly bot: boolean;
  private readonly cleanup: (() => void)[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    overlay: HTMLCanvasElement,
    setup: GameSetupInput,
  ) {
    this.state = createGame({ seed: setup.seed, map: setup.map, difficulty: setup.difficulty, attackerCiv: setup.attackerCiv, defenderCiv: setup.defenderCiv, startWave: setup.startWave });
    this.bot = !!setup.bot;
    this.view = new GameView(canvas, overlay, setup.map);
    this.view.setPixelMode(settings.pixelMode);
    this.hud = shallowReactive<Hud>({
      phase: this.state.phase,
      wave: 0,
      waves: BALANCE.waves,
      timer: 0,
      resources: { food: 0, wood: 0, gold: 0, stone: 0 },
      army: 0,
      popCap: 0,
      villagers: 0,
      villagerCap: BALANCE.villagerCap,
      idleVillagers: 0,
      age: '',
      ageIndex: 0,
      ageUp: null,
      defCiv: setup.defenderCiv,
      attCiv: setup.attackerCiv,
      attAge: '',
      report: [],
      attackersLeft: 0,
      slots: [],
      selection: NO_SELECTION,
      notices: reactive([]) as Notice[],
      banner: null,
      placing: null,
      repairMode: false,
      paused: false,
      fps: 0,
      tick: 0,
      stats: this.state.stats,
      tcHp: 0,
      tcMaxHp: 1,
    });
    this.installInput();
    if (PARAMS.stress) this.stress(PARAMS.stress);
    this.banner(`${CIVS[setup.defenderCiv].name} defend`, `against the ${CIVS[setup.attackerCiv].name}. First wave in ${Math.round(this.state.phaseTimer)} s.`);
    music.play('build');
  }

  /** Perf spike: N attackers of every kind spread along the lanes (they then walk and fight as usual). */
  private stress(n: number): void {
    const s = this.state;
    const all = Object.keys(UNITS).filter((k) => k !== 'villager') as (keyof typeof UNITS)[];
    const kinds = PARAMS.stressUnit && PARAMS.stressUnit in UNITS ? [PARAMS.stressUnit as keyof typeof UNITS] : all;
    s.phase = 'wave';
    s.wave = 1;
    for (let i = 0; i < n; i++) {
      const lane = i % s.map.lanes.length;
      const u = spawnAttacker(s, kinds[i % kinds.length]!, lane);
      const wps = s.map.lanes[lane]!.waypoints;
      const k = 1 + (Math.floor(i / 2) % (wps.length - 2));
      const a = wps[k - 1]!;
      const b = wps[k]!;
      const t = ((i * 0.37) % 1) * 0.9;
      u.x = u.px = a.x + (b.x - a.x) * t + ((i * 0.53) % 1) - 0.5;
      u.y = u.py = a.y + (b.y - a.y) * t + ((i * 0.71) % 1) - 0.5;
      u.waypoint = k;
      // A single-type check also gets defenders (blue) to compare both team colours.
      if (PARAMS.stressUnit && i % 3 === 0) u.side = 'def';
    }
  }

  start(): void {
    this.resize();
    this.loop = startLoop(BALANCE.dt, {
      frameStart: (ft) => this.frame(ft),
      tick: () => this.tick(),
      render: (alpha, ft) => this.render(alpha, ft),
      timeScale: () => (this.paused ? 0 : PARAMS.speed),
    });
    this.updateHud();
  }

  stop(): void {
    this.loop?.stop();
    for (const f of this.cleanup) f();
    this.view.dispose();
  }

  resize(): void {
    const r = this.canvas.parentElement!.getBoundingClientRect();
    this.view.resize(Math.max(1, r.width), Math.max(1, r.height));
  }

  // ---------- Loop ----------

  private frame(ft: number): void {
    // Camera: keys and edge scroll (not while dragging a selection box).
    let dx = 0;
    let dy = 0;
    if (this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('ArrowRight')) dx += 1;
    if (this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('ArrowDown')) dy += 1;
    if (settings.edgeScroll && this.mouse.inside && !this.drag?.active && !this.middle) {
      const [ex, ey] = this.view.cam.edgeDirection(this.mouse.x, this.mouse.y);
      dx += ex;
      dy += ey;
    }
    this.view.cam.panDirection(Math.sign(dx), Math.sign(dy), Math.min(ft, 0.05));
  }

  private tick(): void {
    const s = this.state;
    const cmds = this.pending;
    this.pending = [];
    if (this.bot) cmds.push(...defenderBotCommands(s));
    step(s, cmds, BALANCE.dt);
    if (s.events.length) this.frameEvents.push(...s.events);
  }

  private render(alpha: number, ft: number): void {
    const s = this.state;
    if (this.frameEvents.length) {
      const events = this.frameEvents;
      this.frameEvents = [];
      this.view.handleEvents(s, events);
      playEvents(s, events, (x, y) => this.view.cam.visible(x * TILE, 0, y * TILE, 0.1));
      this.onEvents(events);
    }
    this.pruneSelection();
    this.updateGhost();
    const sel: Selection = this.sel;
    this.view.render(s, sel, this.hover, alpha, this.paused ? 0 : ft, settings.damageNumbers);
    this.fpsFrames++;
    this.fpsTime += ft;
    if (this.fpsTime >= 0.5) {
      this.hud.fps = Math.round(this.fpsFrames / this.fpsTime);
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
    this.hudTimer -= ft;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.1;
      this.updateHud();
    }
  }

  private onEvents(events: readonly GameEvent[]): void {
    for (const e of events) {
      switch (e.kind) {
        case 'notice':
          this.notify(e.text, 'warn');
          break;
        case 'waveStart': {
          const big = e.wave % BALANCE.bigWaveEvery === 0;
          this.banner(`Wave ${e.wave}${big ? ' — a great host!' : ''}`, `The ${CIVS[this.state.att.civ!].name} are coming.`);
          break;
        }
        case 'waveCleared':
          if (e.wave < BALANCE.waves) this.notify(`Wave ${e.wave} repelled.`, 'good');
          break;
        case 'tcAttacked':
          this.notify('Your Town Center is under attack!', 'warn');
          break;
        case 'ageReached':
          if (e.side === 'att') this.notify(`The enemy has reached the ${AGES[e.age]!.name}.`, 'warn');
          else this.banner(AGES[e.age]!.name, 'New towers, buildings and units are available.');
          break;
        case 'researched':
          this.notify('Research complete.', 'good');
          break;
        case 'won':
          this.banner('Victory', 'All twenty waves have broken on your walls.');
          break;
        case 'lost':
          this.banner('Defeat', 'Your Town Center has fallen.');
          break;
        default:
          break;
      }
    }
  }

  notify(text: string, tone: Notice['tone'] = 'info'): void {
    const list = this.hud.notices;
    if (list.length && list[list.length - 1]!.text === text) return;
    const n = { id: ++this.noticeId, text, tone };
    list.push(n);
    if (list.length > 4) list.shift();
    window.setTimeout(() => {
      const i = list.findIndex((x) => x.id === n.id);
      if (i >= 0) list.splice(i, 1);
    }, 4500);
  }

  private banner(title: string, sub: string): void {
    this.hud.banner = { title, sub, key: ++this.bannerKey };
    const key = this.bannerKey;
    window.setTimeout(() => {
      if (this.hud.banner?.key === key) this.hud.banner = null;
    }, 3200);
  }

  setPaused(p: boolean): void {
    this.paused = p;
    this.hud.paused = p;
  }

  // ---------- Commands ----------

  send(c: Command): void {
    this.pending.push(c);
  }

  /** Apply a command at once (UI buttons outside the loop, e.g. the draft). */
  applyNow(c: Command): void {
    applyCommand(this.state, c);
  }

  activate(a: SlotAction): void {
    const s = this.state;
    switch (a.kind) {
      case 'build':
        this.placing = a.structure;
        this.repairMode = false;
        break;
      case 'train':
        this.send({ kind: 'train', structure: a.structure, line: a.line });
        break;
      case 'research':
        this.send({ kind: 'research', structure: a.structure, tech: a.tech });
        break;
      case 'ageUp':
        this.send({ kind: 'ageUp' });
        break;
      case 'upgrade':
        this.send({ kind: 'upgrade', structure: a.structure });
        break;
      case 'sell':
        this.send({ kind: 'sell', structure: a.structure });
        this.sel.structure = null;
        break;
      case 'stance':
        this.send({ kind: 'stance', units: [...this.sel.units], stance: a.stance });
        break;
      case 'stop':
        this.send({ kind: 'stop', units: [...this.sel.units] });
        break;
      case 'ready':
        this.send({ kind: 'ready' });
        break;
      case 'idleVillager':
        this.selectIdleVillager();
        break;
      case 'repairMode':
        this.repairMode = true;
        this.placing = null;
        break;
    }
    void s;
    this.hudTimer = 0;
  }

  // ---------- Selection ----------

  private ownUnits(): Unit[] {
    return [...this.sel.units].map((id) => aliveUnit(this.state, id)).filter((u): u is Unit => !!u);
  }

  private pruneSelection(): void {
    for (const id of this.sel.units) if (!aliveUnit(this.state, id)) this.sel.units.delete(id);
    if (this.sel.structure && !aliveStructure(this.state, this.sel.structure)) this.sel.structure = null;
    if (this.sel.enemy && !aliveUnit(this.state, this.sel.enemy)) this.sel.enemy = null;
  }

  private clearSelection(): void {
    this.sel.units.clear();
    this.sel.structure = null;
    this.sel.enemy = null;
    this.repairMode = false;
    this.placing = null;
  }

  private selectIdleVillager(): void {
    const idle = this.state.units.filter((u) => u.side === 'def' && u.cls === 'villager' && u.state === 'idle' && !u.job);
    if (!idle.length) return this.notify('No idle villagers.');
    const after = idle.find((u) => u.id > (this.lastIdle ?? 0)) ?? idle[0]!;
    this.lastIdle = after.id;
    this.clearSelection();
    this.sel.units.add(after.id);
    this.view.cam.lookAt(after.x * TILE, after.y * TILE);
  }
  private lastIdle: number | null = null;

  private selectGroup(n: number): void {
    const ids = (this.groups.get(n) ?? []).filter((id) => aliveUnit(this.state, id));
    if (!ids.length) return;
    this.clearSelection();
    for (const id of ids) this.sel.units.add(id);
    const now = performance.now();
    if (this.lastGroupKey.n === n && now - this.lastGroupKey.t < 350) {
      const u = aliveUnit(this.state, ids[0]!)!;
      this.view.cam.lookAt(u.x * TILE, u.y * TILE);
    }
    this.lastGroupKey = { n, t: now };
  }

  // ---------- Mouse & keyboard ----------

  private installInput(): void {
    const c = this.canvas;
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, ev: K, f: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions): void => {
      el.addEventListener(ev, f as EventListener, opts);
      this.cleanup.push(() => el.removeEventListener(ev, f as EventListener, opts));
    };
    on(c, 'contextmenu', (e) => e.preventDefault());
    on(c, 'pointerdown', (e) => this.pointerDown(e));
    on(window, 'pointermove', (e) => this.pointerMove(e));
    on(window, 'pointerup', (e) => this.pointerUp(e));
    on(c, 'wheel', (e) => {
      e.preventDefault();
      this.view.cam.zoomBy(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    on(document.documentElement, 'mouseleave', () => (this.mouse.inside = false));
    on(window, 'keydown', (e) => this.keyDown(e));
    on(window, 'keyup', (e) => this.keys.delete(e.key));
    on(window, 'blur', () => this.keys.clear());
    on(window, 'resize', () => this.resize());
  }

  private local(e: MouseEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private pointerDown(e: PointerEvent): void {
    const p = this.local(e);
    if (e.button === 1) {
      e.preventDefault();
      this.middle = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button === 2) {
      if (this.placing || this.repairMode) {
        this.placing = null;
        this.repairMode = false;
        return;
      }
      this.rightClick(p.x, p.y, e.shiftKey);
      return;
    }
    if (e.button !== 0) return;
    if (this.placing) {
      this.place(p.x, p.y, e.shiftKey);
      return;
    }
    if (this.repairMode) {
      const b = this.view.pickStructure(this.state, p.x, p.y);
      if (b) this.send({ kind: 'repair', units: this.ownUnits().filter((u) => u.cls === 'villager').map((u) => u.id), structure: b.id });
      this.repairMode = false;
      return;
    }
    this.drag = { x0: p.x, y0: p.y, active: false };
  }

  private pointerMove(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    const p = { x: e.clientX - r.left, y: e.clientY - r.top };
    this.mouse = { x: p.x, y: p.y, inside: p.x >= 0 && p.y >= 0 && p.x <= r.width && p.y <= r.height };
    if (this.middle) {
      this.view.cam.panPixels(-(e.clientX - this.middle.x), -(e.clientY - this.middle.y));
      this.middle = { x: e.clientX, y: e.clientY };
      return;
    }
    if (this.drag) {
      if (!this.drag.active && Math.hypot(p.x - this.drag.x0, p.y - this.drag.y0) > 6) this.drag.active = true;
      if (this.drag.active) this.view.overlay.box = { x0: this.drag.x0, y0: this.drag.y0, x1: p.x, y1: p.y };
    }
    // Hover (for HP bars) — only over the canvas.
    if (e.target === this.canvas) {
      const u = this.view.pickUnit(this.state, p.x, p.y);
      this.hover = u ? u.id : (this.view.pickStructure(this.state, p.x, p.y)?.id ?? null);
      this.canvas.style.cursor = this.placing ? 'crosshair' : this.repairMode ? 'cell' : u && u.side === 'att' && this.sel.units.size ? 'crosshair' : 'default';
    }
  }

  private pointerUp(e: PointerEvent): void {
    if (e.button === 1) {
      this.middle = null;
      return;
    }
    if (e.button !== 0 || !this.drag) return;
    const p = this.local(e);
    const d = this.drag;
    this.drag = null;
    this.view.overlay.box = null;
    if (d.active) {
      this.boxSelect(d.x0, d.y0, p.x, p.y, e.shiftKey);
      return;
    }
    this.click(p.x, p.y, e.shiftKey, e.ctrlKey || e.metaKey);
  }

  private boxSelect(x0: number, y0: number, x1: number, y1: number, add: boolean): void {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    const inside = this.state.units.filter((u) => {
      if (u.side !== 'def' || u.state === 'dead') return false;
      const v = this.view.screenOf(u, 1);
      return v.x >= minX && v.x <= maxX && v.y >= minY && v.y <= maxY;
    });
    if (!inside.length) return;
    // Soldiers win over villagers (classic RTS behaviour).
    const army = inside.filter((u) => u.cls !== 'villager');
    const pick = army.length ? army : inside;
    if (!add) this.clearSelection();
    this.sel.structure = null;
    this.sel.enemy = null;
    for (const u of pick) this.sel.units.add(u.id);
    this.hudTimer = 0;
  }

  private click(x: number, y: number, add: boolean, sameType: boolean): void {
    const s = this.state;
    const u = this.view.pickUnit(s, x, y);
    if (u) {
      const now = performance.now();
      const dbl = now - this.lastClick.t < 320 && this.lastClick.id === u.id;
      this.lastClick = { t: now, id: u.id };
      if (u.side === 'att') {
        this.clearSelection();
        this.sel.enemy = u.id;
      } else if (dbl || sameType) {
        // All of this type on screen.
        if (!add) this.clearSelection();
        for (const o of s.units) if (o.side === 'def' && o.type === u.type && o.state !== 'dead' && this.view.cam.visible(o.x * TILE, 0, o.y * TILE, 0)) this.sel.units.add(o.id);
      } else if (add) {
        this.sel.structure = null;
        this.sel.enemy = null;
        if (this.sel.units.has(u.id)) this.sel.units.delete(u.id);
        else this.sel.units.add(u.id);
      } else {
        this.clearSelection();
        this.sel.units.add(u.id);
      }
      this.hudTimer = 0;
      return;
    }
    const b = this.view.pickStructure(s, x, y);
    this.clearSelection();
    if (b) this.sel.structure = b.id;
    this.hudTimer = 0;
  }

  private rightClick(x: number, y: number, shift: boolean): void {
    const s = this.state;
    const units = this.ownUnits();
    const tile = this.view.tileAt(x, y);
    if (this.sel.structure && !units.length) {
      const b = aliveStructure(s, this.sel.structure);
      if (b && STRUCTURES[b.type].trains) {
        this.send({ kind: 'rally', structure: b.id, x: tile.x, y: tile.y });
        this.notify('Rally point set.');
      }
      return;
    }
    if (!units.length) return;
    const ids = units.map((u) => u.id);
    const villagers = units.filter((u) => u.cls === 'villager').map((u) => u.id);
    const enemy = this.view.pickUnit(s, x, y);
    if (enemy && enemy.side === 'att') {
      this.send({ kind: 'attack', units: ids, target: enemy.id, targetKind: 'unit' });
      return;
    }
    // Villagers: resources, farms, repairs.
    if (villagers.length) {
      const farm = s.sites.find((site) => site.amount > 0 && site.type === 'farm' && siteDistance(site, tile.x, tile.y) < 1.1);
      const site = farm ?? this.view.pickSite(s, x, y);
      if (site) {
        this.send({ kind: 'gather', units: villagers, site: site.id });
        const rest = ids.filter((id) => !villagers.includes(id));
        if (rest.length) this.send({ kind: 'move', units: rest, x: tile.x, y: tile.y });
        return;
      }
      const b = this.view.pickStructure(s, x, y);
      if (b && b.type !== 'farm' && (b.hp < b.maxHp || b.built < 1)) {
        this.send({ kind: 'repair', units: villagers, structure: b.id });
        return;
      }
    }
    void shift;
    this.send({ kind: 'move', units: ids, x: tile.x, y: tile.y });
  }

  private ghostAt(): { x: number; y: number } | null {
    if (!this.placing || !this.mouse.inside) return null;
    const def = STRUCTURES[this.placing];
    const t = this.view.tileAt(this.mouse.x, this.mouse.y);
    return { x: Math.round(t.x - def.size[0] / 2), y: Math.round(t.y - def.size[1] / 2) };
  }

  private updateGhost(): void {
    const at = this.ghostAt();
    if (!at || !this.placing) {
      this.view.setGhost(null, this.state);
      return;
    }
    const ok = placeError(this.state, this.placing, at.x, at.y) === null;
    this.view.setGhost({ type: this.placing, x: at.x, y: at.y, ok }, this.state);
  }

  private place(_x: number, _y: number, keep: boolean): void {
    const at = this.ghostAt();
    if (!at || !this.placing) return;
    const err = placeError(this.state, this.placing, at.x, at.y);
    if (err) {
      this.notify(err, 'warn');
      audio.play('uiBack', { bus: 'ui', gain: 0.5 });
      return;
    }
    this.send({ kind: 'place', structure: this.placing, x: at.x, y: at.y });
    audio.play('uiClick', { bus: 'ui', gain: 0.6, rate: 0.8 });
    if (!keep) this.placing = null;
  }

  private keyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    this.keys.add(e.key);
    const k = e.key.toLowerCase();
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape') {
      if (this.placing || this.repairMode) {
        this.placing = null;
        this.repairMode = false;
      } else this.clearSelection();
      return;
    }
    if (e.key === 'Pause' || e.key === 'F3') {
      this.setPaused(!this.paused);
      return;
    }
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit) {
      const n = Number(digit[1]);
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        this.groups.set(n, [...this.sel.units]);
        this.notify(`Group ${n} set.`);
      } else this.selectGroup(n);
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.sel.structure && this.sel.structure !== this.state.tcId) this.activate({ kind: 'sell', structure: this.sel.structure });
      return;
    }
    if (e.key === 'Enter') {
      this.send({ kind: 'ready' });
      return;
    }
    if (k === 'h' && !e.ctrlKey) {
      const tc = aliveStructure(this.state, this.state.tcId);
      if (tc) {
        this.clearSelection();
        this.sel.structure = tc.id;
        this.view.cam.lookAt((tc.x + 1.5) * TILE, (tc.y + 1.5) * TILE);
      }
      return;
    }
    if (e.key === '.') {
      this.selectIdleVillager();
      return;
    }
    if (e.key === '+' || e.key === '=') this.view.cam.zoomBy(-1);
    if (e.key === '-') this.view.cam.zoomBy(1);
    const i = (GRID_KEYS as readonly string[]).indexOf(k);
    if (i >= 0 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const slot = this.hud.slots.find((x) => x.index === i);
      if (slot && !slot.disabled) this.activate(slot.action);
      else if (slot?.disabled) audio.play('uiBack', { bus: 'ui', gain: 0.4 });
    }
  }

  // ---------- HUD ----------

  private portraitFor(u: Unit): string | null {
    const key = `${u.type}:${u.side}`;
    let p = this.portraits.get(key);
    if (!p) {
      try {
        p = this.view.portrait(u);
        this.portraits.set(key, p);
      } catch {
        return null;
      }
    }
    return p;
  }

  private selectionInfo(): SelectionInfo {
    const s = this.state;
    const units = this.ownUnits();
    if (units.length === 1 || (this.sel.enemy && !units.length)) {
      const u = units[0] ?? aliveUnit(s, this.sel.enemy!)!;
      const def = UNITS[u.type];
      const st = unitStats(s, u.side, u.type);
      const stats = [
        { label: 'Attack', value: `${Math.round(st.attack * 10) / 10} ${st.damageType}` },
        { label: 'Armour', value: `${st.meleeArmor}/${st.pierceArmor}` },
      ];
      if (st.range > 0) stats.push({ label: 'Range', value: String(st.range) });
      if (u.cls === 'villager' && u.carrying > 0) stats.push({ label: 'Carrying', value: `${Math.floor(u.carrying)} ${u.carryType}` });
      if (u.side === 'def' && u.cls !== 'villager') stats.push({ label: 'Stance', value: u.stance === 'ground' ? 'stand ground' : u.stance });
      const job = u.cls === 'villager' ? (u.job?.kind === 'repair' ? 'Repairing' : u.job ? `Gathering ${u.carryType ?? ''}`.trim() : 'Idle') : '';
      return {
        ...NO_SELECTION,
        kind: u.side === 'att' ? 'enemy' : 'units',
        title: def.name,
        subtitle: u.side === 'att' ? `Enemy · ${CIVS[s.att.civ!].name}` : job || def.class,
        portrait: this.portraitFor(u),
        icon: u.type,
        hp: u.hp,
        maxHp: u.maxHp,
        stats,
      };
    }
    if (units.length > 1) {
      return {
        ...NO_SELECTION,
        kind: 'units',
        title: `${units.length} units`,
        group: units.slice(0, 30).map((u) => ({ id: u.id, type: u.type, hp: u.hp / u.maxHp, icon: u.type })),
      };
    }
    if (this.sel.structure) {
      const b = aliveStructure(s, this.sel.structure);
      if (!b) return NO_SELECTION;
      const def = STRUCTURES[b.type];
      const st = structureStats(s, b.type);
      const stats: SelectionInfo['stats'] = [{ label: 'Armour', value: `${st.meleeArmor}/${st.pierceArmor}` }];
      if (st.attack > 0) {
        stats.unshift({ label: 'Attack', value: `${Math.round(st.attack * 10) / 10} ${def.attack!.type}` });
        stats.push({ label: 'Range', value: String(Math.round(st.range * 10) / 10) });
      }
      if (def.kind === 'farm') {
        const site = s.sites.find((x) => x.structure === b.id);
        stats.push({ label: 'Food left', value: String(Math.floor(site?.amount ?? 0)) });
      }
      let progress: SelectionInfo['progress'] = null;
      if (b.built < 1) progress = { label: 'Building', value: b.built };
      else if (b.upgrading) progress = { label: `Upgrading to ${STRUCTURES[b.upgrading.to].name}`, value: b.upgrading.progress / b.upgrading.time };
      else if (b.research) progress = { label: 'Researching', value: b.research.progress / b.research.time };
      else if (b.id === s.tcId && s.ageUp) progress = { label: `Advancing to ${AGES[s.ageUp.to]!.name}`, value: s.ageUp.progress / s.ageUp.time };
      return {
        ...NO_SELECTION,
        kind: 'structure',
        id: b.id,
        title: def.name,
        subtitle: def.blurb,
        icon: b.type,
        hp: b.hp,
        maxHp: b.maxHp,
        stats,
        queue: b.queue.map((q) => ({ icon: q.unit, progress: q.progress / q.time })),
        progress,
      };
    }
    return NO_SELECTION;
  }

  private updateHud(): void {
    const s = this.state;
    const h = this.hud;
    h.phase = s.phase;
    h.wave = s.wave;
    h.timer = Math.max(0, s.phaseTimer);
    h.resources = { food: Math.floor(s.resources.food), wood: Math.floor(s.resources.wood), gold: Math.floor(s.resources.gold), stone: Math.floor(s.resources.stone) };
    h.army = armyPop(s);
    h.popCap = popCap(s);
    h.villagers = villagerCount(s);
    h.idleVillagers = s.units.filter((u) => u.side === 'def' && u.cls === 'villager' && u.state === 'idle' && !u.job && u.state !== ('dead' as string)).length;
    h.age = AGES[s.def.age]!.name;
    h.ageIndex = s.def.age;
    h.ageUp = s.ageUp ? { name: AGES[s.ageUp.to]!.name, progress: s.ageUp.progress / s.ageUp.time } : null;
    h.defCiv = s.def.civ;
    h.attAge = AGES[s.att.age]!.name;
    h.attackersLeft = s.units.filter((u) => u.side === 'att' && u.state !== 'dead').length + s.spawnQueue.length;
    h.report =
      s.phase === 'build' && s.plan
        ? s.plan.report.map((r) => ({
            lane: s.map.lanes[r.lane]!.name,
            classes: CLASS_ORDER.filter((c) => r.classes[c]).map((c) => [c, r.classes[c]!] as [UnitClass, string]),
          }))
        : [];
    const units = this.ownUnits();
    h.slots = commandSlots(s, {
      units: units.map((u) => ({ id: u.id, villager: u.cls === 'villager', stance: u.stance })),
      structure: units.length ? null : this.sel.structure,
    });
    h.selection = this.selectionInfo();
    h.placing = this.placing;
    h.repairMode = this.repairMode;
    h.tick = s.tick;
    h.stats = { ...s.stats };
    const tc = s.structures.find((b) => b.id === s.tcId);
    h.tcHp = tc && !tc.destroyed ? tc.hp : 0;
    h.tcMaxHp = tc?.maxHp ?? 1;
  }

  // ---------- Minimap ----------

  /** Draws the minimap as a diamond (the map seen from the game camera). */
  drawMinimap(ctx: CanvasRenderingContext2D, size: number): void {
    const s = this.state;
    const [w, h] = s.map.size;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    // Tile (x, y) → diamond: rotate 45°, squash vertically 2:1-ish to match the view.
    const k = size / (w + h);
    const to = (x: number, y: number): [number, number] => [(x - y) * k + size / 2, (x + y) * k * 0.5 + size / 4];
    if (!this.miniBase || this.miniBase.width !== size || this.miniVersion !== this.state.gridVersion) {
      this.miniBase = this.paintMinimapBase(size, to);
      this.miniVersion = this.state.gridVersion;
    }
    ctx.drawImage(this.miniBase, 0, 0);
    this.drawMinimapLive(ctx, size, k, to);
    ctx.restore();
  }

  private miniBase: HTMLCanvasElement | null = null;
  private miniVersion = -1;

  private paintMinimapBase(size: number, to: (x: number, y: number) => [number, number]): HTMLCanvasElement {
    const s = this.state;
    const [w, h] = s.map.size;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    const colors: Record<string, string> = { g: '#6d8a3c', G: '#3f5e2a', d: '#8e7550', r: '#a68f63', s: '#c9b183', w: '#3c6c86', o: '#6b8e98', f: '#8a6a40' };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        ctx.fillStyle = colors[s.map.terrain[y]![x]!] ?? '#555';
        const [a, b] = to(x, y);
        ctx.beginPath();
        ctx.moveTo(a, b);
        const [c1, d1] = to(x + 1, y);
        const [c2, d2] = to(x + 1, y + 1);
        const [c3, d3] = to(x, y + 1);
        ctx.lineTo(c1, d1);
        ctx.lineTo(c2, d2);
        ctx.lineTo(c3, d3);
        ctx.closePath();
        ctx.fill();
      }
    }
    for (const d of s.map.decor) {
      // Felled trees leave the map.
      if (!d.blocking || s.grid.staticBlock[Math.floor(d.y) * s.grid.w + Math.floor(d.x)] === 0) continue;
      const [a, b] = to(d.x, d.y);
      ctx.fillStyle = '#2b4420';
      ctx.fillRect(a - 1, b - 0.5, 2, 1.5);
    }
    return c;
  }

  private drawMinimapLive(ctx: CanvasRenderingContext2D, size: number, k: number, to: (x: number, y: number) => [number, number]): void {
    const s = this.state;
    void size;
    for (const site of s.sites) {
      if (site.amount <= 0 || site.decor !== undefined) continue;
      const [a, b] = to(site.x + 0.5, site.y + 0.5);
      ctx.fillStyle = site.resource === 'gold' ? '#f1c232' : site.resource === 'stone' ? '#c9c4b8' : site.resource === 'food' ? '#c0364a' : '#7a5a32';
      ctx.fillRect(a - 2, b - 1.5, 4, 3);
    }
    for (const b of s.structures) {
      if (b.destroyed) continue;
      const [a, c] = to(b.x + b.w / 2, b.y + b.h / 2);
      const sz = Math.max(3, b.w * k * 1.4);
      ctx.fillStyle = '#4f86c0';
      ctx.strokeStyle = '#0d1a28';
      ctx.fillRect(a - sz / 2, c - sz / 3, sz, (sz * 2) / 3);
      ctx.strokeRect(a - sz / 2, c - sz / 3, sz, (sz * 2) / 3);
    }
    for (const u of s.units) {
      if (u.state === 'dead') continue;
      const [a, b] = to(u.x, u.y);
      ctx.fillStyle = u.side === 'def' ? '#7fb6ff' : '#ff5a3c';
      ctx.fillRect(a - 1, b - 1, 2.5, 2.5);
    }
    // The camera's view.
    const cam = this.view.cam;
    const { w: vw, h: vh } = cam.size;
    const corners = [
      [0, 0],
      [vw, 0],
      [vw, vh],
      [0, vh],
    ].map(([x, y]) => {
      const g = cam.groundAt(x!, y!);
      return to(g.x / TILE, g.z / TILE);
    });
    ctx.strokeStyle = 'rgba(255,248,220,0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    corners.forEach(([a, b], i) => (i === 0 ? ctx.moveTo(a, b) : ctx.lineTo(a, b)));
    ctx.closePath();
    ctx.stroke();
  }

  /** Minimap click: left looks there, right sends the selection there. `nx, ny` in 0..1 of the canvas. */
  minimapClick(nx: number, ny: number, size: number, right: boolean): void {
    const s = this.state;
    const [w, h] = s.map.size;
    const k = size / (w + h);
    const px = nx * size - size / 2;
    const py = (ny * size - size / 4) / 0.5;
    // Invert: px = (x - y) k, py = (x + y) k
    const x = (px / k + py / k) / 2;
    const y = (py / k - px / k) / 2;
    if (right) {
      const ids = this.ownUnits().map((u) => u.id);
      if (ids.length) this.send({ kind: 'move', units: ids, x, y });
    } else {
      this.view.cam.lookAt(x * TILE, y * TILE);
    }
  }

  /** Text for a slot's tooltip cost line. */
  static costText = costText;

  /** For the debug overlay and tests. */
  debugInfo(): Record<string, unknown> {
    const s = this.state;
    return {
      tick: s.tick,
      phase: s.phase,
      wave: s.wave,
      units: s.units.length,
      attackers: s.units.filter((u) => u.side === 'att' && u.state !== 'dead').length,
      structures: s.structures.length,
      projectiles: s.projectiles.length,
    };
  }

  /** Distance helper exposed for UI code (resource hover etc.). */
  static distToStructure(b: Structure, x: number, y: number): number {
    return distToStructure(b, x, y);
  }

  /** Stance for UI. */
  static stances: Stance[] = ['aggressive', 'defensive', 'ground'];
}
