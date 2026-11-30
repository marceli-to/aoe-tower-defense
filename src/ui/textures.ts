import { assetUrl, hasAsset } from '../view/manifest';

/**
 * UI textures from image generation (prompt.md §5) replace the CSS stand-ins when present:
 * `ui/textures/wood.png`, `stone.png`, `parchment.png`, `button.png`.
 */
export function applyUiTextures(): void {
  const root = document.documentElement.style;
  for (const name of ['wood', 'stone', 'parchment', 'button']) {
    const path = `ui/textures/${name}.png`;
    if (hasAsset(path)) root.setProperty(`--tex-${name}`, `url('${assetUrl(path)}')`);
  }
}

/** Command / resource icon (`ui/icons/<id>.png`), or null when there is none yet. */
export function iconUrl(id: string): string | null {
  const path = `ui/icons/${id}.png`;
  return hasAsset(path) ? assetUrl(path) : null;
}

/** Civ emblem (`ui/emblems/<civ>.png`), or null. */
export function emblemUrl(id: string): string | null {
  const path = `ui/emblems/${id}.png`;
  return hasAsset(path) ? assetUrl(path) : null;
}
