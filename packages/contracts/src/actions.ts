import { z } from 'zod';
import { MatchId, SCHEMA_VERSION, Seat, WeaponId } from './ids.js';

export const Direction = z.union([z.literal(-1), z.literal(1)]);
export type Direction = z.infer<typeof Direction>;
export const Aim = z.strictObject({
  angle: z.int().min(5).max(85),
  power: z.int().min(10).max(100),
  direction: Direction,
});
export type Aim = z.infer<typeof Aim>;
export const Fire = Aim.extend({ type: z.literal('fire'), weaponId: WeaponId });
export type Fire = z.infer<typeof Fire>;
const Move = z.strictObject({
  type: z.literal('move'),
  dx: z
    .int()
    .min(-10)
    .max(10)
    .refine((dx) => dx !== 0),
});
const Skill = z.strictObject({ type: z.literal('skill') });
const Pass = z.strictObject({ type: z.literal('pass') });
const Forfeit = z.strictObject({ type: z.literal('forfeit') });

export const Action = z.union([
  Fire,
  Move,
  Pass,
  Forfeit,
  Skill.extend({
    abilityId: z.enum(['kavir_act', 'dezh_act', 'rakhsh_act', 'kand_act', 'shab_act', 'tir_act']),
  }),
  Skill.extend({ abilityId: z.literal('badpa_act'), direction: Direction }),
  Skill.extend({ abilityId: z.literal('sahar_act'), targetSeat: Seat }),
]);
export type Action = z.infer<typeof Action>;

// Decode routing metadata separately. Every action branch rejects surplus keys.
const envelope = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  matchId: MatchId,
  commandId: z.uuid(),
  turnKey: z.string(),
  expectedRevision: z.int().nonnegative(),
});
export function parseCommand(raw: unknown, pathMatchId: string) {
  const { schemaVersion, matchId, commandId, turnKey, expectedRevision, ...body } = z
    .looseObject({})
    .parse(raw);
  if (schemaVersion !== SCHEMA_VERSION) throw new Error('unsupported_schema');
  const header = envelope.parse({ schemaVersion, matchId, commandId, turnKey, expectedRevision });
  if (header.matchId !== pathMatchId) throw new Error('match_mismatch');
  const [id, round, cursor, ...extra] = header.turnKey.split('/');
  if (
    id !== header.matchId ||
    !/^[1-9]\d*$/.test(round ?? '') ||
    !/^[0-3]$/.test(cursor ?? '') ||
    extra.length
  ) {
    throw new Error('invalid_turn_key');
  }
  return { ...header, ...Action.parse(body) };
}
export type Command = ReturnType<typeof parseCommand>;
