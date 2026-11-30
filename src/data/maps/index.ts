import type { z } from 'zod';
import { MapSchema, TERRAIN_CHARS, type MapDef } from '../schema';
import twoRivers from './two-rivers.json';

export class DataError extends Error {}

function formatIssues(source: string, err: z.ZodError): string {
  return `Invalid data in ${source}:\n${err.issues.map((i) => `  ${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`).join('\n')}`;
}

/** Parses a map file and checks the rows so mistakes name row and column (Tin Wolf pattern). */
export function parseMap(raw: unknown, source = 'map'): MapDef {
  const r = MapSchema.safeParse(raw);
  if (!r.success) throw new DataError(formatIssues(source, r.error));
  const map = r.data;
  const [w, h] = map.size;
  const problems: string[] = [];
  const checkRows = (name: string, rows: string[], allowed: readonly string[]): void => {
    if (rows.length !== h) problems.push(`  ${name}: ${rows.length} rows, expected ${h}`);
    rows.forEach((row, y) => {
      if (row.length !== w) problems.push(`  ${name}.${y}: ${row.length} chars, expected ${w}`);
      [...row].forEach((ch, x) => {
        if (!allowed.includes(ch)) problems.push(`  ${name}.${y}: '${ch}' at column ${x} is not allowed`);
      });
    });
  };
  checkRows('terrain', map.terrain, TERRAIN_CHARS);
  checkRows('buildable', map.buildable, ['.', 't', 'b']);
  const spawnIds = new Set(map.spawns.map((s) => s.id));
  map.lanes.forEach((l, i) => {
    if (!spawnIds.has(l.spawn)) problems.push(`  lanes.${i}.spawn: no spawn '${l.spawn}'`);
  });
  const tc = map.townCenter;
  if (tc.x < 0 || tc.y < 0 || tc.x + 3 > w || tc.y + 3 > h) problems.push('  townCenter: outside the map');
  if (problems.length) throw new DataError(`Invalid data in ${source}:\n${problems.join('\n')}`);
  return map;
}

/** Every map that ships. Adding a map = adding its JSON here (and a thumbnail). */
export const MAPS: Record<string, MapDef> = {
  'two-rivers': parseMap(twoRivers, 'maps/two-rivers.json'),
};

export const DEFAULT_MAP = 'two-rivers';
