import { createHash } from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import type { Auth } from 'firebase-admin/auth';
import {
  defaultSettings,
  Profile,
  Reservation,
  type Bootstrap,
  type ProfilePatch,
} from '@qows/contracts';

export class AccountError extends Error {
  constructor(
    readonly status: number,
    code: string,
  ) {
    super(code);
  }
}

function refs(db: Firestore, uid: string) {
  return {
    profile: db.collection('profiles').doc(uid),
    reservation: db.collection('reservations').doc(uid),
    deletion: db.collection('deletions').doc(uid),
    closed: db.collection('closedAccounts').doc(createHash('sha256').update(uid).digest('hex')),
  };
}

function emptyReservation(now: number) {
  return { kind: 'none' as const, targetId: null, createdAt: now, updatedAt: now };
}

function initial(input: Bootstrap): Profile {
  return {
    ...input,
    schemaVersion: 1,
    xp: 0,
    level: 1,
    selectedChassis: 'kavir',
    settings: defaultSettings,
    activeMatchId: null,
    lastResultId: null,
    stats: {
      wins: 0,
      losses: 0,
      draws: 0,
      volleys: 0,
      effectiveVolleys: 0,
      damage: 0,
      directContacts: 0,
      assists: 0,
    },
  };
}

// The reservation, never a URL or the profile's cached pointer, identifies
// the candidate resource. Stage 4 must write participants in the same commit.
async function resolve(db: Firestore, tx: Transaction, uid: string, value: unknown, now: number) {
  if (!value) return emptyReservation(now);
  const r = Reservation.parse(value);
  if (r.kind === 'none') return r;
  const collection = { queue: 'tickets', room: 'rooms', match: 'matches' }[r.kind];
  const target = (await tx.get(db.collection(collection).doc(r.targetId))).data();
  if (
    target &&
    (r.kind === 'queue'
      ? r.targetId === uid && target.status === 'open'
      : Array.isArray(target.participants) &&
        target.participants.includes(uid) &&
        (r.kind === 'match'
          ? target.phase !== 'FINISHED' && !target.result
          : target.status === 'open'))
  )
    return r;
  return emptyReservation(now);
}

export async function readAccount(
  db: Firestore,
  uid: string,
  operation: {
    bootstrap?: Bootstrap;
    patch?: ProfilePatch;
  } = {},
) {
  const ref = refs(db, uid);
  const now = Date.now();
  return db.runTransaction(async (tx) => {
    const [saved, claim, job] = await tx.getAll(ref.profile, ref.reservation, ref.deletion);
    if (job!.exists) throw new AccountError(409, 'deleting');
    if (!saved!.exists && !operation.bootstrap) throw new AccountError(404, 'missing');
    // A bootstrap may have passed token verification just before deletion.
    if (!saved!.exists && (await tx.get(ref.closed)).exists)
      throw new AccountError(401, 'unauthenticated');
    const before = saved!.exists ? Profile.parse(saved!.data()) : initial(operation.bootstrap!);
    const reservation = await resolve(db, tx, uid, claim!.data(), now);
    const activeMatchId = reservation.kind === 'match' ? reservation.targetId : null;
    const profile = Profile.parse({
      ...before,
      ...operation.patch,
      activeMatchId,
      settings: { ...before.settings, ...operation.patch?.settings },
    });
    if (!saved!.exists || operation.patch || before.activeMatchId !== activeMatchId)
      tx.set(ref.profile, profile);
    if (!claim!.exists || claim!.get('kind') !== reservation.kind)
      tx.set(ref.reservation, reservation);
    return { profile, reservation };
  });
}

export function requireRecent(authTime: number, now: number) {
  const age = now - authTime * 1000;
  if (!Number.isFinite(age) || age < -30000 || age > 300000)
    throw new AccountError(403, 'reauthenticate');
}

// No external calls inside transaction retries. Keep the durable barrier until
// provider removal succeeds, even when the HTTP response or process is lost.
export async function beginDeletion(db: Firestore, uid: string) {
  const ref = refs(db, uid);
  const now = Date.now();
  return db.runTransaction(async (tx) => {
    const [claim, job] = await tx.getAll(ref.reservation, ref.deletion);
    if (job!.get('state') === 'provider') return true;
    const current = await resolve(db, tx, uid, claim!.data(), now);
    if (current.kind === 'match' || current.kind === 'room') {
      // Only a legal seat transition may release a live membership.
      tx.set(ref.deletion, {
        state: 'releaseSeat',
        targetId: current.targetId,
        requestedAt: job!.get('requestedAt') ?? now,
      });
      return false;
    }
    if (current.kind === 'queue') tx.delete(db.collection('tickets').doc(uid));
    tx.delete(ref.profile);
    tx.delete(ref.reservation);
    tx.set(ref.deletion, { state: 'provider', requestedAt: job!.get('requestedAt') ?? now });
    return true;
  });
}

export async function finishDeletion(db: Firestore, auth: Pick<Auth, 'deleteUser'>, uid: string) {
  const ref = refs(db, uid);
  if ((await ref.deletion.get()).get('state') !== 'provider') return;
  try {
    await auth.deleteUser(uid);
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
  }
  const batch = db.batch();
  batch.delete(ref.deletion);
  batch.set(ref.closed, { expiresAt: new Date(Date.now() + 3600000) });
  await batch.commit();
}

export async function retryDeletions(db: Firestore, auth: Auth) {
  const jobs = await db.collection('deletions').limit(50).get();
  const results = await Promise.allSettled(
    jobs.docs.map(async (job) => {
      if (job.get('state') === 'releaseSeat' && !(await beginDeletion(db, job.id))) return;
      await finishDeletion(db, auth, job.id);
    }),
  );
  if (results.some((result) => result.status === 'rejected'))
    throw new Error('Deletion retry pending');
}
