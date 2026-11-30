import { applyCommand, type Command } from './commands';
import { separate } from './movement';
import { updateProjectiles } from './projectiles';
import { buildIndex } from './spatial';
import { updateStructures } from './structures';
import type { GameState } from './types';
import { updateUnits } from './units';
import { updateAgeUp, updateWaves } from './waves';

/**
 * One simulation tick: apply the player's commands, then advance everything by `dt`. Pure: no
 * rendering, DOM or wall-clock time; all randomness through the state's seeded RNG.
 * `state.events` holds what happened during this tick (for the view and audio).
 */
export function step(s: GameState, commands: readonly Command[], dt: number): void {
  s.events = [];
  for (const c of commands) applyCommand(s, c);
  if (s.phase === 'draft' || s.phase === 'won' || s.phase === 'lost') {
    // Corpses, projectiles and construction still settle after the end; nothing else moves.
    if (s.phase !== 'draft') {
      for (const u of s.units) {
        u.px = u.x;
        u.py = u.y;
        if (u.state === 'dead') u.deadFor += dt;
      }
    }
    return;
  }
  s.tick++;
  s.time += dt;
  updateWaves(s, dt);
  updateAgeUp(s, dt);
  const idx = buildIndex(s);
  updateUnits(s, idx, dt);
  separate(s, idx, dt);
  updateStructures(s, idx, dt);
  updateProjectiles(s, idx, dt);
}
