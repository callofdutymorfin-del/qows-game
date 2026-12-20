import { it, expect } from 'vitest';
import { difficulties, planTurn, type Difficulty } from '../../apps/web/src/practice/bot.js';
import { fresh, initial, readPractice, takeTurn } from '../../apps/web/src/practice/session.js';

it.each(Object.keys(difficulties) as Difficulty[])(
  'restores a pending %s turn deterministically',
  (difficulty) => {
    const s = fresh({ ...initial, difficulty });
    const { next, playback } = takeTurn(s, s.aims[0]);
    expect(s.match.revision).toBe(0);
    expect(next.pending).toBe('practice/1/1');
    expect(playback.before.H[1030]).toBe(365);
    expect(playback.after.H[1030]).toBe(384);
    const mid = readPractice(JSON.parse(JSON.stringify(next)));
    const request = { difficulty, match: mid.match, memory: mid.bot };
    const plan = planTurn(request);
    expect(planTurn({ ...request, match: { ...mid.match, rngState: 1, seed: 42 } })).toEqual(plan);
    const reply = takeTurn(mid, plan.fire, plan);
    expect(reply.next.pending).toBeNull();
    expect(reply.next.match.round).toBe(2);
    expect(reply.next.match.wind).toBe(-14);
    expect(reply.next.match.tanks[1]!.ammo.core).toBe(-1);
    expect(reply.next.bot.rng).not.toBe(next.bot.rng);
    expect(() => takeTurn(reply.next, plan.fire, plan)).toThrow('inactive');
    expect(() => readPractice({ ...next, pending: null })).toThrow();
  },
);
it('keeps player drafts separate and returns to Core on the last round', () => {
  const s = fresh({ ...initial, opponent: 'local' });
  s.match.tanks[0]!.ammo.trio = 1;
  const { next } = takeTurn(s, { ...s.aims[0], weaponId: 'trio', angle: 51 });
  expect(next.aims[0]).toMatchObject({ angle: 51, weaponId: 'core' });
  expect(next.aims[1]).toEqual(s.aims[1]);
  expect(next.handover).toBe(true);
  expect(() => takeTurn(next, next.aims[1])).toThrow('inactive');
  expect(readPractice(next)).toEqual(next);
});
