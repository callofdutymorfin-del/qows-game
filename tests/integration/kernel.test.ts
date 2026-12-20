import { it, expect } from 'vitest';
import { applyNewCommand, createServer } from '@qows/server';
import { aimFromDrag, pointerWorld } from '@qows/web';
import { center, createReferenceDuel, loadMatch, turnKey } from '@qows/sim';

const header = { schemaVersion: 1, commandId: 'd499c455-f506-4a87-bb00-7eb9fbfb2f30' };
it('maps a letterboxed client drag to a validated Chapter 15 command and a reloadable reference turn', () => {
  const s = { ...createReferenceDuel(), matchId: 'm_demo_24', revision: 7 };
  const viewport = { left: 10, top: 20, width: 600, height: 400 };
  const pivot = center(s.H, s.tanks[0]!);
  const pointer = pointerWorld({ x: 203.5, y: 156.5 }, viewport)!;
  expect(pointer).toEqual({ x: 387, y: 173 });
  const aim = aimFromDrag({ angle: 5, power: 10, direction: -1 }, pivot, pointer);
  expect(aim).toEqual({ angle: 39, power: 82, direction: 1 });
  const input = {
    ...header,
    matchId: s.matchId,
    turnKey: turnKey(s),
    expectedRevision: 7,
    type: 'fire',
    weaponId: 'core',
    ...aim,
  };
  const result = applyNewCommand(s, 0, input);
  expect(result.state.revision).toBe(8);
  expect(result.volley!.blasts).toMatchObject([
    { tickIndex: 124, x: 1015, y: 353, targetSeat: 1, hits: [{ hpLoss: 6, armorLoss: 26 }] },
  ]);
  const mid = loadMatch(JSON.parse(JSON.stringify(result.state)));
  expect(() => applyNewCommand(mid, 0, input)).toThrow('conflict');
  const next = applyNewCommand(mid, 1, {
    ...input,
    commandId: '88888888-0000-4000-8000-000000000001',
    expectedRevision: 8,
    turnKey: turnKey(mid),
    direction: -1,
    power: 79,
  });
  expect(next.state).toMatchObject({
    revision: 9,
    round: 2,
    wind: -14,
    tanks: [
      { hp: 102, armor: 0 },
      { hp: 132, armor: 0 },
    ],
  });
  expect(next.state.H[170]).toBe(386);
  expect(next.state.H[1030]).toBe(384);
});
it('ignores letterbox clicks and tiny drags, retaining facing at dx zero', () => {
  const rect = { left: 0, top: 0, width: 900, height: 300 };
  expect(pointerWorld({ x: 30, y: 20 }, rect)).toBeNull();
  const pivot = pointerWorld({ x: 450, y: 150 }, rect)!;
  expect(pivot).toEqual({ x: 600, y: 300 });
  expect(pointerWorld({ x: 300, y: 150 }, { left: 0, top: 0, width: 1800, height: 900 })).toEqual({
    x: 0,
    y: 0,
  });
  const previous = { angle: 39, power: 82, direction: -1 } as const;
  expect(aimFromDrag(previous, pivot, { x: 605, y: 300 })).toBe(previous);
  expect(aimFromDrag(previous, pivot, { x: 600, y: 100 })).toEqual({
    angle: 85,
    power: 59,
    direction: -1,
  });
});
it('verifies the isolated Fastify service exposes health and content readiness', async () => {
  const app = createServer();
  try {
    expect((await app.inject('/health')).json()).toEqual({ ok: true });
    expect((await app.inject('/ready')).json()).toEqual({
      kernel: 'qows-2.0',
      contentVersion: 'qows-2.0.0',
    });
  } finally {
    await app.close();
  }
});
