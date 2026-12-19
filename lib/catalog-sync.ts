import { isSafeRepoName } from "./github-name";

/**
 * Pure helpers for scripts/sync-github-stars.ts. The script does the I/O; this file decides
 * what to ask GitHub and what to write back, so it can be tested without a network.
 */

export const SEARCH_QUERY_MAX = 240;
export const SEARCH_REPOS_PER_QUERY = 7;

/** Packs `repo:owner/name` qualifiers into as few search queries as GitHub allows. */
export function searchQueriesFor(fullNames: readonly string[]): string[] {
  const queries: string[] = [];
  let current: string[] = [];
  for (const name of fullNames) {
    if (!isSafeRepoName(name)) continue;
    const next = [...current, `repo:${name}`];
    if (current.length > 0 && (next.join(" ").length > SEARCH_QUERY_MAX || next.length > SEARCH_REPOS_PER_QUERY)) {
      queries.push(current.join(" "));
      current = [`repo:${name}`];
    } else {
      current = next;
    }
  }
  if (current.length > 0) queries.push(current.join(" "));
  return queries;
}

export type GithubMeta = {
  fullName: string;
  stars: number;
  language: string | null;
  license: string | null;
  pushedAt: string | null;
  defaultBranch: string;
  archived: boolean;
  isPrivate: boolean;
};

/** Reads one item of a GitHub search or /repos response. Returns null for anything malformed. */
export function parseGithubMeta(item: unknown): GithubMeta | null {
  if (!item || typeof item !== "object") return null;
  const r = item as Record<string, unknown>;
  const fullName = typeof r.full_name === "string" && isSafeRepoName(r.full_name) ? r.full_name : null;
  if (!fullName) return null;
  const license = r.license && typeof r.license === "object" ? (r.license as Record<string, unknown>).spdx_id : null;
  const branch = typeof r.default_branch === "string" && /^[A-Za-z0-9._/-]{1,100}$/.test(r.default_branch) ? r.default_branch : "main";
  const pushed = typeof r.pushed_at === "string" && /^\d{4}-\d{2}-\d{2}/.test(r.pushed_at) ? r.pushed_at.slice(0, 10) : null;
  return {
    fullName,
    stars: typeof r.stargazers_count === "number" && r.stargazers_count >= 0 ? Math.floor(r.stargazers_count) : 0,
    language: typeof r.language === "string" && r.language.length <= 64 ? r.language : null,
    // GitHub answers NOASSERTION when it cannot detect a license; store that as unknown.
    license: typeof license === "string" && license !== "NOASSERTION" && license.length <= 64 ? license : null,
    pushedAt: pushed,
    defaultBranch: branch,
    archived: r.archived === true,
    isPrivate: r.private === true || r.visibility === "private",
  };
}

export type SyncUpdate = {
  full_name: string;
  stars: number;
  language: string | null;
  license: string | null;
  pushed_at: string | null;
  default_branch: string;
};

export type SyncWarning = { fullName: string; kind: "missing" | "private" | "archived" | "renamed"; detail?: string };

export type SyncPlan = { updates: SyncUpdate[]; warnings: SyncWarning[] };

/**
 * Matches GitHub answers to catalog names (case-insensitive) and builds the metadata updates.
 * Repos GitHub did not return are reported as missing; the caller may look them up one by one
 * to tell a rename (moved) from a deletion or a private repo.
 */
export function planSync(catalog: readonly string[], found: readonly GithubMeta[]): SyncPlan {
  const byLower = new Map(found.map((meta) => [meta.fullName.toLowerCase(), meta]));
  const updates: SyncUpdate[] = [];
  const warnings: SyncWarning[] = [];
  for (const fullName of catalog) {
    const meta = byLower.get(fullName.toLowerCase());
    if (!meta) {
      warnings.push({ fullName, kind: "missing" });
      continue;
    }
    if (meta.isPrivate) {
      warnings.push({ fullName, kind: "private" });
      continue;
    }
    if (meta.archived) warnings.push({ fullName, kind: "archived" });
    updates.push({
      full_name: fullName,
      stars: meta.stars,
      language: meta.language,
      license: meta.license,
      pushed_at: meta.pushedAt,
      default_branch: meta.defaultBranch,
    });
  }
  return { updates, warnings };
}

/** Wait before the next GitHub call. Search allows 30/min with a token and 10/min without. */
export function searchPauseMs(authenticated: boolean): number {
  return authenticated ? 2_100 : 6_500;
}

/** Seconds to wait after a rate-limited answer, capped so a script never sleeps for an hour. */
export function rateLimitWaitMs(headers: Headers, now = Date.now(), capMs = 65_000): number {
  const retryAfter = Number(headers.get("retry-after"));
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter * 1000, capMs);
  const reset = Number(headers.get("x-ratelimit-reset"));
  if (Number.isFinite(reset) && reset > 0) return Math.min(Math.max(reset * 1000 - now, 1_000), capMs);
  return Math.min(30_000, capMs);
}
