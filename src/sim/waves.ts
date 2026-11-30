import { BALANCE } from '../data/balance';
import { AGES, BOT_TECHS_BY_AGE } from '../data/progression';
import type { AgeIndex } from '../data/types';
import { planWave } from './attackerBot';
import { refreshStats } from './structures';
import type { GameState } from './types';
import { spawnAttacker } from './units';

/**
 * Phases (plan §1): build (30 s or until Ready) → wave (attackers walk the lanes) → build … until
 * wave 20 is cleared (won) or the Town Center falls (lost). The bot ages on a fixed schedule.
 */

/** The bot's age for the coming wave (plan §7: Feudal before wave 4, Castle before 9, Imperial before 14). */
export function botAgeFor(wave: number): AgeIndex {
  let age = 0;
  BALANCE.botAgeWaves.forEach((w, i) => {
    if (wave >= w) age = i + 1;
  });
  return age as AgeIndex;
}

/** Prepares the next build phase: bot ages up if due, and plans (and reports) the coming wave. */
export function enterBuild(s: GameState, time: number): void {
  s.phase = 'build';
  s.phaseTimer = time;
  const next = s.wave + 1;
  const age = botAgeFor(next);
  if (age > s.att.age) {
    s.att.age = age;
    s.att.techs = BOT_TECHS_BY_AGE.slice(1, age + 1).flat();
    refreshStats(s);
    s.events.push({ kind: 'ageReached', age, side: 'att' });
  }
  s.plan = planWave(s, next);
}

export function startWave(s: GameState): void {
  if (s.phase !== 'build') return;
  s.wave++;
  s.phase = 'wave';
  s.waveTime = 0;
  // The plan was made when the build phase began (the bot scouted the defence as it stood after
  // the last wave), so the scout report the player saw is what comes.
  const plan = s.plan?.wave === s.wave ? s.plan : planWave(s, s.wave);
  s.plan = plan;
  const perLane = new Map<number, number>();
  s.spawnQueue = plan.units.map((p) => {
    const i = perLane.get(p.lane) ?? 0;
    perLane.set(p.lane, i + 1);
    return { unit: p.unit, lane: p.lane, at: i * BALANCE.spawnInterval };
  });
  s.spawnQueue.sort((a, b) => a.at - b.at || a.lane - b.lane);
  s.events.push({ kind: 'waveStart', wave: s.wave });
}

export function updateWaves(s: GameState, dt: number): void {
  if (s.phase === 'build') {
    s.phaseTimer -= dt;
    if (s.phaseTimer <= 0) startWave(s);
    return;
  }
  if (s.phase !== 'wave') return;
  s.waveTime += dt;
  while (s.spawnQueue.length && s.spawnQueue[0]!.at <= s.waveTime) {
    const q = s.spawnQueue.shift()!;
    spawnAttacker(s, q.unit, q.lane);
  }
  if (s.spawnQueue.length) return;
  if (s.units.some((u) => u.side === 'att' && u.state !== 'dead')) return;
  s.events.push({ kind: 'waveCleared', wave: s.wave });
  if (s.wave >= BALANCE.waves) {
    s.phase = 'won';
    s.events.push({ kind: 'won' });
    return;
  }
  enterBuild(s, BALANCE.buildTime);
}

export function updateAgeUp(s: GameState, dt: number): void {
  const a = s.ageUp;
  if (!a) return;
  a.progress += dt;
  if (a.progress < a.time) return;
  s.ageUp = null;
  s.def.age = a.to;
  refreshStats(s);
  s.events.push({ kind: 'ageReached', age: a.to, side: 'def' });
  s.events.push({ kind: 'notice', text: `You have reached the ${AGES[a.to]!.name}.` });
}
