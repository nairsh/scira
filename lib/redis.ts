import { createClient } from 'redis';

let publisher: ReturnType<typeof createClient> | null = null;
let subscriber: ReturnType<typeof createClient> | null = null;
let clientsPromise: Promise<{
  publisher: ReturnType<typeof createClient>;
  subscriber: ReturnType<typeof createClient>;
}> | null = null;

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
      connectTimeout: 5_000,
      // Fail a warm-up promptly when Redis is unreachable. A later request can
      // call connect again; retrying forever here creates log spam and keeps a
      // broken background socket alive for the lifetime of the process.
      reconnectStrategy: (retries) => (retries > 3 ? false : Math.min(retries * 100, 1_000)),
    },
  });
  client.on('error', (err) => console.error('[redis] client error:', err.message));
  return client;
}

export async function getResumableStreamClients() {
  if (!process.env.REDIS_URL) return null;

  if (!clientsPromise) {
    clientsPromise = (async () => {
      publisher ??= makeClient();
      subscriber ??= makeClient();
      await Promise.all([
        publisher.isOpen ? Promise.resolve() : publisher.connect(),
        subscriber.isOpen ? Promise.resolve() : subscriber.connect(),
      ]);
      return { publisher, subscriber };
    })().catch((error) => {
      clientsPromise = null;
      throw error;
    });
  }

  return clientsPromise;
}

export async function warmResumableStreamClients(): Promise<void> {
  await getResumableStreamClients();
}
