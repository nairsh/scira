import { createClient } from 'redis';

let publisher: ReturnType<typeof createClient> | null = null;
let subscriber: ReturnType<typeof createClient> | null = null;

// TCP keepalives + reconnect: without them, a Tailscale/NAT idle timeout
// silently drops the socket and the client has no way to know — the next
// publish/subscribe call just hangs (minutes) waiting on a dead connection
// instead of erroring and reconnecting. Same fix as lib/db/index.ts.
function makeClient() {
  const client = createClient({
    url: process.env.REDIS_URL,
    socket: {
      keepAlive: true,
      keepAliveInitialDelay: 10_000,
      reconnectStrategy: (retries) => Math.min(retries * 100, 3_000),
    },
  });
  client.on('error', (err) => console.error('[redis] client error:', err.message));
  return client;
}

export async function getResumableStreamClients() {
  if (!process.env.REDIS_URL) return null;

  if (!publisher) {
    publisher = makeClient();
    await publisher.connect();
  }
  if (!subscriber) {
    subscriber = makeClient();
    await subscriber.connect();
  }

  return { publisher, subscriber };
}
