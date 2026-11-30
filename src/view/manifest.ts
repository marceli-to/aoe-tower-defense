import files from 'virtual:asset-manifest';

/**
 * Which final-art files exist (generated at build time from public/). The game uses a file when it
 * is listed and its placeholder otherwise, so art from game-pack-generator only has to be dropped
 * into the right folder (see art/README.md).
 */
const present = new Set(files);

export function hasAsset(path: string): boolean {
  return present.has(path);
}

export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

export function listAssets(prefix: string): string[] {
  return files.filter((f) => f.startsWith(prefix));
}
