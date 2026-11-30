import { BALANCE } from '../data/balance';
import { BOT_TECHS_BY_AGE } from '../data/progression';
import type { AgeIndex } from '../data/types';
import { seedState } from '../core/rng';
import { buildGrid } from './map';
import { addStructure } from './structures';
import type { GameSetup, GameState } from './types';
import { spawnUnit } from './units';
import { botAgeFor, enterBuild } from './waves';

/** A fresh game from its setup. Same setup + same commands = same game (plan §8). */
export function createGame(setup: GameSetup): GameState {
  const map = setup.map;
  const s: GameState = {
    rngState: seedState(setup.seed),
    setup,
    map,
    grid: buildGrid(map),
    gridVersion: 0,
    time: 0,
    tick: 0,
    phase: 'draft',
    phaseTimer: 0,
    wave: 0,
    plan: null,
    spawnQueue: [],
    waveTime: 0,
    resources: { ...map.startResources },
    def: { civ: null, age: 0, techs: [] },
    att: { civ: setup.attackerCiv, age: 0, techs: [] },
    ageUp: null,
    units: [],
    structures: [],
    sites: [],
    projectiles: [],
    nextId: 1,
    events: [],
    stats: { kills: 0, lost: 0, gathered: { food: 0, wood: 0, gold: 0, stone: 0 }, structuresBuilt: 0, structuresLost: 0 },
    cache: { units: new Map(), structures: new Map() },
    tcId: 0,
  };
  for (const r of map.resources) {
    s.sites.push({ id: s.nextId++, type: r.type, resource: r.type === 'berries' ? 'food' : r.type, x: r.x, y: r.y, amount: r.amount, structure: 0 });
  }
  // Every standing tree is wood.
  map.decor.forEach((d, i) => {
    if (!d.blocking || (d.type !== 'oak' && d.type !== 'pine' && d.type !== 'birch')) return;
    s.sites.push({ id: s.nextId++, type: 'wood', resource: 'wood', x: Math.floor(d.x), y: Math.floor(d.y), amount: BALANCE.treeWood, structure: 0, decor: i });
  });
  const tc = addStructure(s, 'town_center', map.townCenter.x, map.townCenter.y, 1, {});
  s.tcId = tc.id;
  // Starting villagers stand in a ring in front of the Town Center.
  const cx = tc.x + tc.w / 2;
  const cy = tc.y + tc.h / 2;
  for (let i = 0; i < BALANCE.startVillagers; i++) {
    const a = Math.PI * 1.25 + (i - (BALANCE.startVillagers - 1) / 2) * 0.35;
    spawnUnit(s, 'villager', 'def', cx + Math.cos(a) * 2.4, cy + Math.sin(a) * 2.4);
  }
  // Debug start at a later wave: matching ages and a resource boost.
  if (setup.startWave && setup.startWave > 1) {
    s.wave = setup.startWave - 1;
    const age = Math.min(3, botAgeFor(setup.startWave)) as AgeIndex;
    s.def.age = age;
    s.att.age = age;
    s.att.techs = BOT_TECHS_BY_AGE.slice(1, age + 1).flat();
    for (const k of ['food', 'wood', 'gold', 'stone'] as const) s.resources[k] += 400 * setup.startWave;
  }
  if (setup.defenderCiv) {
    s.def.civ = setup.defenderCiv;
    enterBuild(s, setup.startWave ? BALANCE.buildTime : BALANCE.firstBuildTime);
  }
  s.events = [];
  return s;
}
