import { expect, it } from 'vitest';
import { Action, Fire, parseCommand } from '@qows/contracts';

const envelope = {
  schemaVersion: 1,
  matchId: 'm_demo_24',
  commandId: 'd499c455-f506-4a87-bb00-7eb9fbfb2f30',
  turnKey: 'm_demo_24/1/0',
  expectedRevision: 7,
};
const fire = { type: 'fire', angle: 39, power: 82, direction: 1, weaponId: 'core' };
it.each([
  { angle: 4 },
  { angle: 86 },
  { angle: 39.5 },
  { angle: '39' },
  { power: 9 },
  { power: 101 },
  { power: NaN },
  { power: 10.1 },
  { direction: 0 },
  { direction: 2 },
  { direction: '-1' },
  { weaponId: 'unknown' },
  { x: 170 },
  { uid: 'u' },
  { damage: 32 },
])('rejects invalid fire input %j', (delta) => {
  expect(Fire.safeParse({ ...fire, ...delta }).success).toBe(false);
});
it.each([-11, 0, 1.1, 11, Infinity])('rejects dx %i', (dx) => {
  expect(Action.safeParse({ type: 'move', dx }).success).toBe(false);
});
it('limits skill arguments to the requested ability', () => {
  expect(Action.safeParse({ type: 'skill', abilityId: 'kavir_act', direction: 1 }).success).toBe(
    false,
  );
  expect(Action.safeParse({ type: 'skill', abilityId: 'badpa_act' }).success).toBe(false);
  expect(Action.safeParse({ type: 'skill', abilityId: 'badpa_act', direction: 1 }).success).toBe(
    true,
  );
  expect(Action.safeParse({ type: 'skill', abilityId: 'sahar_act', targetSeat: 3 }).success).toBe(
    true,
  );
  expect(Action.safeParse({ type: 'skill', abilityId: 'sahar_act', targetSeat: 4 }).success).toBe(
    false,
  );
  expect(Action.safeParse({ type: 'skill', abilityId: 'shab_pass' }).success).toBe(false);
});
it('keeps normalized commands bound to the route, schema and turn', () => {
  const input = { ...envelope, ...fire };
  expect(parseCommand(input, envelope.matchId)).toEqual(input);
  expect(() => parseCommand(input, 'another')).toThrow('match_mismatch');
  expect(() => parseCommand({ ...input, schemaVersion: 2 }, envelope.matchId)).toThrow(
    'unsupported_schema',
  );
  for (const delta of [
    { turnKey: 'other/1/0' },
    { turnKey: 'm_demo_24/0/0' },
    { expectedRevision: -1 },
    { commandId: 'bad' },
    { xp: 30 },
  ])
    expect(() => parseCommand({ ...input, ...delta }, envelope.matchId)).toThrow();
});
