import { audio } from './engine';
import { music } from './music';

/** A click on any enabled button, and music resuming once audio unlocks (after Heerschar's uiSound.ts). */
export function installUiSound(): void {
  window.addEventListener(
    'click',
    (e) => {
      const button = (e.target as Element | null)?.closest?.('button');
      if (button && !button.disabled) audio.play('uiClick', { bus: 'ui', gain: 0.6, spread: 0.08 });
    },
    true,
  );
  audio.onUnlock(() => music.resume());
}
