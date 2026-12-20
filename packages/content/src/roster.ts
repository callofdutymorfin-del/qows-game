import { z } from 'zod';
import { ChassisId, MapId, world, type ActiveId, type PassiveId } from '@qows/contracts';
import { interpolate, slopeDeg, spawnColumns } from './terrain.js';

const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const label = z.string().trim().min(1);
const positive = z.int().positive();

const active = z.discriminatedUnion('effect', [
  z.strictObject({ effect: z.literal('ballast'), wind: z.literal(0) }),
  z.strictObject({ effect: z.literal('vault'), maxDistance: positive }),
  z.strictObject({ effect: z.literal('bastion'), shield: positive }),
  z.strictObject({ effect: z.literal('recovery'), range: positive, heal: positive }),
  z.strictObject({ effect: z.literal('overload'), multiplier: z.number().gt(1) }),
  z.strictObject({ effect: z.literal('earthmover'), multiplier: z.number().gt(1) }),
  z.strictObject({ effect: z.literal('quietWave') }),
  z.strictObject({ effect: z.literal('spotter') }),
]);
const passive = z.discriminatedUnion('effect', [
  z.strictObject({ effect: z.literal('flexibleFrame'), maxMovement: positive, armor: positive }),
  z.strictObject({ effect: z.literal('runUp'), distance: positive, shield: positive }),
  z.strictObject({ effect: z.literal('brace'), reduction: positive }),
  z.strictObject({
    effect: z.literal('firstAid'),
    threshold: z.number().gt(0).lt(1),
    heal: positive,
  }),
  z.strictObject({ effect: z.literal('hunter'), damage: positive }),
  z.strictObject({ effect: z.literal('gearing'), slope: positive, fuel: positive }),
  z.strictObject({ effect: z.literal('insulator'), reduction: positive }),
  z.strictObject({ effect: z.literal('rangefinder'), distance: positive, damage: positive }),
]);
const chassis = z.strictObject({
  name: label,
  role: label,
  hp: positive,
  armor: z.int().nonnegative(),
  fuel: positive,
  slope: positive.lt(90),
  tint: color,
  active,
  passive,
});
export const ChassisTable = z.record(ChassisId, chassis).superRefine((table, ctx) => {
  for (const slot of ['active', 'passive'] as const) {
    if (new Set(Object.values(table).map((c) => c[slot].effect)).size !== 8) {
      ctx.addIssue({ code: 'custom', message: 'Each ability must be unique', path: [slot] });
    }
  }
});

export const chassisData = {
  kavir: {
    name: 'Kavir',
    role: 'Balanced',
    hp: 120,
    armor: 14,
    fuel: 80,
    slope: 34,
    tint: '#ffaf39',
    active: { effect: 'ballast', wind: 0 },
    passive: { effect: 'flexibleFrame', maxMovement: 20, armor: 3 },
  },
  badpa: {
    name: 'Badpa',
    role: 'Scout',
    hp: 102,
    armor: 8,
    fuel: 126,
    slope: 44,
    tint: '#34e6d1',
    active: { effect: 'vault', maxDistance: 70 },
    passive: { effect: 'runUp', distance: 50, shield: 6 },
  },
  dezh: {
    name: 'Dezh',
    role: 'Defender',
    hp: 138,
    armor: 26,
    fuel: 48,
    slope: 26,
    tint: '#ff7056',
    active: { effect: 'bastion', shield: 22 },
    passive: { effect: 'brace', reduction: 4 },
  },
  sahar: {
    name: 'Sahar',
    role: 'Support',
    hp: 112,
    armor: 12,
    fuel: 88,
    slope: 33,
    tint: '#a5eb75',
    active: { effect: 'recovery', range: 220, heal: 16 },
    passive: { effect: 'firstAid', threshold: 0.5, heal: 7 },
  },
  rakhsh: {
    name: 'Rakhsh',
    role: 'Assault',
    hp: 108,
    armor: 10,
    fuel: 94,
    slope: 38,
    tint: '#ff678e',
    active: { effect: 'overload', multiplier: 1.2 },
    passive: { effect: 'hunter', damage: 3 },
  },
  kand: {
    name: 'Kand',
    role: 'Engineer',
    hp: 124,
    armor: 18,
    fuel: 70,
    slope: 42,
    tint: '#dfa57a',
    active: { effect: 'earthmover', multiplier: 1.5 },
    passive: { effect: 'gearing', slope: 25, fuel: 12 },
  },
  shab: {
    name: 'Shab',
    role: 'Control',
    hp: 110,
    armor: 16,
    fuel: 86,
    slope: 36,
    tint: '#bc95ff',
    active: { effect: 'quietWave' },
    passive: { effect: 'insulator', reduction: 2 },
  },
  tir: {
    name: 'Tir',
    role: 'Marksman',
    hp: 104,
    armor: 10,
    fuel: 74,
    slope: 32,
    tint: '#6cbcff',
    active: { effect: 'spotter' },
    passive: { effect: 'rangefinder', distance: 540, damage: 5 },
  },
} satisfies z.input<typeof ChassisTable>;

export function abilityIds(id: ChassisId): { active: ActiveId; passive: PassiveId } {
  return { active: `${id}_act`, passive: `${id}_pass` };
}

const palette = z.strictObject({
  skyTop: color,
  skyMiddle: color,
  horizon: color,
  moon: color,
  farRidge: color,
  nearRidge: color,
  ground: color,
  contour: color,
});
const mapSchema = z
  .strictObject({
    name: label,
    gravityScale: z.number().positive(),
    windLimit: positive,
    anchors: z.array(z.int().min(world.minH).max(world.maxH)).length(13),
    colors: palette,
  })
  .superRefine(({ anchors }, ctx) => {
    if (anchors.length !== 13) return;
    if (anchors.some((h, i) => h !== anchors[12 - i])) {
      ctx.addIssue({ code: 'custom', message: 'Map must be symmetric', path: ['anchors'] });
    }
  });
export const MapTable = z.record(MapId, mapSchema);

function map(
  name: string,
  gravityScale: number,
  windLimit: number,
  anchors: number[],
  colors: string[],
) {
  if (colors.length !== 8) throw new Error('expected_8_colors');
  const [skyTop, skyMiddle, horizon, moon, farRidge, nearRidge, ground, contour] = colors;
  return {
    name,
    gravityScale,
    windLimit,
    anchors,
    colors: palette.parse({
      skyTop,
      skyMiddle,
      horizon,
      moon,
      farRidge,
      nearRidge,
      ground,
      contour,
    }),
  };
}

export const mapData = {
  kiln: map(
    'Moon Hill',
    1,
    18,
    [387, 372, 363, 425, 418, 360, 323, 360, 418, 425, 363, 372, 387],
    ['#091328', '#213967', '#5887ab', '#ffedd1', '#385279', '#263952', '#0e1c30', '#62e4d6'],
  ),
  salt: map(
    'Salt Sea',
    0.9,
    24,
    [380, 352, 352, 371, 425, 443, 448, 443, 425, 371, 352, 352, 380],
    ['#112440', '#28627c', '#72adb6', '#ffeedb', '#40768a', '#2c5166', '#122838', '#84f4ed'],
  ),
  orchid: map(
    'Orchid Pass',
    1.06,
    16,
    [392, 402, 402, 302, 266, 381, 444, 381, 266, 302, 402, 402, 392],
    ['#261d50', '#955ab3', '#ffb39e', '#ffdfbf', '#70438c', '#423568', '#221939', '#ff8bc6'],
  ),
  basalt: map(
    'Basalt Crown',
    1.15,
    12,
    [396, 410, 410, 373, 408, 346, 236, 346, 408, 373, 410, 410, 396],
    ['#110f2d', '#753654', '#f27b48', '#ffbd77', '#873951', '#46263d', '#221626', '#ff7952'],
  ),
  reef: map(
    'Sky Reef',
    0.83,
    28,
    [367, 368, 368, 398, 395, 411, 394, 411, 395, 398, 368, 368, 367],
    ['#092844', '#247d87', '#97eac2', '#edffd1', '#407584', '#215666', '#122c42', '#73e6b9'],
  ),
  orbit: map(
    'Silent Orbit',
    0.76,
    10,
    [387, 360, 360, 302, 328, 411, 467, 411, 328, 302, 360, 360, 387],
    ['#080d26', '#273364', '#ad79a5', '#f5dffb', '#4a4681', '#332e61', '#181732', '#b99afa'],
  ),
} satisfies z.input<typeof MapTable>;

export function validateSpawns(
  maps: z.infer<typeof MapTable>,
  chassis: z.infer<typeof ChassisTable>,
) {
  for (const [id, map] of Object.entries(maps)) {
    const H = interpolate(map.anchors);
    for (const mode of ['practice', 'team', 'ffa'] as const) {
      const positions = spawnColumns(H, mode);
      for (const [i, x] of positions.entries()) {
        if (
          x < world.minX ||
          x > world.maxX ||
          positions.some((other, j) => i !== j && Math.abs(other - x) < world.separation)
        )
          throw new Error(`Invalid ${id} ${mode} spawn at ${x}`);
        for (const tank of Object.values(chassis)) {
          if (Math.abs(slopeDeg(H, x)) > tank.slope)
            throw new Error(`Unsafe ${id} ${mode} spawn for ${tank.name} at ${x}`);
        }
      }
    }
  }
}
