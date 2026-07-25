import 'server-only';

import { eq } from 'drizzle-orm';
// Use the primary connection directly: the `db` replica wrapper points at
// READ_DB_* replicas that are unconfigured in the self-host setup.
import { maindb } from '@/lib/db';
import { userProviderKey } from '@/lib/db/schema';
import { encryptMcpCredentials, decryptMcpCredentials } from '@/lib/mcp/crypto';
import { PROVIDER_KEY_FIELDS, type ProviderApiKeys } from '@/lib/local-settings';

const PROVIDER_KEYS_CACHE_TTL_MS = 5 * 60 * 1000;
const PROVIDER_KEYS_CACHE_MAX = 500;
const providerKeysCache = new Map<string, { value: ProviderApiKeys; expiresAt: number }>();
const providerKeysInFlight = new Map<string, Promise<ProviderApiKeys>>();

function getCachedProviderKeys(userId: string): ProviderApiKeys | null {
  const entry = providerKeysCache.get(userId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    providerKeysCache.delete(userId);
    return null;
  }
  providerKeysCache.delete(userId);
  providerKeysCache.set(userId, entry);
  return { ...entry.value };
}

function setCachedProviderKeys(userId: string, value: ProviderApiKeys): void {
  providerKeysCache.delete(userId);
  providerKeysCache.set(userId, {
    value: { ...value },
    expiresAt: Date.now() + PROVIDER_KEYS_CACHE_TTL_MS,
  });
  if (providerKeysCache.size > PROVIDER_KEYS_CACHE_MAX) {
    const oldestKey = providerKeysCache.keys().next().value;
    if (oldestKey) providerKeysCache.delete(oldestKey);
  }
}

/**
 * Server-side storage for per-user provider API keys.
 *
 * Keys live encrypted (AES-256-GCM, reusing MCP_CREDENTIALS_ENCRYPTION_KEY) in
 * the `user_provider_key` table — never in the browser. Reads/writes go through
 * here so the encryption stays in one place.
 */

/** Keep only known key fields with non-empty string values. */
function sanitize(keys: ProviderApiKeys): ProviderApiKeys {
  const cleaned: ProviderApiKeys = {};
  for (const field of PROVIDER_KEY_FIELDS) {
    const value = keys[field.id];
    if (typeof value === 'string' && value.trim()) {
      cleaned[field.id] = value.trim();
    }
  }
  return cleaned;
}

/** Decrypted provider API keys for a user, or an empty object when none set. */
export async function getUserProviderKeys(userId: string): Promise<ProviderApiKeys> {
  if (!userId) return {};
  const cached = getCachedProviderKeys(userId);
  if (cached) return cached;

  const existingPromise = providerKeysInFlight.get(userId);
  if (existingPromise) return { ...(await existingPromise) };

  const loadPromise = (async () => {
    const rows = await maindb
      .select({ encryptedKeys: userProviderKey.encryptedKeys })
      .from(userProviderKey)
      .where(eq(userProviderKey.userId, userId))
      .limit(1);
    const row = rows[0];
    if (!row?.encryptedKeys) return {};
    try {
      const parsed = JSON.parse(decryptMcpCredentials(row.encryptedKeys));
      if (!parsed || typeof parsed !== 'object') return {};
      return sanitize(parsed as ProviderApiKeys);
    } catch {
      // Corrupt/undecryptable blob (e.g. rotated key) — treat as unset.
      return {};
    }
  })();

  providerKeysInFlight.set(userId, loadPromise);
  try {
    const loaded = await loadPromise;
    setCachedProviderKeys(userId, loaded);
    return { ...loaded };
  } finally {
    providerKeysInFlight.delete(userId);
  }
}

/** Encrypt and upsert a user's provider API keys. Clears the row when empty. */
export async function saveUserProviderKeys(userId: string, keys: ProviderApiKeys): Promise<void> {
  if (!userId) throw new Error('saveUserProviderKeys requires a userId');
  const cleaned = sanitize(keys);

  if (Object.keys(cleaned).length === 0) {
    await maindb.delete(userProviderKey).where(eq(userProviderKey.userId, userId));
    setCachedProviderKeys(userId, {});
    return;
  }

  const encryptedKeys = encryptMcpCredentials(JSON.stringify(cleaned));
  await maindb
    .insert(userProviderKey)
    .values({ userId, encryptedKeys })
    .onConflictDoUpdate({
      target: userProviderKey.userId,
      set: { encryptedKeys, updatedAt: new Date() },
    });
  setCachedProviderKeys(userId, cleaned);
}
