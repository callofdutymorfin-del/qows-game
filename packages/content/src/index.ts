import { z } from 'zod';
import { RULESET, CONTENT_VERSION, type MapId } from '@qows/contracts';
import { ChassisTable, chassisData, MapTable, mapData, validateSpawns } from './roster.js';
import { WeaponTable, weaponData } from './arsenal.js';
import { interpolate } from './terrain.js';

export * from './terrain.js';
export { familyOf, limits, type Behavior, type Weapon } from './arsenal.js';
export { abilityIds } from './roster.js';

const schema = z.strictObject({
  ruleset: z.literal(RULESET),
  version: z.literal(CONTENT_VERSION),
  chassis: ChassisTable,
  maps: MapTable,
  weapons: WeaponTable,
});
function freeze<T extends object>(value: T): Readonly<T> {
  for (const child of Object.values(value)) if (child && typeof child === 'object') freeze(child);
  return Object.freeze(value);
}
export function validateContent(input: unknown) {
  const data = schema.parse(input);
  validateSpawns(data.maps, data.chassis);
  return freeze(data);
}
export const content = validateContent({
  ruleset: RULESET,
  version: CONTENT_VERSION,
  chassis: chassisData,
  maps: mapData,
  weapons: weaponData,
});

const surfaces = new Map(
  Object.entries(content.maps).map(([id, map]) => [id, Object.freeze(interpolate(map.anchors))]),
);
export function initialTerrain(id: MapId): number[] {
  return surfaces.get(id)!.slice();
}
