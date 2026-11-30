import type { GameEvent, GameState } from '../sim/types';
import { audio } from './engine';
import { music } from './music';

/**
 * Game events → Heerschar's sound effects (plan §11). Busy sounds are throttled per frame so a
 * wave of arrows does not turn into noise.
 */
const lastPlayed = new Map<string, number>();

function play(name: string, gain: number, minGap = 0.05, rate = 1): void {
  const now = performance.now() / 1000;
  if (now - (lastPlayed.get(name) ?? -1) < minGap) return;
  lastPlayed.set(name, now);
  audio.play(name, { gain, rate });
}

export function playEvents(s: GameState, events: readonly GameEvent[], onScreen: (x: number, y: number) => boolean): void {
  for (const e of events) {
    switch (e.kind) {
      case 'shot':
        if (e.projectile === 'cannonball') play('explosion', 0.5, 0.2, 1.3);
        else if (e.projectile === 'stone') play('slam', 0.35, 0.2, 1.2);
        else if (e.projectile === 'bolt') play('crossbow', 0.35, 0.12, 0.8);
        else if (onScreen(e.x, e.y)) play('crossbow', 0.18, 0.1, 1.15);
        break;
      case 'hit':
        if (!onScreen(e.x, e.y)) break;
        if (e.targetKind === 'structure') play('hitHeavy', 0.3, 0.15, 0.8);
        else if (e.damageType === 'pierce') play('hitArrow', 0.25, 0.06);
        else if (e.damageType === 'melee') play('hitBlade', 0.3, 0.07);
        break;
      case 'splash':
        play('explosion', 0.35, 0.2, 1.4);
        break;
      case 'death':
        if (onScreen(e.x, e.y)) play('fall', 0.4, 0.1);
        break;
      case 'destroyed':
        if (e.type !== 'farm') play('slam', 0.8, 0.3, 0.7);
        break;
      case 'built':
        play('lock', 0.4, 0.3);
        break;
      case 'trained':
        play('uiClick', 0.4, 0.2, 0.8);
        break;
      case 'researched':
        play('ward', 0.4, 0.3);
        break;
      case 'ageReached':
        if (e.side === 'def') play('rally', 0.9, 1);
        else play('drum', 0.6, 1, 0.7);
        break;
      case 'waveStart':
        play('rally', 0.8, 1, 0.75);
        play('drum', 0.9, 0.1);
        music.play('wave');
        break;
      case 'waveCleared':
        play('bell', 0.7, 1);
        music.play('build');
        break;
      case 'tcAttacked':
        play('bell', 0.6, 8, 0.8);
        break;
      case 'bounty':
        play('uiCoins', 0.18, 0.25, 1.3);
        break;
      case 'won':
        music.sting('victory');
        break;
      case 'lost':
        music.sting('defeat');
        break;
      default:
        break;
    }
  }
  void s;
}
