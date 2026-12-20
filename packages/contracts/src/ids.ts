import { z } from 'zod';

export const SCHEMA_VERSION = 1;
export const RULESET = 'qows-2.0';
export const CONTENT_VERSION = 'qows-2.0.0';

export const ChassisId = z.enum([
  'kavir',
  'badpa',
  'dezh',
  'sahar',
  'rakhsh',
  'kand',
  'shab',
  'tir',
]);
export type ChassisId = z.infer<typeof ChassisId>;
export const MapId = z.enum(['kiln', 'salt', 'orchid', 'basalt', 'reef', 'orbit']);
export type MapId = z.infer<typeof MapId>;
export const Mode = z.enum(['practice', 'quick', 'duel', 'team', 'ffa']);
export type Mode = z.infer<typeof Mode>;

export const families = {
  impact: ['core', 'slug', 'spark', 'needle', 'pulse', 'anchor'],
  salvos: ['trio', 'fan5', 'twins', 'rain', 'wing', 'fork'],
  ricochets: ['hop', 'skip2', 'rubber', 'scatter', 'fuse', 'echo'],
  excavation: ['drill', 'deep', 'mine', 'rise', 'auger', 'splitrock'],
  apex: ['bloom', 'star', 'drop', 'comet', 'veil', 'halo'],
  field: ['ember', 'frost', 'static', 'acid', 'well', 'gust'],
  earthworks: ['ridge', 'pit', 'bridge', 'steps', 'fault', 'twinpit'],
  utility: ['ion', 'leech', 'clean', 'aegis', 'invert', 'relay'],
} as const;
export type Family = keyof typeof families;
export const WeaponId = z.enum(Object.values(families).flat());
export type WeaponId = z.infer<typeof WeaponId>;
export const standardWeapons = [
  'core',
  'trio',
  'hop',
  'drill',
  'bloom',
  'ridge',
] as const satisfies readonly WeaponId[];
export type ActiveId = `${ChassisId}_act`;
export type PassiveId = `${ChassisId}_pass`;
export const Seat = z.int().min(0).max(3);
export const Seed = z.uint32();
export const MatchId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);

export const world = Object.freeze({
  width: 1200,
  height: 600,
  minH: 145,
  maxH: 554,
  minX: 26,
  maxX: 1174,
  separation: 54,
  pivotHeight: 17,
  radius: 16,
  muzzle: 32,
});
