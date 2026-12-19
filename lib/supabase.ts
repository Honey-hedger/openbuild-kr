import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase admin client (service_role).
 *
 * - Reads only SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Never a NEXT_PUBLIC_* name, so the key
 *   cannot end up in the browser bundle.
 * - Returns null when either value is missing or malformed. Every caller must then fall back to the
 *   memory cache and static data (local dev, CI, or a deploy without Supabase yet).
 * - No session, no token refresh, no realtime: it is a plain server-to-database client.
 * - The key is never logged or returned. Errors are reported by code only.
 */

export type SupabaseConfig = { url: string; serviceRoleKey: string };

type Env = Record<string, string | undefined>;

export function readSupabaseConfig(env: Env = process.env): SupabaseConfig | null {
  const rawUrl = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!rawUrl || !key) return null;
  if (key.length < 20 || key.length > 2_000 || /\s/.test(key)) return null;

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
  if (url.username || url.password) return null;
  return { url: url.origin, serviceRoleKey: key };
}

export function isSupabaseConfigured(env: Env = process.env): boolean {
  return readSupabaseConfig(env) !== null;
}

export function createSupabaseAdmin(config: SupabaseConfig, fetcher?: typeof fetch): SupabaseClient {
  return createClient(config.url, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "x-client-info": "openbuild-kr-server" }, ...(fetcher ? { fetch: fetcher } : {}) },
    db: { schema: "public" },
  });
}

let admin: SupabaseClient | null | undefined;

/** The shared admin client, or null when Supabase is not configured. */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (admin !== undefined) return admin;
  const config = readSupabaseConfig();
  admin = config ? createSupabaseAdmin(config) : null;
  return admin;
}

/** Test hook: forget the memoized client so env changes are picked up. */
export function resetSupabaseAdmin(): void {
  admin = undefined;
}

/** Log a database failure without leaking keys, rows, or visitor input. */
export function logDbError(where: string, error: unknown): void {
  const code =
    error && typeof error === "object" && "code" in error && typeof error.code === "string" && error.code
      ? error.code.slice(0, 16)
      : error instanceof Error
        ? error.name
        : "error";
  console.warn(`supabase ${where} failed`, code);
}
