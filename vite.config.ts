import { defineConfig, type Plugin } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';

/**
 * `virtual:asset-manifest`: the final-art files that exist under public/ (units, props, terrain
 * textures, icons, emblems). The game uses a file when it is listed and falls back to its
 * placeholder otherwise, so new art from game-pack-generator just has to be dropped in.
 * In dev the page reloads when a file is added or removed.
 */
function assetManifest(): Plugin {
  const ID = 'virtual:asset-manifest';
  const RESOLVED = '\0' + ID;
  const DIRS = ['models/units', 'models/props', 'textures/terrain', 'ui/icons', 'ui/emblems', 'ui/textures'];
  const scan = (): string[] => {
    const out: string[] = [];
    const walk = (dir: string): void => {
      const abs = path.resolve('public', dir);
      if (!fs.existsSync(abs)) return;
      for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(rel);
        else if (/\.(glb|png|jpe?g|webp)$/i.test(e.name)) out.push(rel);
      }
    };
    DIRS.forEach(walk);
    return out.sort();
  };
  return {
    name: 'asset-manifest',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load: (id) => (id === RESOLVED ? `export default ${JSON.stringify(scan())};` : undefined),
    configureServer(server) {
      const root = path.resolve('public');
      server.watcher.add(DIRS.map((d) => path.join(root, d)));
      const onChange = (file: string): void => {
        if (!file.startsWith(root) || !DIRS.some((d) => file.startsWith(path.join(root, d)))) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', onChange);
      server.watcher.on('unlink', onChange);
    },
  };
}

export default defineConfig({
  plugins: [vue(), tailwindcss(), assetManifest()],
  server: { host: '127.0.0.1', port: 5192, strictPort: true, allowedHosts: ['aoe-tower-defense.test'] },
  // Three.js alone is ~600 kB minified; a single chunk is fine for a game that loads once.
  build: { chunkSizeWarningLimit: 1400 },
  // The balance harness plays dozens of whole games: only with `npm run balance`.
  test: { include: ['tests/**/*.test.ts'], exclude: process.env['BALANCE'] ? [] : ['tests/balance/**'], environment: 'node' },
});
