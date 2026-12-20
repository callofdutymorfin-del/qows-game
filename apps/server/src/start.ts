import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import { createServer, openFirebase } from './index.js';
import { retryDeletions } from './profiles.js';

const mode = process.argv[2] ?? 'production';
if (mode !== 'test' && mode !== 'demo' && mode !== 'production') throw new Error('Unknown mode');
const services = openFirebase(mode);
const app = createServer(services);
await app.register(fastifyStatic, {
  root: fileURLToPath(new URL('../../web/dist/client/', import.meta.url)),
});
app.setNotFoundHandler((request, reply) => {
  if (
    request.method === 'GET' &&
    !request.url.startsWith('/api/') &&
    request.headers.accept?.includes('text/html')
  )
    return reply.sendFile('index.html');
  return reply.code(404).send({ error: 'missing' });
});
async function sweep() {
  try {
    await retryDeletions(services.db, services.auth);
  } catch {
    console.warn('Account cleanup pending. Will retry.');
  }
}
await app.listen({ port: services.port, host: mode === 'production' ? '0.0.0.0' : '127.0.0.1' });
console.log('QOWS', services.origin);
void sweep();
const timer = setInterval(sweep, 60000);
async function stop() {
  clearInterval(timer);
  await app.close();
  await services.close();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
