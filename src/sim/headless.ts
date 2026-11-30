import { BALANCE } from '../data/balance';
import { defenderBotCommands } from './defenderBot';
import { createGame } from './state';
import { step } from './step';
import type { GameSetup, GameState } from './types';

export interface RunResult {
  won: boolean;
  wave: number;
  tcHp: number;
  time: number;
  kills: number;
  state: GameState;
}

/** Plays a whole game without a view, the defender driven by the scripted bot (balance harness, plan §13 milestone 12). */
export function runGame(setup: GameSetup, maxSeconds = 3600): RunResult {
  const s = createGame(setup);
  const dt = BALANCE.dt;
  while (s.phase !== 'won' && s.phase !== 'lost' && s.time < maxSeconds) {
    step(s, defenderBotCommands(s), dt);
    if (s.phase === 'draft') step(s, defenderBotCommands(s), dt);
  }
  const tc = s.structures.find((b) => b.id === s.tcId);
  return { won: s.phase === 'won', wave: s.wave, tcHp: tc && !tc.destroyed ? tc.hp : 0, time: s.time, kills: s.stats.kills, state: s };
}
