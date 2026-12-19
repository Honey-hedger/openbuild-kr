import "server-only";

/**
 * Server cache seam. Today it is an in-process memory cache with TTL.
 * Phase 2 can swap `serverCache` for a Supabase/Postgres-backed store with the same interface.
 *
 * Rules for anything stored here (SECURITY.md): public data only. Never cache visitor API keys,
 * LLM output made with a visitor key, request headers, or the GitHub token.
 */
export interface CacheStore {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T, ttlMs: number): Promise<void>;
  delete(key: string): Promise<void>;
}

type Entry = { value: unknown; expiresAt: number };

export function createMemoryCache(options: { maxEntries?: number; now?: () => number } = {}): CacheStore {
  const maxEntries = Math.max(1, options.maxEntries ?? 200);
  const now = options.now ?? Date.now;
  const entries = new Map<string, Entry>();

  return {
    async get<T>(key: string) {
      const hit = entries.get(key);
      if (!hit) return undefined;
      if (hit.expiresAt <= now()) {
        entries.delete(key);
        return undefined;
      }
      // Refresh recency so the map order stays least-recently-used first.
      entries.delete(key);
      entries.set(key, hit);
      return hit.value as T;
    },
    async set<T>(key: string, value: T, ttlMs: number) {
      if (!(ttlMs > 0)) return;
      entries.delete(key);
      while (entries.size >= maxEntries) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        entries.delete(oldest);
      }
      entries.set(key, { value, expiresAt: now() + ttlMs });
    },
    async delete(key: string) {
      entries.delete(key);
    },
  };
}

/** The store the app uses. Swap this one line to move to a shared database cache. */
export const serverCache: CacheStore = createMemoryCache({ maxEntries: 300 });

/**
 * Read-through helper. `ttlFor` picks a TTL from the loaded value, so failures can be cached briefly
 * (to avoid hammering GitHub during a rate limit) and successes for longer. Return 0 to skip caching.
 */
export async function cached<T>(
  key: string,
  ttlFor: (value: T) => number,
  load: () => Promise<T>,
  store: CacheStore = serverCache,
): Promise<T> {
  const hit = await store.get<T>(key);
  if (hit !== undefined) return hit;
  const value = await load();
  await store.set(key, value, ttlFor(value));
  return value;
}
