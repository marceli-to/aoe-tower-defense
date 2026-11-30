import { describe, expect, it } from 'vitest';
import { MAPS } from '../../src/data/maps';
import { runGame } from '../../src/sim/headless';

describe('headless game', () => {
  it('runs and is deterministic for a seed', () => {
    const setup = { seed: 7, map: MAPS['two-rivers']!, difficulty: 'standard' as const, attackerCiv: 'franks' as const, defenderCiv: 'britons' as const };
    const a = runGame(setup, 600);
    const b = runGame(setup, 600);
    expect(a.wave).toBeGreaterThan(2);
    expect(a.kills).toBeGreaterThan(5);
    expect({ wave: a.wave, tcHp: a.tcHp, kills: a.kills, rng: a.state.rngState }).toEqual({ wave: b.wave, tcHp: b.tcHp, kills: b.kills, rng: b.state.rngState });
  });
});
