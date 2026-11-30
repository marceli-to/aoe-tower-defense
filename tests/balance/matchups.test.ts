import { describe, expect, it } from 'vitest';
import { MAPS } from '../../src/data/maps';
import { CIV_IDS } from '../../src/data/progression';
import type { Difficulty } from '../../src/data/types';
import { runGame } from '../../src/sim/headless';

/**
 * Balance harness (plan §13 milestone 12, Heerschar style): seeded headless games for every civ
 * matchup, the defender played by the scripted bot. Run with `npm run balance`; set RUNS for more seeds.
 */
const RUNS = Number(process.env['RUNS'] ?? 2);
const DIFF = (process.env['DIFF'] ?? 'standard') as Difficulty;

describe(`civ matchups (${DIFF}, ${RUNS} seeds)`, () => {
  it('reports how far the scripted defender gets', { timeout: 600_000 }, () => {
    const rows: string[] = [];
    let wins = 0;
    let games = 0;
    for (const att of CIV_IDS) {
      for (const def of CIV_IDS) {
        const res = [];
        for (let seed = 1; seed <= RUNS; seed++) {
          const r = runGame({ seed, map: MAPS['two-rivers']!, difficulty: DIFF, attackerCiv: att, defenderCiv: def }, 5000);
          res.push(r.won ? 'W' : `${r.wave}`);
          if (r.won) wins++;
          games++;
        }
        rows.push(`${att.padEnd(8)} → ${def.padEnd(8)} ${res.join(' ')}`);
      }
    }
    console.log(rows.join('\n') + `\nwins ${wins}/${games}`);
    expect(games).toBe(CIV_IDS.length * CIV_IDS.length * RUNS);
  });
});
