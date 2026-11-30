import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/** The simulation stays pure (Heerschar rule): no Three, Vue or DOM, no wall clock, no Math.random. */
const SIM = join(__dirname, '../../src/sim');
const FORBIDDEN = [/from ['"]three/, /from ['"]vue/, /Math\.random/, /Date\.now/, /performance\.now/, /\bwindow\./, /\bdocument\./, /from ['"]\.\.\/(view|ui|input|audio)\//];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : f.endsWith('.ts') ? [p] : [];
  });
}

describe('sim purity', () => {
  for (const file of files(SIM)) {
    const name = relative(SIM, file);
    it(`${name} uses no rendering, DOM or non-deterministic APIs`, () => {
      const src = readFileSync(file, 'utf8');
      for (const re of FORBIDDEN) expect(src, `${name} matches ${re}`).not.toMatch(re);
    });
  }
});
