import { z } from 'zod';
import {
  Fire,
  MatchSnapshot,
  standardWeapons,
  type Action,
  type MatchState,
} from '@qows/contracts';
import {
  activeSeat,
  clamp,
  createMatch,
  loadMatch,
  reduceTurn,
  turnKey,
  type Volley,
} from '@qows/sim';
import type { Difficulty, Plan } from './bot.js';

export const preferences = z.strictObject({
  locale: z.enum(['fa', 'en']),
  numerals: z.enum(['auto', 'latin']),
  mute: z.boolean(),
  volume: z.number().min(0).max(1),
  effects: z.number().min(0).max(1),
  reduced: z.boolean(),
  economy: z.boolean(),
  contrast: z.boolean(),
});
export type Preferences = z.infer<typeof preferences>;
export const defaults: Preferences = {
  locale: 'fa',
  numerals: 'auto',
  mute: false,
  volume: 0.55,
  effects: 0.8,
  reduced: false,
  economy: false,
  contrast: false,
};
const report = z.strictObject({
  shooter: z.number(),
  weaponId: Fire.shape.weaponId,
  angle: z.number(),
  power: z.number(),
  armor: z.number(),
  hp: z.number(),
  tick: z.number(),
  x: z.number(),
  y: z.number(),
  ground: z.boolean(),
});
const practiceSchema = z.strictObject({
  version: z.literal(1),
  sequence: z.int().nonnegative(),
  match: MatchSnapshot,
  settings: preferences,
  opponent: z.enum(['bot', 'local']),
  difficulty: z.enum(['cadet', 'ranger', 'surveyor']),
  aims: z.tuple([Fire, Fire]),
  last: z.tuple([report.nullable(), report.nullable()]),
  bot: z.strictObject({ rng: z.uint32(), correction: z.int() }),
  pending: z.string().nullable(),
  handover: z.boolean(),
  packId: z.string().nullable(),
});
export type Practice = z.infer<typeof practiceSchema>;
export type Setup = Pick<Practice, 'opponent' | 'difficulty'> &
  Pick<MatchState, 'seed' | 'mapId'> & { chassis: MatchState['tanks'][number]['chassis'][] };
export const initial: Setup = {
  opponent: 'bot',
  difficulty: 'cadet',
  seed: 4717,
  mapId: 'kiln',
  chassis: ['kavir', 'dezh'],
};

export function fresh(setup: Setup = initial, previous?: Practice): Practice {
  const { mapId, seed, chassis, opponent, difficulty } = setup;
  const aim: Fire = { type: 'fire', angle: 39, power: 82, direction: 1, weaponId: 'core' };
  return {
    version: 1,
    sequence: previous?.sequence ?? 0,
    settings: previous?.settings ?? defaults,
    opponent,
    difficulty,
    match: createMatch({ mapId, mode: 'practice', seed, starter: 0, chassis, matchId: 'practice' }),
    aims: [aim, { ...aim, direction: -1, power: 79 }],
    last: [null, null],
    bot: { rng: (seed ^ 0x9e3779b9) >>> 0, correction: 0 },
    pending: null,
    handover: false,
    packId: previous?.packId ?? null,
  };
}
export function readPractice(raw: unknown): Practice {
  const s = practiceSchema.parse(raw);
  s.match = loadMatch(s.match);
  const expected =
    !s.match.result && s.opponent === 'bot' && activeSeat(s.match) === 1 ? turnKey(s.match) : null;
  if (
    s.match.mode !== 'practice' ||
    s.pending !== expected ||
    (s.handover && s.opponent !== 'local') ||
    s.aims.some(
      (aim, i) =>
        !standardWeapons.some((w) => w === aim.weaponId) || !s.match.tanks[i]!.ammo[aim.weaponId],
    )
  )
    throw new Error('inconsistent_save');
  return s;
}
export interface Playback {
  before: MatchState;
  launch: MatchState;
  after: MatchState;
  volley: Volley | null;
  shot: Fire;
  start: number;
  moveMs: number;
  duration: number;
}

export function takeTurn(s: Practice, action: Action, plan?: Plan) {
  const actor = activeSeat(s.match);
  if (s.handover || Boolean(plan) !== Boolean(s.pending)) throw new Error('inactive');
  let launch = s.match;
  if (plan?.move) launch = reduceTurn(launch, actor, { type: 'move', dx: plan.move }).state;
  const { state: match, volley, movement } = reduceTurn(launch, actor, action);
  const next: Practice = { ...s, match, aims: [...s.aims], last: [...s.last] };
  const shot = action.type === 'fire' ? action : s.aims[actor]!;
  if (volley) {
    next.aims[actor] =
      match.tanks[actor]!.ammo[shot.weaponId] === 0 ? { ...shot, weaponId: 'core' } : shot;
    const hit = volley.contacts.at(-1)!;
    const target = match.tanks[1 - actor]!,
      old = launch.tanks[1 - actor]!;
    next.last[actor] = {
      shooter: actor,
      weaponId: shot.weaponId,
      angle: shot.angle,
      power: shot.power,
      armor: old.armor - target.armor,
      hp: old.hp - target.hp,
      tick: hit.tickIndex,
      x: hit.x,
      y: hit.y,
      ground: volley.blasts.some((b) => b.edits.length > 0),
    };
    if (plan)
      next.bot = {
        rng: plan.rng,
        correction: clamp(Math.round(((target.x - hit.x) * shot.direction) / 18), -8, 8),
      };
  }
  if (!movement) {
    next.pending =
      !match.result && s.opponent === 'bot' && activeSeat(match) === 1 ? turnKey(match) : null;
    next.handover = !match.result && s.opponent === 'local';
  }
  const moveMs = movement || plan?.move ? 185 : 0;
  const duration = s.settings.reduced
    ? 0
    : moveMs +
      (volley ? clamp(Math.ceil(((volley.lastTickIndex + 1) * 1000) / 60) + 420, 650, 4800) : 0);
  return {
    next,
    playback: { before: s.match, launch, after: match, volley, shot, moveMs, duration },
  };
}

export async function botResponse(
  match: MatchState,
  difficulty: Difficulty,
  memory: Practice['bot'],
  signal: AbortSignal,
) {
  const worker = new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' });
  try {
    return await new Promise<Plan>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      worker.onmessage = ({ data }: MessageEvent<Plan>) => resolve(data);
      worker.onerror = reject;
      worker.postMessage({ match, difficulty, memory });
    });
  } finally {
    worker.terminate();
  }
}
