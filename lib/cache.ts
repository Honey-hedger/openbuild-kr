import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdmin, logDbError } from "./supabase";

/**
 * Server cache seam.
 * - No Supabase env: an in-process memory cache with TTL (same as before).
 * - SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY set: L1 memory + L2 `public.api_cache`.
 *   Any L2 error or timeout is swallowed and the request carries on with L1 only.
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

/** A shared second-level store. Implementations may throw; the tiered cache contains it. */
export interface RemoteCache {
  get(key: string, signal: AbortSignal): Promise<{ value: unknown; expiresAt: number } | undefined>;
  set(key: string, value: unknown, expiresAt: number, signal: AbortSignal): Promise<void>;
  delete(key: string, signal: AbortSignal): Promise<void>;
}

export const REMOTE_KEY_MAX = 512;
export const REMOTE_VALUE_MAX_BYTES = 512_000;

type TieredOptions = {
  l1?: CacheStore;
  remote: RemoteCache;
  now?: () => number;
  /** Per remote call. Keeps a slow database from slowing every page. */
  timeoutMs?: number;
  /** After a remote failure, skip the remote for this long. */
  cooldownMs?: number;
  /** Longest an L2 hit is copied into L1. */
  l1MaxTtlMs?: number;
  onError?: (where: string, error: unknown) => void;
};

export function createTieredCache(options: TieredOptions): CacheStore {
  const l1 = options.l1 ?? createMemoryCache({ maxEntries: 300 });
  const remote = options.remote;
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? 1_500;
  const cooldownMs = options.cooldownMs ?? 30_000;
  const l1MaxTtlMs = options.l1MaxTtlMs ?? 5 * 60_000;
  const onError = options.onError ?? logDbError;
  let pausedUntil = 0;

  async function guarded<T>(where: string, run: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> {
    if (now() < pausedUntil) return undefined;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(Object.assign(new Error("remote cache timeout"), { name: "TimeoutError" }));
        }, timeoutMs);
      });
      return await Promise.race([run(controller.signal), timeout]);
    } catch (error) {
      pausedUntil = now() + cooldownMs;
      onError(`cache ${where}`, error);
      return undefined;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  const remoteOk = (key: string) => key.length > 0 && key.length <= REMOTE_KEY_MAX;

  return {
    async get<T>(key: string) {
      const local = await l1.get<T>(key);
      if (local !== undefined) return local;
      if (!remoteOk(key)) return undefined;
      const hit = await guarded("get", (signal) => remote.get(key, signal));
      if (!hit) return undefined;
      const left = hit.expiresAt - now();
      if (!(left > 0)) return undefined;
      await l1.set(key, hit.value, Math.min(left, l1MaxTtlMs));
      return hit.value as T;
    },
    async set<T>(key: string, value: T, ttlMs: number) {
      if (!(ttlMs > 0)) return;
      await l1.set(key, value, ttlMs);
      if (!remoteOk(key)) return;
      let size: number;
      try {
        const text = JSON.stringify(value);
        if (text === undefined) return;
        size = new TextEncoder().encode(text).byteLength;
      } catch {
        return;
      }
      if (size > REMOTE_VALUE_MAX_BYTES) return;
      await guarded("set", (signal) => remote.set(key, value, now() + ttlMs, signal));
    },
    async delete(key: string) {
      await l1.delete(key);
      if (!remoteOk(key)) return;
      await guarded("delete", (signal) => remote.delete(key, signal));
    },
  };
}

/** `public.api_cache` as a RemoteCache. Expired rows are ignored and cleaned up now and then. */
export function supabaseRemoteCache(client: SupabaseClient, options: { purgeEvery?: number } = {}): RemoteCache {
  const purgeEvery = Math.max(1, options.purgeEvery ?? 200);
  let writes = 0;
  return {
    async get(key, signal) {
      const { data, error } = await client
        .from("api_cache")
        .select("value, expires_at")
        .eq("key", key)
        .gt("expires_at", new Date().toISOString())
        .abortSignal(signal)
        .maybeSingle();
      if (error) throw error;
      if (!data) return undefined;
      const expiresAt = Date.parse(String(data.expires_at));
      if (!Number.isFinite(expiresAt)) return undefined;
      return { value: data.value as unknown, expiresAt };
    },
    async set(key, value, expiresAt, signal) {
      const { error } = await client
        .from("api_cache")
        .upsert({ key, value, expires_at: new Date(expiresAt).toISOString(), updated_at: new Date().toISOString() })
        .abortSignal(signal);
      if (error) throw error;
      writes += 1;
      if (writes % purgeEvery === 0) {
        void Promise.resolve(client.rpc("purge_expired_api_cache")).then(
          ({ error: purgeError }) => {
            if (purgeError) logDbError("cache purge", purgeError);
          },
          (purgeError: unknown) => logDbError("cache purge", purgeError),
        );
      }
    },
    async delete(key, signal) {
      const { error } = await client.from("api_cache").delete().eq("key", key).abortSignal(signal);
      if (error) throw error;
    },
  };
}

/**
 * L1 memory + L2 Supabase when a client is available; plain memory cache otherwise.
 * Pass `client: null` to force the memory-only path (tests, or no env).
 */
export function createSupabaseCache(
  options: { client?: SupabaseClient | null; maxEntries?: number; timeoutMs?: number } = {},
): CacheStore {
  const client = options.client === undefined ? getSupabaseAdmin() : options.client;
  const l1 = createMemoryCache({ maxEntries: options.maxEntries ?? 300 });
  if (!client) return l1;
  return createTieredCache({ l1, remote: supabaseRemoteCache(client), timeoutMs: options.timeoutMs });
}

/** The store the app uses: memory only, or memory + Supabase when the env is set. */
export const serverCache: CacheStore = createSupabaseCache({ maxEntries: 300 });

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
