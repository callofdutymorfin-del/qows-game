import { describe, expect, it } from 'vitest';
import { content, slopeDeg } from '@qows/content';
import { MapId, standardWeapons, type Fire, type MatchOptions } from '@qows/contracts';
import {
  activeSeat,
  createMatch,
  createReferenceDuel,
  loadMatch,
  reduceTurn,
  turnKey,
  walk,
} from '@qows/sim';

const shot: Fire = { type: 'fire', weaponId: 'core', angle: 39, power: 82, direction: 1 };
const options: MatchOptions = {
  matchId: 'four',
  mapId: 'kiln',
  mode: 'team',
  seed: 4717,
  starter: 2,
  chassis: ['kavir', 'dezh', 'badpa', 'tir'],
};

describe('movement', () => {
  it('walks only the affordable distance, preserving the turn and resetting fuel next turn', () => {
    let s = createReferenceDuel();
    s.H.fill(400);
    const key = turnKey(s);
    for (let i = 0; i < 8; i++) s = reduceTurn(s, 0, { type: 'move', dx: 9 }).state;
    const { state, movement } = reduceTurn(s, 0, { type: 'move', dx: 10 });
    expect(movement).toEqual({ spent: 8, x: 250, blockedBy: 'fuel' });
    expect(state.tanks[0]).toMatchObject({ fuel: 0, paidDistance: 80, x: 250 });
    expect(turnKey(state)).toBe(key);
    expect(() => reduceTurn(state, 0, { type: 'move', dx: 1 })).toThrow('fuel');
    const next = reduceTurn(reduceTurn(state, 0, { type: 'pass' }).state, 1, {
      type: 'pass',
    }).state;
    expect(next.tanks[0]).toMatchObject({ x: 250, fuel: 80, paidDistance: 0 });
    expect(next.wind).toBe(-14);
  });
  it('preserves separation and only counts living chassis', () => {
    const s = createReferenceDuel();
    s.H.fill(400);
    s.tanks[1]!.x = 230;
    const partial = reduceTurn(s, 0, { type: 'move', dx: 10 });
    expect(partial.movement).toEqual({ spent: 6, x: 176, blockedBy: 'spacing' });
    expect(() => reduceTurn(partial.state, 0, { type: 'move', dx: 1 })).toThrow('spacing');
    s.tanks[1]!.hp = 0;
    expect(walk(s.H, s.tanks, s.tanks[0]!, 10, 34).x).toBe(180);
    s.tanks[0]!.x = 28;
    expect(walk(s.H, s.tanks, s.tanks[0]!, -10, 34)).toEqual({
      x: 26,
      spent: 2,
      blockedBy: 'bounds',
    });
  });
  it('escapes a crater only along strictly gentler slopes above the limit', () => {
    const s = createReferenceDuel();
    s.H.fill(400);
    s.H[178] = 435;
    s.H[179] = 430;
    s.H[180] = 430;
    expect(slopeDeg(s.H, 170)).toBeGreaterThan(slopeDeg(s.H, 171));
    expect(slopeDeg(s.H, 171)).toBeGreaterThan(34);
    expect(reduceTurn(s, 0, { type: 'move', dx: 5 }).movement).toEqual({
      spent: 1,
      x: 171,
      blockedBy: 'slope',
    });
  });
});

describe('turns and persisted state', () => {
  it('rotates team order once, skips eliminated seats and keeps the actor on another player’s resignation', () => {
    const s = createMatch(options);
    expect(s.order).toEqual([2, 1, 3, 0]);
    const a = reduceTurn(s, 1, { type: 'forfeit' }).state;
    expect(turnKey(a)).toBe(turnKey(s));
    const b = reduceTurn(a, 2, { type: 'pass' }).state;
    expect(activeSeat(b)).toBe(3);
    const end = reduceTurn(b, 0, { type: 'forfeit' }).state;
    expect(end.result).toEqual({ reason: 'elimination', winningTeam: 1, drawingTeams: [] });
    expect(loadMatch(end)).toEqual(end);
  });
  it('uses only living HP and armor for round-limit ranks and draws tied leaders', () => {
    const s = createMatch({ ...options, mode: 'ffa', chassis: ['kavir', 'kavir', 'tir', 'badpa'] });
    s.round = 14;
    s.cursor = 3;
    expect(reduceTurn(s, activeSeat(s), { type: 'pass' }).state.result).toEqual({
      reason: 'roundLimit',
      winningTeam: null,
      drawingTeams: [0, 1],
    });
    s.tanks[0]!.armor--;
    expect(reduceTurn(s, activeSeat(s), { type: 'pass' }).state.result?.winningTeam).toBe(1);
  });
  it('does not spend ammunition on rejection or underflow a depleted slot', () => {
    const s = createReferenceDuel();
    const before = JSON.stringify(s);
    expect(() => reduceTurn(s, 1, shot)).toThrow('not_your_turn');
    expect(() => reduceTurn(s, 0, { ...shot, weaponId: 'slug' })).toThrow('outside_arsenal');
    expect(() => reduceTurn(s, 0, { type: 'skill', abilityId: 'kavir_act' })).toThrow(
      'classic_rules',
    );
    expect(JSON.stringify(s)).toBe(before);
    s.tanks[0]!.ammo.trio = 0;
    expect(() => reduceTurn(s, 0, { ...shot, weaponId: 'trio' })).toThrow('depleted_ammo');
    expect(s.tanks[0]!.ammo.trio).toBe(0);
  });
  it('continues simultaneous projectiles after self-elimination and credits no self harm', () => {
    const s = createReferenceDuel();
    s.tanks[0]!.hp = 1;
    s.tanks[0]!.armor = 0;
    s.H.fill(145, 190, 205);
    const { state, volley } = reduceTurn(s, 0, { ...shot, weaponId: 'trio' });
    expect(state.tanks[0]!.hp).toBe(0);
    expect(volley!.blasts.map((b) => b.projectileId)).toEqual([0, 1, 2]);
    expect(volley!.enemyLoss).toBe(0);
    expect(state.result?.winningTeam).toBe(1);
  });
  it('rejects invalid fixture options, save versions, damaged arrays and impossible resources', () => {
    expect(() => createMatch({ ...options, seed: -1 })).toThrow();
    expect(() => createMatch({ ...options, seed: 2 ** 32 })).toThrow();
    expect(() => createMatch({ ...options, chassis: ['kavir', 'tir'] })).toThrow('invalid_roster');
    expect(() =>
      createMatch({ ...options, mode: 'practice', starter: 2, chassis: ['kavir', 'dezh'] }),
    ).toThrow('invalid_starter');
    const s = createReferenceDuel();
    for (const delta of [
      { schemaVersion: 2 },
      { ruleset: 'qows-1' },
      { contentVersion: 'stale' },
      { H: s.H.slice(1) },
      { cursor: 2 },
      { order: [1, 1] },
      { wind: 19 },
    ])
      expect(() => loadMatch({ ...s, ...delta })).toThrow();
    s.tanks[1]!.x = 171;
    expect(() => loadMatch(s)).toThrow('tank_overlap');
    s.tanks[1]!.x = 1030;
    s.tanks[0]!.ammo.core = 0;
    expect(() => loadMatch(s)).toThrow('invalid_ammo');
  });

  it.each(MapId.options)(
    'repeats all standard shots at legal extremes on %s without leaking mutations',
    (mapId) => {
      const s = createMatch({ ...options, mapId, mode: 'ffa', seed: 0xffffffff });
      for (const weaponId of standardWeapons) {
        for (const direction of [-1, 1] as const) {
          for (const [angle, power] of [
            [5, 10],
            [85, 100],
          ] as const) {
            const action = { ...shot, angle, power, direction, weaponId };
            const a = reduceTurn(s, 2, action);
            expect(a).toStrictEqual(reduceTurn(loadMatch(s), 2, action));
            expect(a.volley!.lastTickIndex).toBeLessThan(600);
            expect(a.volley!.paths.length).toBeLessThanOrEqual(32);
            expect(a.volley!.blasts.length).toBeLessThanOrEqual(64);
            expect(a.state.H.every((h) => Number.isInteger(h) && h >= 145 && h <= 554)).toBe(true);
            expect(s.tanks[2]!.ammo[weaponId]).toBe(content.weapons[weaponId].qty);
          }
        }
      }
    },
  );
});

it('settles exact zero HP on both sides before declaring a draw', () => {
  const s = createReferenceDuel();
  s.H.fill(400);
  s.tanks[1]!.x = 224;
  for (const t of s.tanks) t.hp = 6;
  const { state, volley } = reduceTurn(s, 0, { ...shot, angle: 5, power: 10 });
  expect(volley!.enemyLoss).toBe(32);
  expect(state.tanks.map((t) => t.hp)).toEqual([0, 0]);
  expect(state.result).toEqual({ reason: 'elimination', winningTeam: null, drawingTeams: [0, 1] });
  expect(loadMatch(state)).toEqual(state);
  expect(() => loadMatch({ ...state, result: null })).toThrow('invalid_result');
});
it('damages a nearby teammate without crediting enemy loss', () => {
  const s = createMatch({ ...options, starter: 0 });
  s.H.fill(400);
  s.tanks[1]!.x = 154;
  const { state, volley } = reduceTurn(s, 0, { ...shot, angle: 5, power: 10 });
  expect(state.tanks[1]!.hp).toBe(132);
  expect(volley!.enemyLoss).toBe(0);
});
