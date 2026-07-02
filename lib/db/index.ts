import { drizzle } from 'drizzle-orm/node-postgres';
import { withReplicas } from 'drizzle-orm/pg-core';
import { serverEnv } from '@/env/server';
import * as schema from './schema';

export const maindb = drizzle(serverEnv.DATABASE_URL, {
  schema,
});

// Read replicas are optional. In the self-hosted setup READ_DB_1/READ_DB_2 are
// unset — creating drizzle clients against undefined URLs yields broken
// connections that throw on every read (e.g. getLightweightUserAuth silently
// returning null, which drops chat persistence). Only wire up replicas when
// both URLs are actually configured; otherwise all reads use the primary.
const readReplicaUrls = [process.env.READ_DB_1, process.env.READ_DB_2].filter(
  (url): url is string => Boolean(url && url.trim()),
);

const replicas = readReplicaUrls.map((url) => drizzle(url, { schema }));

export const db = replicas.length > 0 ? withReplicas(maindb, replicas as [typeof maindb, ...(typeof maindb)[]]) : maindb;

// Export all database instances for cache invalidation
export const allDatabases = [maindb, ...replicas] as const;
