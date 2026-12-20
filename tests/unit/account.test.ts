import { safeReturn } from '../../apps/web/src/account/routes.js';
import { describe, it, expect } from 'vitest';
import { DisplayName, ProfilePatch } from '@qows/contracts';
import { configuration } from '@qows/server';
import { requireRecent } from '../../apps/server/src/profiles.js';

describe('private profiles', () => {
  it('counts normalized graphemes, permitting Persian spelling and digits', () => {
    expect(DisplayName.parse('  Jose\u0301  ')).toBe('José');
    expect(DisplayName.parse('نیم‌فاصله ۲')).toBe('نیم‌فاصله ۲');
    expect(DisplayName.parse('بِ'.repeat(18))).toBe('بِ'.repeat(18));
    for (const bad of [
      'بِتِ',
      'a'.repeat(19),
      'a\nme',
      'abc\n',
      'x\u202eabc',
      'abc\u2066',
      '\tname',
      'a🤖bc',
      '<img>',
      '   ',
    ])
      expect(DisplayName.safeParse(bad).success).toBe(false);
  });
  it('keeps economy, identity and pointers off the writable surface', () => {
    for (const invalid of [
      {},
      { stats: {} },
      { level: 2 },
      { xp: 1 },
      { uid: 'someone' },
      { activeMatchId: 'a' },
      { settings: { volume: 1.2 } },
      { settings: { xp: 1 } },
      { selectedChassis: 'unknown' },
    ])
      expect(ProfilePatch.safeParse(invalid).success).toBe(false);
  });
  it('requires recent reauthentication', () => {
    expect(() => requireRecent(1000, 1300001)).toThrow('reauthenticate');
    expect(() => requireRecent(NaN, 1000000)).toThrow('reauthenticate');
    expect(() => requireRecent(1000, 1000500)).not.toThrow();
  });
});
const demo = {
  GCLOUD_PROJECT: 'demo-qows-test',
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8180',
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
};
it('fails closed before any SDK can target live services', () => {
  expect(configuration('test', demo).client.projectId).toBe('demo-qows-test');
  for (const unsafe of [
    { GCLOUD_PROJECT: 'demo-qows-local' },
    { GOOGLE_CLOUD_PROJECT: 'live' },
    { FIREBASE_PROJECT_ID: 'live' },
    { FIREBASE_CONFIG: '{"projectId":"live"}' },
    { FIREBASE_AUTH_EMULATOR_HOST: '' },
    { FIRESTORE_EMULATOR_HOST: '' },
    { FIRESTORE_EMULATOR_HOST: '127.0.0.1:8180.example.org' },
    { GOOGLE_APPLICATION_CREDENTIALS: 'file' },
  ])
    expect(() => configuration('test', { ...demo, ...unsafe })).toThrow();
  expect(() => configuration('production', { ...demo, NODE_ENV: 'test' })).toThrow();
  expect(() => configuration('test', {})).toThrow();
});

it('carries only recognized internal return routes through account screens', () => {
  for (const path of [
    '/room/r1?code=AB12CD',
    '/join/ABC123',
    '/settings',
    '/match/kiln_23',
    '/queue',
  ])
    expect(safeReturn(path)).toBe(path);
  for (const path of [
    '//example.org',
    'https://outside.test',
    '/\\outside.test',
    '/../auth',
    '/auth',
    '/settings?next=abc',
    '/room/1?code=ABC123&bad=abc',
    '/join/%2f',
  ])
    expect(safeReturn(path)).toBe('/home');
});
