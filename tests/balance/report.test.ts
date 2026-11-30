import { describe, it } from 'vitest';
import { MAPS } from '../../src/data/maps';
import { CIV_IDS } from '../../src/data/progression';
import { defenderBotCommands } from '../../src/sim/defenderBot';
import { createGame } from '../../src/sim/state';
import { step } from '../../src/sim/step';
import { STRUCTURES } from '../../src/data/structures';
import type { CivId } from '../../src/data/types';

/** Prints a wave-by-wave log of one bot game (run with `npm run balance`). */
describe('balance report', () => {
  it('logs one game', () => {
    const att = (process.env['ATT'] as CivId) ?? CIV_IDS[1]!;
    const def = (process.env['DEF'] as CivId) ?? CIV_IDS[0]!;
    const s = createGame({ seed: Number(process.env['SEED'] ?? 3), map: MAPS['two-rivers']!, difficulty: (process.env['DIFF'] as 'standard') ?? 'standard', attackerCiv: att, defenderCiv: def });
    let lastWave = -1;
    const lines: string[] = [];
    while (s.phase !== 'won' && s.phase !== 'lost' && s.time < 4000) {
      step(s, defenderBotCommands(s), 1 / 20);
      if (s.wave !== lastWave && s.phase === 'wave') {
        lastWave = s.wave;
        const tc = s.structures.find((b) => b.id === s.tcId)!;
        const towers: Record<string, number> = {};
        for (const b of s.structures) if (!b.destroyed && STRUCTURES[b.type].kind !== 'tc') towers[b.type] = (towers[b.type] ?? 0) + 1;
        const comp: Record<string, number> = {};
        for (const p of s.plan!.units) comp[p.unit] = (comp[p.unit] ?? 0) + 1;
        const vills = s.units.filter((u) => u.side === 'def' && u.cls === 'villager' && u.state !== 'dead').length;
        lines.push(
          `w${s.wave} t=${s.time.toFixed(0)} age ${s.def.age}/${s.att.age} res ${Object.values(s.resources).map((v) => Math.floor(v)).join('/')} vills ${vills} tc ${Math.round(tc.hp)} kills ${s.stats.kills}\n   build ${JSON.stringify(towers)}\n   wave ${JSON.stringify(comp)}`,
        );
      }
    }
    const tc = s.structures.find((b) => b.id === s.tcId);
    lines.push(`END ${s.phase} wave ${s.wave} t=${s.time.toFixed(0)} tc ${tc ? Math.round(tc.hp) : 0} kills ${s.stats.kills} gathered ${JSON.stringify(s.stats.gathered)}`);
    console.log(lines.join('\n'));
  });
});
