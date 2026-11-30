import type { UnitId } from '../../data/types';
import { finalUnitPath } from './library';

/**
 * Which model each unit uses. Final art (`models/units/unit_<id>.glb`, prompt.md §1) wins when the
 * file exists; until then Heerschar's game-pack-generator figures stand in. Placeholders share
 * the gpg rig and its clips (idle, walk, run, attack, die, hit, interact).
 */
export type Mount = 'horse' | 'ram' | null;

export interface UnitLook {
  /** Character GLB (null for the ram, which is built in code). */
  model: string | null;
  weapons: { path: string; bone: 'handslot.r' | 'handslot.l' }[];
  /** Standing height in metres the model is scaled to. */
  height: number;
  mount: Mount;
  /** Final art: the GLB carries its own weapons and clip names (prompt.md §1.2). */
  final: boolean;
}

const GPG = 'models/placeholder/gpg/';
const CH = {
  farmer: `${GPG}character-farmer.glb`,
  villager: `${GPG}character-villager.glb`,
  knight: `${GPG}character-knight-lowpoly.glb`,
  shield: `${GPG}character-shieldbearer.glb`,
  berserker: `${GPG}character-berserker.glb`,
  archer: `${GPG}character-archer.glb`,
  rogue: `${GPG}character-rogue.glb`,
  paladin: `${GPG}character-paladin.glb`,
};
const W = {
  sword: `${GPG}prop-sword-knight.glb`,
  roundShield: `${GPG}prop-shield-round-knight.glb`,
  shortSword: `${GPG}prop-sword-shieldbearer.glb`,
  towerShield: `${GPG}prop-shield-tower.glb`,
  axeR: `${GPG}prop-axe-berserker-r.glb`,
  axeL: `${GPG}prop-axe-berserker-l.glb`,
  crossbow: `${GPG}prop-crossbow.glb`,
};

const R = 'handslot.r' as const;
const L = 'handslot.l' as const;

/**
 * The lowpoly roster (art/ROSTER-LOWPOLY.md): one body per line, upgrades shown by gear.
 * Stand-ins until the generator delivers them: spear, pike and javelin → short sword;
 * short bow and longbow → crossbow; the horse and the ram are built in code.
 */
const PLACEHOLDER: Record<UnitId, Omit<UnitLook, 'final'>> = {
  villager: { model: CH.farmer, weapons: [], height: 1.7, mount: null },
  militia: { model: CH.knight, weapons: [{ path: W.shortSword, bone: R }], height: 1.75, mount: null },
  man_at_arms: { model: CH.knight, weapons: [{ path: W.sword, bone: R }, { path: W.roundShield, bone: L }], height: 1.8, mount: null },
  long_swordsman: { model: CH.shield, weapons: [{ path: W.shortSword, bone: R }, { path: W.towerShield, bone: L }], height: 1.85, mount: null },
  spearman: { model: CH.knight, weapons: [{ path: W.shortSword, bone: R }], height: 1.8, mount: null },
  pikeman: { model: CH.shield, weapons: [{ path: W.shortSword, bone: R }], height: 1.85, mount: null },
  skirmisher: { model: CH.rogue, weapons: [{ path: W.shortSword, bone: R }], height: 1.75, mount: null },
  archer: { model: CH.archer, weapons: [{ path: W.crossbow, bone: R }], height: 1.75, mount: null },
  crossbowman: { model: CH.archer, weapons: [{ path: W.crossbow, bone: R }], height: 1.8, mount: null },
  scout: { model: CH.rogue, weapons: [{ path: W.shortSword, bone: R }], height: 1.7, mount: 'horse' },
  light_cavalry: { model: CH.knight, weapons: [{ path: W.sword, bone: R }], height: 1.7, mount: 'horse' },
  knight: { model: CH.paladin, weapons: [{ path: W.sword, bone: R }, { path: W.roundShield, bone: L }], height: 1.75, mount: 'horse' },
  battering_ram: { model: null, weapons: [], height: 2.5, mount: 'ram' },
  longbowman: { model: CH.archer, weapons: [{ path: W.crossbow, bone: R }], height: 1.85, mount: null },
  throwing_axeman: { model: CH.berserker, weapons: [{ path: W.axeR, bone: R }, { path: W.axeL, bone: L }], height: 1.8, mount: null },
  mangudai: { model: CH.archer, weapons: [{ path: W.crossbow, bone: R }], height: 1.7, mount: 'horse' },
  teutonic_knight: { model: CH.paladin, weapons: [{ path: W.sword, bone: R }, { path: W.towerShield, bone: L }], height: 2.0, mount: null },
};

const RIDERS: readonly UnitId[] = ['scout', 'light_cavalry', 'knight', 'mangudai'];

/** `uid` picks a variant where a line has two bodies (villagers: odd ids are women). */
export function unitLook(id: UnitId, uid = 0): UnitLook {
  const p = id === 'villager' && uid % 2 === 1 ? { ...PLACEHOLDER.villager, model: CH.villager, height: 1.65 } : PLACEHOLDER[id];
  const final = finalUnitPath(id);
  if (final) return { model: final, weapons: [], height: p.height, mount: RIDERS.includes(id) ? 'horse' : null, final: true };
  return { ...p, final: false };
}

/** Every GLB the units need (to preload). */
export function unitModelPaths(): string[] {
  const out = new Set<string>();
  for (const id of Object.keys(PLACEHOLDER) as UnitId[]) {
    const l = unitLook(id);
    if (l.model) out.add(l.model);
    for (const w of l.weapons) out.add(w.path);
  }
  out.add(CH.villager);
  const horse = 'models/units/unit_horse.glb';
  if (finalUnitPath('horse')) out.add(horse);
  return [...out];
}

/** Clip names by purpose; the first one the GLB has is played (final names first, then placeholder). */
export const CLIP_NAMES = {
  idle: ['idle', 'Idle'],
  walk: ['walk', 'Walking_A'],
  run: ['run', 'Running_A', 'walk'],
  die: ['die', 'Death_A'],
  melee: ['attack_melee', 'attack', '1H_Melee_Attack_Chop'],
  bow: ['attack_bow', 'attack_crossbow', 'attack', '2H_Ranged_Shoot'],
  crossbow: ['attack_crossbow', 'attack_bow', 'attack'],
  throw: ['attack_throw', 'attack_melee', 'attack'],
  chop: ['chop', 'interact', 'attack'],
  mine: ['mine', 'interact', 'attack'],
  forage: ['forage', 'interact'],
  build: ['build', 'interact', 'attack'],
  carry: ['carry_walk', 'walk'],
  rideIdle: ['ride_idle', 'idle'],
  rideAttack: ['ride_attack', 'attack'],
} as const;

export type ClipPurpose = keyof typeof CLIP_NAMES;
