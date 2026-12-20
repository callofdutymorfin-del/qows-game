import { describe, expect, it } from 'vitest';
import { center, createReferenceDuel, drawWind, loadMatch, reduceTurn, turnKey } from '@qows/sim';
import type { Fire } from '@qows/contracts';

// Chapter 7. Expected values are independent of the simulation and the content tables.
const outward: Fire = { type: 'fire', direction: 1, angle: 39, power: 82, weaponId: 'core' };
const reply: Fire = { ...outward, direction: -1, power: 79 };

describe('kiln, seed 4717', () => {
  it('starts on the original shelves with an isolated stream of round winds', () => {
    const state = createReferenceDuel();
    expect(state).toMatchObject({
      ruleset: 'qows-2.0',
      seed: 4717,
      mapId: 'kiln',
      mode: 'practice',
      revision: 0,
      cursor: 0,
      order: [0, 1],
      round: 1,
      wind: -16,
      tanks: [
        { chassis: 'kavir', x: 170 },
        { chassis: 'dezh', x: 1030 },
      ],
    });
    expect(state.H).toHaveLength(1201);
    expect(state.tanks.map((t) => state.H[t.x])).toEqual([365, 365]);
    expect(state.tanks.map((t) => center(state.H, t))).toEqual([
      { x: 170, y: 348 },
      { x: 1030, y: 348 },
    ]);
    let seed = state.seed;
    const winds = [];
    for (let i = 0; i < 5; i++) {
      const next = drawWind(seed, 18);
      if (i === 0) expect(next.rngState).toBe(state.rngState);
      winds.push(next.wind);
      seed = next.rngState;
    }
    expect(winds).toEqual([-16, -14, 3, -8, -15]);
  });

  it.each([
    // power, wind, contact, tick, x, y, damage, new surface at x=1030
    [78, -16, 'soil', 123, 976, 371, 10, 387],
    [80, -16, 'soil', 124, 997, 363, 22, 390],
    [81, -16, 'soil', 125, 1012, 364, 28, 395],
    [82, -16, 'direct', 124, 1015, 353, 32, 384],
    [83, -16, 'direct', 123, 1017, 340, 32, 371],
    [82, 0, 'direct', 121, 1027, 333, 32, 365],
    [82, 16, 'soil', 127, 1110, 373, 0, 365],
  ] as const)(
    'power %i, wind %i → %s on tick %i',
    (power, wind, kind, tickIndex, x, y, damage, height) => {
      const state = createReferenceDuel();
      if (wind !== -16) state.wind = wind;
      const { state: next, volley } = reduceTurn(state, 0, { ...outward, power });
      expect(volley?.contacts).toMatchObject([
        { kind, tickIndex, x, y, targetSeat: kind === 'direct' ? 1 : null },
      ]);
      expect(volley?.blasts).toHaveLength(1);
      expect(volley?.enemyLoss).toBe(damage);
      expect(next.tanks[1]!.armor + next.tanks[1]!.hp).toBe(164 - damage);
      expect(next.H[1030]).toBe(height);
      expect(next.wind).toBe(wind);
      expect(next.rngState).toBe(state.rngState);
      expect(state.H[1030]).toBe(365);
    },
  );

  it('keeps every edited column, turn and wind through JSON reload and the return shot', () => {
    const original = createReferenceDuel();
    const before = JSON.stringify(original);
    const { state: mid, volley } = reduceTurn(original, 0, outward);
    expect(JSON.stringify(original)).toBe(before);
    expect(volley?.lastTickIndex).toBe(124);
    expect(volley?.paths[0]?.samples).toHaveLength(125);
    expect(volley?.blasts[0]?.hits).toMatchObject([{ seat: 1, armorLoss: 26, hpLoss: 6 }]);
    expect(original.H[1015]).toBe(363);
    expect(mid.H[1015]).toBe(385);
    expect(mid.H[1030]).toBe(384);
    expect(center(mid.H, mid.tanks[1]!)).toEqual({ x: 1030, y: 367 });
    expect(mid.tanks[1]).toMatchObject({ armor: 0, hp: 132 });
    expect(mid.tanks[0]!.ammo.core).toBe(-1);
    expect(mid).toMatchObject({ round: 1, cursor: 1, wind: -16, revision: 1 });
    expect(turnKey(mid)).toBe(mid.matchId + '/1/1');

    const restored = loadMatch(JSON.parse(JSON.stringify(mid)));
    expect(restored).toStrictEqual(mid);
    const second = reduceTurn(restored, 1, reply);
    expect(second).toStrictEqual(reduceTurn(mid, 1, reply));
    expect(second.volley?.contacts).toMatchObject([
      { kind: 'direct', tickIndex: 118, x: 184, y: 355, targetSeat: 0 },
    ]);
    expect(second.volley?.enemyLoss).toBe(32);
    expect(second.state.tanks[0]).toMatchObject({ hp: 102, armor: 0 });
    expect(second.state.H[1030]).toBe(384);
    expect(second.state.H[170]).toBeGreaterThan(365);
    expect(second.state).toMatchObject({ round: 2, wind: -14, cursor: 0, revision: 2 });
    expect(turnKey(second.state)).toBe(mid.matchId + '/2/0');
  });
});
