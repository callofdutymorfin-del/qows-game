import type { FastifyInstance, FastifyRequest } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { Bootstrap, DeleteAccount, ProfilePatch } from '@qows/contracts';
import type { Services } from './firebase.js';
import {
  AccountError,
  beginDeletion,
  finishDeletion,
  readAccount,
  requireRecent,
} from './profiles.js';

// Account setup is the only opt-out. Online handlers must also check the
// caller's reservation, participant role and phase inside their transaction.
export async function verifyIdentity(
  authorization: string | undefined,
  services: Services,
  access: 'online' | 'account' = 'online',
) {
  const token = /^Bearer ([^\s]+)$/i.exec(authorization ?? '')?.[1];
  if (!token) throw new AccountError(401, 'unauthenticated');
  try {
    const verified = await services.auth.verifyIdToken(token, true);
    if (
      !verified.uid ||
      verified.uid.includes('/') ||
      verified.firebase.sign_in_provider !== 'password'
    )
      throw new AccountError(403, 'forbidden');
    if (access === 'online' && verified.email_verified !== true)
      throw new AccountError(403, 'verification_required');
    return verified;
  } catch (error) {
    if (error instanceof AccountError) throw error;
    const code = (error as { code?: string }).code;
    if (
      code &&
      [
        'auth/argument-error',
        'auth/invalid-id-token',
        'auth/id-token-expired',
        'auth/id-token-revoked',
        'auth/user-disabled',
        'auth/user-not-found',
      ].includes(code)
    )
      throw new AccountError(401, 'unauthenticated');
    throw error;
  }
}

export function accountRoutes(app: FastifyInstance, services?: Services) {
  app.register(
    async (api) => {
      await api.register(rateLimit, { max: 120, timeWindow: '1 minute' });
      api.addHook('onRequest', async (request, reply) => {
        reply.header('Cache-Control', 'no-store');
        if (!services) throw new AccountError(503, 'unconfigured');
        if (request.headers.origin && request.headers.origin !== services.origin)
          throw new AccountError(403, 'forbidden');
      });
      api.setErrorHandler((error, _request, reply) => {
        if (error instanceof AccountError)
          return reply.code(error.status).send({ error: error.message });
        const status = (error as { statusCode?: number }).statusCode;
        if (status && status >= 400 && status < 500)
          return reply.code(status).send({ error: status === 429 ? 'throttled' : 'invalid' });
        return reply.code(503).send({ error: 'unavailable' });
      });
      api.get('/account-config', async () => ({ ...services!.client, origin: services!.origin }));
      api.route({
        method: 'POST',
        url: '/me/bootstrap',
        handler: handle,
      });
      api.route({ method: ['GET', 'PATCH', 'DELETE'], url: '/me', handler: handle });

      async function handle(request: FastifyRequest) {
        const { auth, db } = services!;
        const { uid, email_verified, auth_time } = await verifyIdentity(
          request.headers.authorization,
          services!,
          'account',
        );
        const emailVerified = email_verified === true;
        if (request.method === 'DELETE') {
          if (!DeleteAccount.safeParse(request.body).success)
            throw new AccountError(422, 'confirmation');
          requireRecent(auth_time, Date.now());
          if (!(await beginDeletion(db, uid))) throw new AccountError(409, 'deleting');
          await finishDeletion(db, auth, uid);
          return { deleted: true };
        }
        const invalid = new AccountError(422, 'invalid');
        if (request.method === 'POST') {
          const input = Bootstrap.safeParse(request.body);
          if (!input.success) throw invalid;
          return { emailVerified, ...(await readAccount(db, uid, { bootstrap: input.data })) };
        }
        if (request.method === 'PATCH') {
          const input = ProfilePatch.safeParse(request.body);
          if (!input.success) throw invalid;
          return { emailVerified, ...(await readAccount(db, uid, { patch: input.data })) };
        }
        return { emailVerified, ...(await readAccount(db, uid)) };
      }
    },
    { prefix: '/api' },
  );
}
