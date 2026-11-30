import { CIV_IDS } from '../data/progression';
import type { CivId, Difficulty } from '../data/types';

/** URL parameters (plan §10): `?seed= ?debug ?bot ?civ= ?att= ?wave= ?diff= ?map=`. */
const q = new URLSearchParams(location.search);

const civ = (v: string | null): CivId | null => (v && (CIV_IDS as string[]).includes(v) ? (v as CivId) : null);

export const PARAMS = {
  seed: q.has('seed') ? Number(q.get('seed')) >>> 0 : null,
  debug: q.has('debug'),
  bot: q.has('bot'),
  civ: civ(q.get('civ')),
  att: civ(q.get('att')),
  wave: q.has('wave') ? Math.max(1, Math.min(20, Number(q.get('wave')) | 0)) : null,
  difficulty: (['easy', 'standard', 'hard'].includes(q.get('diff') ?? '') ? q.get('diff') : null) as Difficulty | null,
  map: q.get('map'),
  /** Perf spike (plan §3): spawn this many animated attackers at once. */
  stress: q.has('stress') ? Math.max(1, Math.min(400, Number(q.get('stress')) | 0)) : 0,
  /** Perf spike / look check: only this unit type (e.g. `stressUnit=man_at_arms`). */
  stressUnit: q.get('stressUnit'),
  /** Debug: game speed multiplier. */
  speed: q.has('speed') ? Math.max(0.1, Math.min(16, Number(q.get('speed')) || 1)) : 1,
};
