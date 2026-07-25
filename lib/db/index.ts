import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { withReplicas } from 'drizzle-orm/pg-core';
import { serverEnv } from '@/env/server';
import * as schema from './schema';

// Pool factory with tuned settings.
// In development, cache on the global object to survive Next.js hot-module
// reloads — otherwise every reload leaks a pool and exhausts PgBouncer slots.
function makePool(connectionString: string, max = 10): Pool {
  const pool = new Pool({
    connectionString,
    max,
    // Retire idle connections after 60 s — well inside any NAT/VPN idle
    // timeout — so the pool never hands out a silently-dead socket.
    idleTimeoutMillis: 60_000,
    connectionTimeoutMillis: 5_000,
    allowExitOnIdle: false,
    // TCP keepalives: probes start after 10 s of idle, then every 5 s.
    // Keeps NAT/VPN (Tailscale) table entries alive so connections don't
    // silently die between requests ("Connection terminated unexpectedly").
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  });

  // Remove broken connections from the pool immediately so they are never
  // handed to a query. Without this the default error handler throws and
  // crashes the process.
  pool.on('error', (err, client) => {
    console.error('[pg-pool] idle client error — removing from pool:', err.message);
  });

  return pool;
}

declare global {
  // eslint-disable-next-line no-var
  var __pgPrimaryPool: Pool | undefined;
}

const primaryPool: Pool =
  process.env.NODE_ENV === 'production'
    ? makePool(serverEnv.DATABASE_URL)
    : (globalThis.__pgPrimaryPool ??= makePool(serverEnv.DATABASE_URL, 5));

export const maindb = drizzle(primaryPool, { schema });

export async function warmDatabasePool(connectionCount = 3): Promise<void> {
  const count = Math.max(1, Math.min(connectionCount, primaryPool.options.max));
  await Promise.all(Array.from({ length: count }, () => primaryPool.query('SELECT 1')));
}

// Read replicas are optional. In the self-hosted setup READ_DB_1/READ_DB_2 are
// unset — creating drizzle clients against undefined URLs yields broken
// connections that throw on every read (e.g. getLightweightUserAuth silently
// returning null, which drops chat persistence). Only wire up replicas when
// both URLs are actually configured; otherwise all reads use the primary.
const readReplicaUrls = [process.env.READ_DB_1, process.env.READ_DB_2].filter((url): url is string =>
  Boolean(url && url.trim()),
);

const replicas = readReplicaUrls.map((url) => drizzle(makePool(url), { schema }));

export const db =
  replicas.length > 0 ? withReplicas(maindb, replicas as [typeof maindb, ...(typeof maindb)[]]) : maindb;

// Export all database instances for cache invalidation
export const allDatabases = [maindb, ...replicas] as const;
