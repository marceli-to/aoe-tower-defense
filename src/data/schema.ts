import { z } from 'zod';

/**
 * Map files (`src/data/maps/*.json`, plan §9). Everything map-specific lives here, so a second map
 * is a new JSON file plus a thumbnail and needs no code change.
 *
 * `terrain` and `buildable` are rows of characters, one per tile (row = y, column = x):
 *   terrain   g grass · G dark grass · d dirt · r road · s sand · w water · o ford · f farmland
 *   buildable . none · t towers and walls · b anything (base area)
 */
export const TERRAIN_CHARS = ['g', 'G', 'd', 'r', 's', 'w', 'o', 'f'] as const;
export const TerrainChar = z.enum(TERRAIN_CHARS);

const Point = z.object({ x: z.number(), y: z.number() });

export const MapSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().default(''),
  size: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  /** Picks the terrain texture set and the decor look (`textures/terrain/<biome>/`). */
  biome: z.string(),
  terrain: z.array(z.string()),
  buildable: z.array(z.string()),
  decor: z.array(
    z.object({
      type: z.enum(['oak', 'pine', 'birch', 'rock', 'bush', 'stump']),
      x: z.number(),
      y: z.number(),
      blocking: z.boolean().default(true),
      scale: z.number().default(1),
      rot: z.number().default(0),
    }),
  ),
  baseArea: z.object({ x: z.number().int(), y: z.number().int(), w: z.number().int(), h: z.number().int() }),
  /** Top-left tile of the 3×3 Town Center. */
  townCenter: z.object({ x: z.number().int(), y: z.number().int() }),
  spawns: z.array(Point.extend({ id: z.string() })).min(1),
  lanes: z.array(z.object({ id: z.string(), name: z.string(), spawn: z.string(), waypoints: z.array(Point).min(2) })).min(1),
  resources: z.array(
    z.object({
      type: z.enum(['berries', 'wood', 'gold', 'stone']),
      x: z.number().int(),
      y: z.number().int(),
      amount: z.number().positive(),
    }),
  ),
  startResources: z.object({ food: z.number(), wood: z.number(), gold: z.number(), stone: z.number() }),
  /** Optional per-wave unit lists that replace the bot's pick (by wave number). */
  waveOverrides: z.record(z.string(), z.object({ lines: z.record(z.string(), z.number()) })).optional(),
});

export type MapDef = z.output<typeof MapSchema>;
export type TerrainType = (typeof TERRAIN_CHARS)[number];
