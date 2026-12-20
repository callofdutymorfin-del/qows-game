import { z } from 'zod';
import { families, WeaponId, type Family } from '@qows/contracts';

export const limits = Object.freeze({
  motionTicks: 600,
  delayedTicks: 30,
  projectiles: 32,
  blasts: 64,
});
const positive = z.int().positive();
const count = z.int().min(0);
const launch = z.strictObject({
  tick: count.lt(limits.motionTicks),
  offset: z.int().min(-88).max(88),
  speed: z.number().positive(),
});
const behavior = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('impact') }),
  z.strictObject({ kind: z.literal('repeat'), delay: positive.max(limits.delayedTicks) }),
  z.strictObject({ kind: z.literal('anchor'), fuel: positive }),
  z.strictObject({
    kind: z.literal('salvo'),
    launches: z.array(launch).min(2).max(limits.projectiles),
  }),
  z.strictObject({
    kind: z.literal('bounce'),
    count: positive.max(8),
    retention: z.number().gt(0).lt(1),
    echo: z.boolean(),
    splitAngle: count.max(89),
    fuseTicks: count.max(limits.motionTicks),
  }),
  z.strictObject({
    kind: z.literal('burrow'),
    distances: z.array(count).min(1).max(limits.blasts),
  }),
  z.strictObject({ kind: z.literal('upwell'), distance: positive }),
  z.strictObject({
    kind: z.literal('underground'),
    offsets: z.array(z.int()).min(1).max(limits.blasts),
    down: positive,
  }),
  z.strictObject({
    kind: z.literal('apex'),
    count: positive.lt(limits.projectiles),
    spread: count,
    down: count,
    ignoreWind: z.boolean(),
    drop: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal('field'),
    effect: z.enum(['burn', 'freeze', 'lock', 'corrode']),
    checks: positive,
    damage: count,
  }),
  z.strictObject({ kind: z.literal('displace'), toward: z.boolean(), distance: positive }),
  z.strictObject({
    kind: z.literal('raise'),
    radius: positive,
    mounds: z.array(z.strictObject({ offset: count, height: positive })).min(1),
  }),
  z.strictObject({ kind: z.literal('blend'), weight: z.number().gt(0).max(1) }),
  z.strictObject({ kind: z.literal('pits'), offsets: z.array(z.int()).min(2).max(limits.blasts) }),
  z.strictObject({
    kind: z.literal('siphon'),
    fraction: z.number().gt(0).max(1),
    maxHeal: positive,
  }),
  z.strictObject({ kind: z.literal('cleanse') }),
  z.strictObject({ kind: z.literal('canopy'), shield: positive }),
  z.strictObject({ kind: z.literal('invert') }),
  z.strictObject({ kind: z.literal('relay'), charge: positive }),
]);
export type Behavior = z.infer<typeof behavior>;
const weaponSchema = z.strictObject({
  name: z.string().trim().min(1),
  damage: positive,
  radius: positive,
  depth: count,
  cap: positive,
  qty: z.union([z.literal(-1), positive]),
  speed: z.number().positive(),
  penetration: z.number().min(0).max(1),
  behavior,
});
export type Weapon = z.infer<typeof weaponSchema>;

function weapon(
  name: string,
  damage: number,
  radius: number,
  depth: number,
  cap: number,
  qty: number,
  behavior: Behavior = { kind: 'impact' },
  speed = 1,
  penetration = 0,
): Weapon {
  return { name, damage, radius, depth, cap, qty, behavior, speed, penetration };
}
function salvo(offsets: number[], speeds?: number[], interval = 0): Behavior {
  return {
    kind: 'salvo',
    launches: offsets.map((offset, i) => ({ tick: i * interval, offset, speed: speeds?.[i] ?? 1 })),
  };
}
function bounce(
  count: number,
  extras: Partial<
    Pick<Extract<Behavior, { kind: 'bounce' }>, 'echo' | 'splitAngle' | 'retention' | 'fuseTicks'>
  > = {},
): Behavior {
  return {
    kind: 'bounce',
    count,
    retention: 0.68,
    echo: false,
    splitAngle: 0,
    fuseTicks: 0,
    ...extras,
  };
}
function apex(count: number, spread: number, down = 0, ignoreWind = false, drop = false): Behavior {
  return { kind: 'apex', count, spread, down, ignoreWind, drop };
}

// Column order is D, R, Z, Cap, Qty in Chapter 9. -1 is the unlimited sentinel.
export const weaponData = {
  core: weapon('Core', 32, 62, 32, 32, -1),
  slug: weapon('Anvil', 46, 42, 21, 46, 2, { kind: 'impact' }, 0.8),
  spark: weapon('Spark', 23, 84, 26, 23, 3),
  needle: weapon('Needle', 40, 28, 8, 40, 2, { kind: 'impact' }, 1.25, 0.5),
  pulse: weapon('Double Beat', 20, 50, 24, 35, 2, { kind: 'repeat', delay: 30 }),
  anchor: weapon('Anchor', 30, 55, 30, 30, 2, { kind: 'anchor', fuel: 20 }),

  trio: weapon('Trident', 16, 40, 19, 40, 3, salvo([-4, 0, 4])),
  fan5: weapon('Hand Fan', 11, 33, 14, 42, 2, salvo([-10, -5, 0, 5, 10])),
  twins: weapon('Twins', 21, 46, 20, 38, 3, salvo([0, 0], [0.95, 1.05])),
  rain: weapon('Stitch', 9, 29, 12, 39, 2, salvo([0, 2, -2, 4, -4], undefined, 6)),
  wing: weapon('Wings', 17, 49, 20, 34, 2, salvo([-8, 8])),
  fork: weapon('Pitchfork', 14, 37, 16, 37, 2, salvo([0, 0, 0], [0.85, 1, 1.15])),

  hop: weapon('Hop', 39, 61, 24, 39, 3, bounce(1)),
  skip2: weapon('Skimmer', 44, 56, 30, 44, 2, bounce(2)),
  rubber: weapon('Elastic', 48, 53, 26, 48, 1, bounce(3, { retention: 0.82 })),
  scatter: weapon('Cloven', 19, 45, 16, 34, 2, bounce(1, { splitAngle: 9 })),
  fuse: weapon('Fuse', 38, 68, 30, 38, 2, bounce(8, { fuseTicks: 180 })),
  echo: weapon('Footprint', 16, 42, 17, 41, 2, bounce(2, { echo: true })),

  drill: weapon('Drill', 41, 58, 45, 41, 3, { kind: 'burrow', distances: [26] }),
  deep: weapon('Deep Core', 53, 83, 66, 53, 1, { kind: 'burrow', distances: [52] }),
  mine: weapon('Vein', 18, 40, 25, 40, 2, { kind: 'burrow', distances: [0, 18, 36] }),
  rise: weapon('Upwell', 36, 65, 35, 36, 2, { kind: 'upwell', distance: 60 }),
  auger: weapon('Auger', 27, 78, 65, 27, 2, { kind: 'underground', offsets: [0], down: 20 }),
  splitrock: weapon('Split Fault', 23, 49, 30, 39, 2, {
    kind: 'underground',
    offsets: [-28, 28],
    down: 15,
  }),

  bloom: weapon('Bloom', 13, 42, 16, 43, 3, apex(4, 90)),
  star: weapon('Starfall', 10, 34, 15, 42, 2, apex(6, 140)),
  drop: weapon('Plumb', 46, 49, 25, 46, 2, apex(1, 0, 0, true, true)),
  comet: weapon('Comet', 19, 46, 20, 42, 2, apex(3, 45, 120)),
  veil: weapon('Veil', 9, 37, 13, 40, 2, apex(7, 220)),
  halo: weapon('Halo', 16, 49, 17, 38, 2, apex(3, 110, 0, true)),

  ember: weapon('Ember', 22, 58, 18, 34, 2, {
    kind: 'field',
    effect: 'burn',
    checks: 2,
    damage: 6,
  }),
  frost: weapon('Frost', 24, 64, 12, 24, 2, {
    kind: 'field',
    effect: 'freeze',
    checks: 1,
    damage: 0,
  }),
  static: weapon('Static', 20, 70, 10, 20, 2, {
    kind: 'field',
    effect: 'lock',
    checks: 1,
    damage: 0,
  }),
  acid: weapon('Patina', 21, 58, 20, 31, 2, {
    kind: 'field',
    effect: 'corrode',
    checks: 2,
    damage: 5,
  }),
  well: weapon('Well', 24, 86, 13, 24, 2, { kind: 'displace', toward: true, distance: 24 }),
  gust: weapon('Gust', 22, 76, 17, 22, 2, { kind: 'displace', toward: false, distance: 38 }),

  ridge: weapon('Ridge', 12, 65, 0, 12, 3, {
    kind: 'raise',
    radius: 65,
    mounds: [{ offset: 0, height: 42 }],
  }),
  pit: weapon('Basin', 19, 92, 72, 19, 2),
  bridge: weapon('Bridge', 10, 90, 0, 10, 2, { kind: 'blend', weight: 0.8 }),
  steps: weapon('Steps', 16, 52, 0, 16, 2, {
    kind: 'raise',
    radius: 32,
    mounds: [
      { offset: 0, height: 18 },
      { offset: 40, height: 32 },
      { offset: 80, height: 46 },
    ],
  }),
  fault: weapon('Fault', 31, 43, 88, 31, 2),
  twinpit: weapon('Twin Pit', 18, 48, 35, 32, 2, { kind: 'pits', offsets: [-45, 45] }),

  ion: weapon('Ion', 34, 48, 13, 34, 3, { kind: 'impact' }, 1, 1),
  leech: weapon('Siphon', 27, 52, 18, 27, 2, { kind: 'siphon', fraction: 0.5, maxHeal: 12 }),
  clean: weapon('Cleanse', 22, 66, 9, 22, 2, { kind: 'cleanse' }),
  aegis: weapon('Canopy', 15, 76, 0, 15, 2, { kind: 'canopy', shield: 15 }),
  invert: weapon('Inverter', 33, 54, 22, 33, 2, { kind: 'invert' }),
  relay: weapon('Relay', 24, 50, 18, 24, 2, { kind: 'relay', charge: 1 }),
} satisfies Record<WeaponId, Weapon>;

export function familyOf(id: WeaponId): Family {
  const match = Object.entries(families).find(([, ids]) => ids.some((item) => item === id));
  if (!match) throw new Error('unknown_weapon');
  return match[0] as Family;
}

function maxEvents(b: Behavior): number {
  switch (b.kind) {
    case 'salvo':
      return b.launches.length;
    case 'repeat':
      return 2;
    case 'bounce':
      return b.echo ? b.count + 1 : b.splitAngle ? 2 : 1;
    case 'apex':
      return b.count;
    case 'burrow':
      return b.distances.length;
    case 'pits':
    case 'underground':
      return b.offsets.length;
    default:
      return 1;
  }
}

export const WeaponTable = z.record(WeaponId, weaponSchema).superRefine((table, ctx) => {
  const ids = Object.values(families).flat();
  if (
    Object.keys(families).length !== 8 ||
    new Set(ids).size !== 48 ||
    Object.values(families).some((list) => list.length !== 6)
  )
    ctx.addIssue({ code: 'custom', message: 'Expected eight families of six distinct weapons' });
  for (const id of ids) {
    const w = table[id],
      b = w.behavior;
    const events = maxEvents(b);
    const total = w.damage * events + (b.kind === 'field' ? b.checks * b.damage : 0);
    const projectiles =
      b.kind === 'apex'
        ? b.count + 1
        : b.kind === 'bounce' && b.splitAngle
          ? 3
          : b.kind === 'salvo'
            ? events
            : 1;
    if (
      w.cap < w.damage ||
      w.cap > total ||
      events > limits.blasts ||
      projectiles > limits.projectiles
    )
      ctx.addIssue({ code: 'custom', message: 'Invalid cap or queue bound', path: [id] });
    if ((w.qty === -1) !== (id === 'core'))
      ctx.addIssue({ code: 'custom', message: 'Only Core is unlimited', path: [id, 'qty'] });
    if (b.kind !== weaponData[id].behavior.kind)
      ctx.addIssue({ code: 'custom', message: 'Unexpected behavior', path: [id, 'behavior'] });
  }
});
