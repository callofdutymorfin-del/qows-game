import { accountRoutes } from './accounts.js';
import type { Services } from './firebase.js';
import Fastify from 'fastify';
import { content } from '@qows/content';
import { parseCommand, type MatchState } from '@qows/contracts';
import { reduceTurn, turnKey } from '@qows/sim';

export { configuration, openFirebase } from './firebase.js';
export { verifyIdentity } from './accounts.js';

// Pure calculation for a NEW action only. The future transaction must check
// membership, existing receipts, phase and deadline before calling this.
export function applyNewCommand(state: MatchState, actorSeat: number, raw: unknown) {
  const command = parseCommand(raw, state.matchId);
  const { schemaVersion, commandId, matchId, expectedRevision, turnKey: key, ...action } = command;
  if (expectedRevision !== state.revision || key !== turnKey(state)) throw new Error('conflict');
  return { schemaVersion, commandId, matchId, ...reduceTurn(state, actorSeat, action) };
}

export function createServer(services?: Services) {
  const app = Fastify({ bodyLimit: 16 * 1024 });
  app.get('/health', async () => ({ ok: true }));
  accountRoutes(app, services);
  app.get('/ready', async () => ({ kernel: content.ruleset, contentVersion: content.version }));
  return app;
}
