import { z } from 'zod';
import { ChassisId, MatchId } from './ids.js';

const segmenter = new Intl.Segmenter('und', { granularity: 'grapheme' });
export const DisplayName = z
  .string()
  // Validate before trimming so a leading tab or trailing newline is rejected.
  .regex(/^[\p{L}\p{M}\p{Nd} \u200c]+$/u)
  .transform((value) => value.normalize('NFC').trim())
  .refine((value) => {
    const size = Array.from(segmenter.segment(value)).length;
    return size >= 3 && size <= 18 && /[\p{L}\p{Nd}]/u.test(value);
  });

const Locale = z.enum(['fa', 'en']);
const Settings = z.strictObject({
  numerals: z.enum(['auto', 'latin']),
  mute: z.boolean(),
  volume: z.number().min(0).max(1),
  effects: z.number().min(0).max(1),
  reduced: z.boolean(),
  economy: z.boolean(),
  contrast: z.boolean(),
});
export const Preferences = Settings.extend({ locale: Locale });
export const defaultSettings: z.infer<typeof Settings> = {
  numerals: 'auto',
  mute: false,
  volume: 0.55,
  effects: 0.8,
  reduced: false,
  economy: false,
  contrast: false,
};
export const Bootstrap = z.strictObject({ displayName: DisplayName, locale: Locale.default('fa') });
export type Bootstrap = z.infer<typeof Bootstrap>;
const nonempty = (obj: object) => Object.keys(obj).length > 0;
export const ProfilePatch = z
  .strictObject({
    displayName: DisplayName.optional(),
    locale: Locale.optional(),
    settings: Settings.partial().refine(nonempty).optional(),
    selectedChassis: ChassisId.optional(),
  })
  .refine(nonempty);
export type ProfilePatch = z.infer<typeof ProfilePatch>;
export const DeleteAccount = z.strictObject({ confirm: z.literal(true) });
const count = z.int().nonnegative();
export const Profile = z.strictObject({
  schemaVersion: z.literal(1),
  displayName: DisplayName,
  locale: Locale,
  settings: Settings,
  selectedChassis: ChassisId,
  xp: count,
  level: z.int().min(1).max(12),
  stats: z.strictObject({
    wins: count,
    losses: count,
    draws: count,
    volleys: count,
    effectiveVolleys: count,
    damage: count,
    directContacts: count,
    assists: count,
  }),
  activeMatchId: MatchId.nullable(),
  lastResultId: MatchId.nullable(),
});
export type Profile = z.infer<typeof Profile>;
const timestamps = { createdAt: count, updatedAt: count };
export const Reservation = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none'), targetId: z.null(), ...timestamps }),
  z.strictObject({ kind: z.enum(['queue', 'room', 'match']), targetId: MatchId, ...timestamps }),
]);
export const Account = z.strictObject({
  profile: Profile,
  reservation: Reservation,
  emailVerified: z.boolean(),
});
export type Account = z.infer<typeof Account>;
