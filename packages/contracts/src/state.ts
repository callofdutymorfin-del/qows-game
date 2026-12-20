import { z } from 'zod';
import {
  ChassisId,
  CONTENT_VERSION,
  MapId,
  MatchId,
  Mode,
  RULESET,
  SCHEMA_VERSION,
  Seat,
  Seed,
  WeaponId,
  world,
} from './ids.js';

const count = z.int().nonnegative();
export const MatchOptions = z.strictObject({
  matchId: MatchId,
  mapId: MapId,
  mode: Mode,
  seed: Seed,
  starter: Seat,
  chassis: z.array(ChassisId).min(2).max(4),
});
export type MatchOptions = z.infer<typeof MatchOptions>;
export const Tank = z.strictObject({
  seat: Seat,
  team: Seat,
  chassis: ChassisId,
  x: z.int().min(world.minX).max(world.maxX),
  hp: count,
  armor: count,
  shield: count,
  fuel: count,
  paidDistance: count,
  ammo: z.partialRecord(WeaponId, z.int().min(-1)),
  eliminatedBy: z.enum(['damage', 'forfeit']).nullable(),
});
export type Tank = z.infer<typeof Tank>;

export const Outcome = z.strictObject({
  reason: z.enum(['elimination', 'roundLimit']),
  winningTeam: Seat.nullable(),
  drawingTeams: z.array(Seat),
});
export type Outcome = z.infer<typeof Outcome>;

// The headless reducer stores settled turns. Presentation, deadlines and private
// ownership belong to the caller, outside the deterministic state.
export const MatchSnapshot = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  ruleset: z.literal(RULESET),
  contentVersion: z.literal(CONTENT_VERSION),
  matchId: MatchId,
  mapId: MapId,
  mode: Mode,
  rules: z.literal('classic'),
  arsenal: z.literal('standard'),
  revision: count,
  seed: Seed,
  rngState: Seed,
  wind: z.int(),
  round: z.int().positive(),
  order: z.array(Seat).min(2).max(4),
  cursor: Seat,
  H: z.array(z.int().min(world.minH).max(world.maxH)).length(world.width + 1),
  tanks: z.array(Tank).min(2).max(4),
  result: Outcome.nullable(),
});
export type MatchState = z.infer<typeof MatchSnapshot>;
