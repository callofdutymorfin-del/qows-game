import { describe, expect, it } from 'vitest';
import { content } from '@qows/content';
import { type Fire } from '@qows/contracts';
import {
  calculateHit,
  center,
  createReferenceDuel,
  editSurface,
  effectiveWind,
  fieldFor,
  guideDots,
  launch,
  rebound,
  reduceTurn,
  stepFlight,
} from '@qows/sim';

const { core, needle, trio } = content.weapons;
const shot: Fire = { type: 'fire', weaponId: 'core', angle: 39, power: 82, direction: 1 };
const flat = () => Array<number>(1201).fill(400);

describe('damage and per-root spending', () => {
  it('uses the hull boundary for splash and skips the exact radius even with a bonus', () => {
    const target = { ...createReferenceDuel().tanks[1]!, armor: 0 };
    expect(calculateHit(core, target, 31, 0)?.hpLoss).toBe(16);
    expect(calculateHit(core, target, 62, 0, { bonus: 5 })).toBeNull();
    expect(calculateHit(core, target, 63, 0)).toBeNull();
  });
  it('applies shield, then penetration, then armor', () => {
    const target = { ...createReferenceDuel().tanks[1]!, armor: 25, shield: 5 };
    expect(calculateHit(needle, target, 0, 0)).toMatchObject({
      incoming: 40,
      absorbed: 5,
      armorLoss: 18,
      hpLoss: 17,
    });
    expect(calculateHit(content.weapons.ion, target, 0, 0)).toMatchObject({
      absorbed: 5,
      armorLoss: 0,
      hpLoss: 29,
    });
  });
  it('spends 16 + 16 + 8 even through a shield, without sharing the cap between seats', () => {
    const target = createReferenceDuel().tanks[1]!;
    expect(calculateHit(trio, { ...target, shield: 22 }, 0, 0)).toMatchObject({
      incoming: 16,
      absorbed: 16,
      hpLoss: 0,
    });
    expect([0, 16, 32, 40].map((n) => calculateHit(trio, target, 0, n)?.incoming)).toEqual([
      16, 16, 8, 0,
    ]);
    const out = reduceTurn(createReferenceDuel(), 0, { ...shot, weaponId: 'trio' });
    expect(out.volley?.spentBySeat).toEqual([0, 40]);
    expect(out.volley?.enemyLoss).toBe(40);
    expect(out.state.tanks[1]).toMatchObject({ hp: 124, armor: 0 });
  });
  it('applies reduction before the cap and excludes overkill from useful damage', () => {
    const s = createReferenceDuel();
    expect(
      calculateHit(core, s.tanks[1]!, 0, 0, { multiplier: 1.2, bonus: 3, flatReduction: 4 })
        ?.incoming,
    ).toBe(32);
    Object.assign(s.tanks[1]!, { hp: 6, armor: 1 });
    const { state, volley } = reduceTurn(s, 0, shot);
    expect(volley?.enemyLoss).toBe(7);
    expect(state.tanks[1]).toMatchObject({ hp: 0, eliminatedBy: 'damage' });
    expect(state.result?.winningTeam).toBe(0);
    expect(() => reduceTurn(state, 0, shot)).toThrow('match_finished');
  });
});

describe('surface operations', () => {
  it('cuts absolute depths, preserves endpoints and records a reversible run', () => {
    const H = flat(),
      p = { x: 600, y: 400 };
    const cut = { kind: 'cut', radius: 62, depth: 32 } as const;
    const run = editSurface(H, p, cut)!;
    expect([H[538], H[600], H[662]]).toEqual([400, 432, 400]);
    expect(editSurface(H, p, cut)).toBeNull();
    expect(editSurface(H, { ...p, y: 510 }, { ...cut, depth: 0 })).toBeNull();
    expect(editSurface(H, { ...p, y: 200 }, cut)).toBeNull();
    expect(run.after).toEqual(H.slice(538, 663));
    H.splice(run.x, run.before.length, ...run.before);
    expect(H).toEqual(flat());
  });
  it('clips edges, saturates both limits and blends toward the pre-edit center', () => {
    const H = flat();
    editSurface(H, { x: 0, y: 540 }, { kind: 'cut', radius: 40, depth: 88 });
    editSurface(H, { x: 1200, y: 400 }, { kind: 'raise', radius: 65, height: 300 });
    expect(H).toHaveLength(1201);
    expect([H[0], H[1200]]).toEqual([554, 145]);
    H[100] = 300;
    editSurface(H, { x: 100, y: 300 }, { kind: 'blend', radius: 90, weight: 0.8 });
    expect([H[99], H[100], H[101]]).toEqual([320, 300, 320]);
  });
});

describe('60 Hz motion', () => {
  it('aligns the muzzle and samples only the four early guide points, using the fan centerline', () => {
    const s = createReferenceDuel();
    const pivot = center(s.H, s.tanks[0]!);
    const { position, velocity } = launch(pivot, shot);
    expect(Math.hypot(position.x - pivot.x, position.y - pivot.y)).toBeCloseTo(32, 10);
    expect(Math.hypot(velocity.x, velocity.y)).toBeCloseTo(530, 10);
    const { samples } = reduceTurn(s, 0, shot).volley!.paths[0]!;
    const dots = [2, 5, 8, 11].map((i) => samples[i]);
    expect(guideDots(s, shot)).toEqual(dots);
    expect(guideDots(s, { ...shot, weaponId: 'trio' })).toEqual(dots);
    expect(effectiveWind(-16, true)).toBe(16);
    expect(effectiveWind(-16, true, true)).toBe(0);
    expect(guideDots(s, shot, true)).toEqual(guideDots({ ...s, wind: 0 }, shot));
  });
  it('continues over the top of the viewport and returns to the ground', () => {
    const { volley } = reduceTurn(createReferenceDuel(), 0, { ...shot, angle: 85, power: 100 });
    expect(volley!.paths[0]!.samples.some((p) => p.y < 0)).toBe(true);
    expect(volley!.contacts[0]!.kind).toBe('soil');
    expect(volley!.lastTickIndex).toBeLessThan(600);
  });
  it('debits one root round for a side exit with no artificial edge blast', () => {
    const s = createReferenceDuel();
    const { volley, state } = reduceTurn(s, 0, {
      ...shot,
      weaponId: 'drill',
      direction: -1,
      angle: 5,
      power: 100,
    });
    expect(volley!.contacts[0]!.kind).toBe('exit');
    expect(volley!.blasts).toEqual([]);
    expect(state.H).toEqual(s.H);
    expect(state.tanks[0]!.ammo.drill).toBe(2);
  });
  it('stops immediately at an obstructed muzzle and suppresses guide dots', () => {
    const s = createReferenceDuel();
    s.H[195] = 300;
    expect(guideDots(s, shot)).toEqual([]);
    expect(reduceTurn(s, 0, shot).volley!.contacts[0]).toMatchObject({
      kind: 'soil',
      tickIndex: 0,
      x: 195,
      y: 328,
    });
  });
  it('detects an intervening ridge before a fast segment crosses it', () => {
    const s = createReferenceDuel();
    s.H[304] = 250;
    // Cancel this step's gravity so the segment is exactly ten units.
    // The five mandated endpoints are 302, 304, 306, 308 and 310.
    const body = { position: { x: 300, y: 300 }, velocity: { x: 600, y: -5.5 } };
    expect(stepFlight(fieldFor(s), body, 7, 0).contact).toMatchObject({ kind: 'soil', x: 304 });
  });
  it('uses the global owner grace period up to but excluding tick four', () => {
    const field = fieldFor(createReferenceDuel());
    const body = { position: { x: 170, y: 348 }, velocity: { x: 10, y: 0 } };
    expect(stepFlight(field, body, 3, 0).contact).toBeNull();
    expect(stepFlight(field, body, 4, 0).contact).toMatchObject({ kind: 'direct', targetSeat: 0 });
  });
  it('uses unrounded tank distance and preserves a direct hit whose rounded point lies outside', () => {
    const s = createReferenceDuel();
    // Offset (14.51, 6.51) is inside the circle, but (15, 7) is outside.
    const body = { position: { x: 1044.51, y: 354.51 }, velocity: { x: 0, y: -5.5 } };
    expect(stepFlight(fieldFor(s), body, 10, 0).contact).toMatchObject({
      kind: 'direct',
      targetSeat: 1,
      x: 1045,
      y: 355,
    });
  });
});

describe('standard projectiles', () => {
  it('reflects about the surface normal with the listed speed retention', () => {
    const motion = rebound(flat(), { x: 100, y: 400 }, { x: 100, y: 100 }, 0.68);
    expect(motion).toEqual({ position: { x: 100, y: 397 }, velocity: { x: 68, y: -68 } });
    const { volley } = reduceTurn(createReferenceDuel(), 0, {
      ...shot,
      weaponId: 'hop',
      power: 78,
    });
    expect(volley!.contacts.map((c) => c.kind)).toEqual(['soil', 'soil']);
    expect(volley!.blasts).toHaveLength(1);
    expect(volley!.blasts[0]!.tickIndex).toBe(volley!.contacts[1]!.tickIndex);
  });
  it.each(['hop', 'drill'] as const)('short-circuits %s on a direct hit', (weaponId) => {
    const { volley } = reduceTurn(createReferenceDuel(), 0, { ...shot, weaponId });
    expect(volley!.contacts).toHaveLength(1);
    expect(volley!.blasts).toMatchObject([{ x: 1015, y: 353, targetSeat: 1 }]);
  });
  it('moves a drill blast underground along the incoming vector', () => {
    const { volley } = reduceTurn(createReferenceDuel(), 0, {
      ...shot,
      weaponId: 'drill',
      power: 78,
    });
    expect(volley!.contacts).toMatchObject([{ kind: 'soil', x: 976, y: 371 }]);
    expect(volley!.blasts).toMatchObject([{ x: 994, y: 389, targetSeat: null }]);
  });
  it('splits Bloom once at the first nonnegative vertical velocity and moves children on the next tick', () => {
    const { volley } = reduceTurn(createReferenceDuel(), 0, { ...shot, weaponId: 'bloom' });
    const [parent, ...children] = volley!.paths;
    const steps = Math.ceil((530 * Math.sin((39 * Math.PI) / 180)) / 5.5);
    expect(parent!.samples).toHaveLength(steps);
    expect(children).toHaveLength(4);
    for (const child of children) {
      expect(child.firstTick).toBe(steps);
      expect(child.origin).toEqual(parent!.samples.at(-1));
    }
    const xs = children.map((p) => p.samples[0]!.x);
    expect(xs[3]! - xs[0]!).toBeCloseTo(180 / 60, 10);
    const s = createReferenceDuel();
    s.H[195] = 300;
    expect(reduceTurn(s, 0, { ...shot, weaponId: 'bloom' }).volley!.paths).toHaveLength(1);
  });
  it('raises a mound without first cutting the surface', () => {
    const s = createReferenceDuel();
    const { state, volley } = reduceTurn(s, 0, { ...shot, weaponId: 'ridge' });
    expect(state.H[1015]).toBe(s.H[1015]! - 42);
    expect(volley!.enemyLoss).toBe(12);
    expect(state.H.every((h, i) => h <= s.H[i]!)).toBe(true);
  });
});
