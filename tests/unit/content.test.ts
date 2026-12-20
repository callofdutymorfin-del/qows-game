import { describe, expect, it } from 'vitest';
import { ChassisId, MapId, WeaponId, families, standardWeapons, world } from '@qows/contracts';
import {
  abilityIds,
  content,
  familyOf,
  initialTerrain,
  interpolate,
  slopeDeg,
  spawnColumns,
  validateContent,
} from '@qows/content';

describe('qows-2.0 catalog', () => {
  it('covers the eight kits, sixteen ability IDs, six maps and eight families exactly once', () => {
    const kits = Object.keys(content.chassis);
    expect(new Set(kits).size).toBe(8);
    expect(new Set(ChassisId.options.flatMap((id) => Object.values(abilityIds(id)))).size).toBe(16);
    expect(Object.keys(content.maps)).toHaveLength(6);
    expect(Object.keys(families)).toHaveLength(8);
    for (const [family, ids] of Object.entries(families)) {
      expect(ids).toHaveLength(6);
      for (const id of ids) expect(familyOf(id)).toBe(family);
    }
    expect(new Set(WeaponId.options).size).toBe(48);
    expect(Object.keys(content.weapons).sort()).toEqual([...WeaponId.options].sort());
    expect(standardWeapons.map((id) => content.weapons[id].qty)).toEqual([-1, 3, 3, 3, 3, 3]);
    expect(Object.isFrozen(content.weapons.trio.behavior)).toBe(true);
    expect(Object.isFrozen(content.maps.kiln.anchors)).toBe(true);
    expect(validateContent(content)).toEqual(content);
  });

  it.each([
    ['version', 'other'],
    ['chassis.kavir', undefined],
    ['weapons.clone', content.weapons.core],
    ['chassis.dezh.hp', 0],
    ['chassis.kavir.armor', -1],
    ['chassis.kavir.active', { effect: 'vault', maxDistance: 10 }],
    ['weapons.hop.behavior.kind', 'teleport'],
    ['weapons.drill.behavior', { kind: 'impact' }],
    ['weapons.trio.qty', 0],
    ['weapons.hop.qty', -1],
    ['weapons.core.qty', 1],
    ['weapons.trio.cap', 49],
    ['weapons.core.radius', 0],
    ['weapons.bloom.behavior.count', 32],
    ['maps.salt.colors.contour', '#123zz9'],
    ['maps.orbit.colors.moon', undefined],
    ['maps.reef.anchors', content.maps.reef.anchors.slice(1)],
    ['maps.reef.anchors.0', 400],
    ['maps.kiln.anchors', [387, 372, 540, 425, 418, 360, 323, 360, 418, 425, 540, 372, 387]],
  ] as const)('rejects a corrupt value at %s', (path, value) => {
    const data = structuredClone(content);
    const keys = path.split('.');
    const key = keys.pop()!;
    const parent = keys.reduce<object>((obj, k) => Reflect.get(obj, k), data);
    if (value === undefined) Reflect.deleteProperty(parent, key);
    else Reflect.set(parent, key, value);
    expect(() => validateContent(data)).toThrow();
  });
});

describe('Chapter 11 map checks', () => {
  it.each([
    ['kiln', 216, 984, 417, 783],
    ['salt', 220, 980, 420, 780],
    ['orchid', 209, 991, 408, 792],
    ['basalt', 220, 980, 416, 784],
    ['reef', 220, 980, 420, 780],
    ['orbit', 217, 983, 411, 789],
  ] as const)(
    '%s is symmetric with legal pads for all chassis',
    (mapId, teamL, teamR, ffaL, ffaR) => {
      const H = initialTerrain(mapId);
      expect(H).toHaveLength(1201);
      expect(H).toEqual(H.slice().reverse());
      expect(H.filter((_, i) => i % 100 === 0)).toEqual(content.maps[mapId].anchors);
      expect(spawnColumns(H, 'team')).toEqual([100, teamL, 1100, teamR]);
      expect(spawnColumns(H, 'ffa')).toEqual([100, ffaL, ffaR, 1100]);
      for (const mode of ['practice', 'quick', 'duel', 'team', 'ffa'] as const) {
        const seats = spawnColumns(H, mode);
        if (seats.length === 2) expect(seats).toEqual([170, 1030]);
        for (const x of seats) {
          expect(x).toBeGreaterThanOrEqual(world.minX);
          expect(x).toBeLessThanOrEqual(world.maxX);
          for (const y of seats)
            if (y !== x) expect(Math.abs(x - y)).toBeGreaterThanOrEqual(world.separation);
          for (const kit of Object.values(content.chassis))
            expect(Math.abs(slopeDeg(H, x))).toBeLessThanOrEqual(kit.slope);
        }
      }
      H[0] = 0;
      expect(initialTerrain(mapId)[0]).toBe(content.maps[mapId].anchors[0]);
    },
  );
  it('does not silently invent a pad or fill missing samples', () => {
    expect(MapId.options).toHaveLength(6);
    expect(() => interpolate([])).toThrow();
    expect(() =>
      spawnColumns(
        Array.from({ length: 1201 }, (_, x) => x),
        'team',
      ),
    ).toThrow('no_safe_inner_spawn');
  });
});
