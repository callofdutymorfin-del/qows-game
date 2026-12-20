import { randomUUID } from 'node:crypto';
import { it, expect, afterAll } from 'vitest';
import { createServer, openFirebase, verifyIdentity } from '@qows/server';
import {
  beginDeletion,
  finishDeletion,
  retryDeletions,
  readAccount,
} from '../../apps/server/src/profiles.js';

const services = openFirebase('test');
const { db, auth, client } = services;
const app = createServer(services);
afterAll(async () => {
  await app.close();
  await services.close();
});

async function player() {
  const signup = await fetch(
    client.emulator + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + client.apiKey,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: randomUUID() + '@example.test',
        password: randomUUID(),
        returnSecureToken: true,
      }),
    },
  );
  expect(signup.ok).toBe(true);
  const { idToken, localId } = await signup.json();
  const headers = { authorization: 'Bearer ' + idToken };
  return {
    uid: localId as string,
    headers,
    bootstrap: (displayName: string) =>
      app.inject({ method: 'POST', url: '/api/me/bootstrap', headers, payload: { displayName } }),
    read: () => app.inject({ method: 'GET', url: '/api/me', headers }),
    patch: (payload: object) => app.inject({ method: 'PATCH', url: '/api/me', headers, payload }),
    remove: (confirm: boolean) =>
      app.inject({ method: 'DELETE', url: '/api/me', headers, payload: { confirm } }),
  };
}
it('authenticates every request and rejects unapproved origins', async () => {
  expect((await app.inject('/api/me')).statusCode).toBe(401);
  expect(
    (await app.inject({ url: '/api/me', headers: { authorization: 'Bearer invalid' } })).statusCode,
  ).toBe(401);
  expect(
    (await app.inject({ url: '/api/me', headers: { origin: 'https://outside.test' } })).statusCode,
  ).toBe(403);
  expect((await app.inject('/api/me/other')).statusCode).toBe(404);
});
it('bootstraps once under contention and never overwrites later profile edits or progression', async () => {
  const a = await player();
  expect((await a.read()).statusCode).toBe(404);
  await expect(verifyIdentity(a.headers.authorization, services)).rejects.toMatchObject({
    status: 403,
    message: 'verification_required',
  });
  const [first, second] = await Promise.all([a.bootstrap('Alpha'), a.bootstrap('Bravo')]);
  expect(first.statusCode).toBe(200);
  expect(first.json()).toEqual(second.json());
  expect(first.json()).toMatchObject({
    emailVerified: false,
    profile: { level: 1, xp: 0 },
    reservation: { kind: 'none' },
  });
  await db.doc('profiles/' + a.uid).update({ xp: 120, level: 2 });
  const update = await a.patch({
    displayName: '  شاهین  ',
    locale: 'en',
    selectedChassis: 'tir',
    settings: { mute: true },
  });
  expect(update.json().profile).toMatchObject({
    displayName: 'شاهین',
    locale: 'en',
    selectedChassis: 'tir',
    xp: 120,
    level: 2,
    settings: { mute: true, volume: 0.55 },
  });
  expect((await a.bootstrap('Again')).json()).toEqual(update.json());
  expect((await a.read()).headers['cache-control']).toBe('no-store');
}, 20000);
it('isolates two private accounts and denies direct Firestore clients, even owners', async () => {
  const a = await player(),
    b = await player();
  await a.bootstrap('Alpha');
  await b.bootstrap('Bravo');
  for (const patch of [
    { uid: b.uid, displayName: 'Rival' },
    { xp: 100 },
    { settings: { level: 4 } },
    { displayName: 'abc\u202e' },
  ])
    expect((await a.patch(patch)).statusCode).toBe(422);
  const response = await app.inject({ url: '/api/me?uid=' + b.uid, headers: a.headers });
  expect(response.json().profile.displayName).toBe('Alpha');
  expect(response.body).not.toContain(b.uid);
  expect((await b.read()).json().profile.displayName).toBe('Bravo');
  for (const uid of [a.uid, b.uid]) {
    const url =
      'http://127.0.0.1:8180/v1/projects/' +
      client.projectId +
      '/databases/(default)/documents/profiles/' +
      uid;
    for (const method of ['GET', 'DELETE'])
      expect((await fetch(url, { headers: a.headers, method })).status).toBe(403);
  }
  await auth.updateUser(a.uid, { disabled: true });
  expect((await a.read()).statusCode).toBe(401);
}, 15000);
it('reconciles membership against the referenced record, including nonmembers and stale pointers', async () => {
  const a = await player(),
    b = await player();
  await a.bootstrap('Alpha');
  await b.bootstrap('Bravo');
  const match = db.collection('matches').doc();
  await match.set({ phase: 'AIM', participants: [a.uid] });
  for (const user of [a, b])
    await db.doc('reservations/' + user.uid).update({ kind: 'match', targetId: match.id });
  expect((await b.read()).json().reservation.kind).toBe('none');
  expect((await a.read()).json().profile.activeMatchId).toBe(match.id);
  await match.update({ phase: 'FINISHED' });
  expect((await a.read()).json().profile.activeMatchId).toBeNull();
});
it('requires confirmation, then removes only the caller and their provider identity', async () => {
  const a = await player(),
    b = await player();
  await a.bootstrap('Alpha');
  await b.bootstrap('Bravo');
  expect((await a.remove(false)).statusCode).toBe(422);
  expect((await a.remove(true)).statusCode).toBe(200);
  expect((await a.read()).statusCode).toBe(401);
  expect((await b.read()).json().profile.displayName).toBe('Bravo');
  await expect(
    readAccount(db, a.uid, { bootstrap: { displayName: 'Late', locale: 'en' } }),
  ).rejects.toMatchObject({ status: 401 });
  for (const path of ['profiles', 'reservations', 'deletions'])
    expect((await db.doc(path + '/' + a.uid).get()).exists).toBe(false);
});
it('recovers provider outages and interrupted cleanup without recreating a profile', async () => {
  const a = await player();
  await a.bootstrap('Alpha');
  await beginDeletion(db, a.uid);
  const outage = {
    async deleteUser() {
      throw new Error('unavailable');
    },
  };
  await expect(finishDeletion(db, outage, a.uid)).rejects.toThrow('unavailable');
  expect((await a.bootstrap('Revived')).statusCode).toBe(409);
  expect((await a.read()).json()).toEqual({ error: 'deleting' });
  await auth.deleteUser(a.uid);
  await retryDeletions(db, auth);
  expect((await db.doc('deletions/' + a.uid).get()).exists).toBe(false);
});
it('locks a pending deletion until an active seat is released', async () => {
  const a = await player();
  await a.bootstrap('Seated');
  const match = db.collection('matches').doc();
  await match.set({ phase: 'AIM', participants: [a.uid] });
  await db.doc('reservations/' + a.uid).update({ kind: 'match', targetId: match.id });
  expect((await a.remove(true)).statusCode).toBe(409);
  expect((await a.patch({ locale: 'en' })).statusCode).toBe(409);
  await retryDeletions(db, auth);
  expect((await db.doc('deletions/' + a.uid).get()).get('state')).toBe('releaseSeat');
  await match.update({ participants: [] });
  await retryDeletions(db, auth);
  expect((await a.read()).statusCode).toBe(401);
});
