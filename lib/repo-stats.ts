import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createMemoryCache } from "./cache";
import { toRepoStat, type RepoStat, type StatEvent, type SubmissionInput } from "./db-input";
import { githubGet, type GithubFetch } from "./github-client";
import { isSafeRepoName } from "./github-name";
import { readJsonLimited } from "./read-limited";
import { getSupabaseAdmin, logDbError } from "./supabase";

/**
 * Anonymous counts and repository suggestions.
 * Only a repository name, an event type, and a short reason ever reach the database.
 * No IP address, header, key, or visitor id is written.
 */

type Client = SupabaseClient | null;
const DB_TIMEOUT_MS = 2_500;

// Read results are kept briefly in memory so a busy page does not hit the database on every view.
const readCache = createMemoryCache({ maxEntries: 500 });
const READ_TTL_MS = 30_000;

function client(override?: Client): Client {
  return override === undefined ? getSupabaseAdmin() : override;
}

export type StatsRead<T> = { enabled: boolean } & T;

export async function readRepoStat(fullName: string, override?: Client): Promise<StatsRead<{ repo: RepoStat | null }>> {
  const db = client(override);
  if (!db) return { enabled: false, repo: null };
  const key = `stat:${fullName}`;
  const hit = await readCache.get<RepoStat | null>(key);
  if (hit !== undefined) return { enabled: true, repo: hit };
  try {
    const { data, error } = await db
      .from("repo_stats")
      .select("full_name, view_count, bookmark_count, guide_count")
      .eq("full_name", fullName)
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    const repo = data ? toRepoStat(data) : null;
    await readCache.set(key, repo, READ_TTL_MS);
    return { enabled: true, repo };
  } catch (error) {
    // Configured but failing: show nothing this time, without telling the browser to stop asking.
    logDbError("stats read", error);
    return { enabled: true, repo: null };
  }
}

export async function readTopStats(limit: number, override?: Client): Promise<StatsRead<{ top: RepoStat[] }>> {
  const db = client(override);
  if (!db) return { enabled: false, top: [] };
  const key = `top:${limit}`;
  const hit = await readCache.get<RepoStat[]>(key);
  if (hit !== undefined) return { enabled: true, top: hit };
  try {
    const { data, error } = await db
      .from("repo_stats")
      .select("full_name, view_count, bookmark_count, guide_count")
      .order("view_count", { ascending: false })
      .order("full_name", { ascending: true })
      .limit(limit)
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    if (error) throw error;
    const top = (Array.isArray(data) ? data : []).map(toRepoStat).filter((row): row is RepoStat => row !== null);
    await readCache.set(key, top, READ_TTL_MS);
    return { enabled: true, top };
  } catch (error) {
    logDbError("stats top", error);
    return { enabled: true, top: [] };
  }
}

/** Returns whether the count was stored. Never throws. */
export async function recordRepoEvent(fullName: string, event: StatEvent, override?: Client): Promise<boolean> {
  const db = client(override);
  if (!db) return false;
  try {
    const { error } = await db
      .rpc("increment_repo_stat", { p_full_name: fullName, p_field: event })
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    if (error) throw error;
    await readCache.delete(`stat:${fullName}`);
    return true;
  } catch (error) {
    logDbError("stats write", error);
    return false;
  }
}

export type SubmissionResult = "saved" | "duplicate" | "disabled" | "failed";

export async function saveSubmission(input: SubmissionInput, override?: Client): Promise<SubmissionResult> {
  const db = client(override);
  if (!db) return "disabled";
  try {
    const { error } = await db
      .from("repo_submissions")
      .insert({ repo_url: input.repoUrl, full_name: input.fullName, reason: input.reason, status: "pending" })
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    if (error) {
      if (error.code === "23505") return "duplicate";
      throw error;
    }
    return "saved";
  } catch (error) {
    logDbError("submission insert", error);
    return "failed";
  }
}

/**
 * Drops repeat events from the same visitor for a while, in memory only.
 * The key is used for the lookup and then forgotten; it is never written anywhere.
 */
export function createEventDeduper(options: { windowMs?: number; maxEntries?: number; now?: () => number } = {}) {
  const windowMs = options.windowMs ?? 10 * 60_000;
  const maxEntries = options.maxEntries ?? 20_000;
  const now = options.now ?? Date.now;
  const seen = new Map<string, number>();
  return {
    firstTime(key: string): boolean {
      const at = now();
      const last = seen.get(key);
      if (last !== undefined && at - last < windowMs) return false;
      seen.delete(key);
      seen.set(key, at);
      while (seen.size > maxEntries) {
        const oldest = seen.keys().next().value;
        if (oldest === undefined) break;
        seen.delete(oldest);
      }
      return true;
    },
  };
}

export type PublicRepoCheck = { status: "public"; fullName: string } | { status: "missing" } | { status: "unknown" };

/**
 * Confirms a suggested repository is public on GitHub. A 404 or a private repo is "missing".
 * If GitHub cannot be reached the answer is "unknown" and the suggestion still waits for review.
 */
export async function checkPublicRepo(
  fullName: string,
  options: { signal?: AbortSignal; fetcher?: GithubFetch } = {},
): Promise<PublicRepoCheck> {
  try {
    const { response } = await githubGet(`/repos/${fullName}`, { signal: options.signal, timeoutMs: 5_000, fetcher: options.fetcher });
    if (response.status === 404) return { status: "missing" };
    if (!response.ok) return { status: "unknown" };
    const payload = (await readJsonLimited(response, 1_000_000)) as Record<string, unknown> | null;
    if (!payload || payload.private === true || payload.visibility === "private") return { status: "missing" };
    const canonical = typeof payload.full_name === "string" && isSafeRepoName(payload.full_name) ? payload.full_name : fullName;
    return { status: "public", fullName: canonical };
  } catch {
    return { status: "unknown" };
  }
}
