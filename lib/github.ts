import "server-only";

import { isSafeRepoName, publicRepoUrl } from "./github-name";
import { cached } from "./cache";
import { githubGet, hasUsableGithubToken } from "./github-client";
import { readJsonLimited } from "./read-limited";

export { isSafeRepoName, publicRepoUrl };

export type LiveRepo = {
  fullName: string;
  description: string;
  stars: number;
  pushedAt: string;
  license: string | null;
  language: string | null;
  topics: string[];
  archived: boolean;
  fork: boolean;
  url: string;
};

export type SearchOutcome =
  | { ok: true; repos: LiveRepo[] }
  | { ok: false; reason: "rate" | "auth" | "error" };

const POSITIVE_TTL = 10 * 60 * 1000;
const NEGATIVE_TTL = 60 * 1000;
const STATS_TTL = 10 * 60 * 1000;

export function buildSearchQueries(keywords: string[]): string[] {
  const terms = keywords.filter(Boolean);
  if (terms.length === 0) return [];
  const since = "2025-12-01";
  return [
    `${terms.join(" ")} in:name,description,readme stars:>=200 archived:false fork:false is:public pushed:>=${since}`,
    `${terms.slice(0, 2).join(" ")} in:name,description,readme stars:>=200 archived:false fork:false is:public`,
    `${terms[0]} stars:>=200 archived:false fork:false is:public`,
  ];
}

export function parseLiveRepo(value: unknown): LiveRepo | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (typeof item.full_name !== "string" || !isSafeRepoName(item.full_name)) return null;
  const url = publicRepoUrl(item.full_name);
  if (!url) return null;
  const license = item.license && typeof item.license === "object"
    ? (item.license as { spdx_id?: unknown }).spdx_id
    : null;
  const topics = Array.isArray(item.topics)
    ? item.topics.filter((topic): topic is string => typeof topic === "string")
    : [];
  return {
    fullName: item.full_name,
    description: typeof item.description === "string" ? item.description : "",
    stars: typeof item.stargazers_count === "number" ? item.stargazers_count : 0,
    pushedAt: typeof item.pushed_at === "string" ? item.pushed_at.slice(0, 10) : "",
    license: typeof license === "string" && license !== "NOASSERTION" ? license : null,
    language: typeof item.language === "string" ? item.language : null,
    topics,
    archived: item.archived === true,
    fork: item.fork === true,
    url,
  };
}

async function searchOnce(query: string, signal?: AbortSignal): Promise<SearchOutcome> {
  const params = new URLSearchParams({ q: query, sort: "stars", order: "desc", per_page: "8" });
  try {
    return await cached<SearchOutcome>(
      `gh:search:${query}`,
      (outcome) => (outcome.ok ? POSITIVE_TTL : NEGATIVE_TTL),
      async () => {
        const { response } = await githubGet(`/search/repositories?${params.toString()}`, { signal });
        if (response.status === 401) return { ok: false, reason: "auth" };
        if (response.status === 403 || response.status === 429) return { ok: false, reason: "rate" };
        if (!response.ok) return { ok: false, reason: "error" };
        const payload = (await readJsonLimited(response)) as { items?: unknown };
        const repos = Array.isArray(payload.items)
          ? payload.items
              .map(parseLiveRepo)
              .filter((repo): repo is LiveRepo => repo !== null && !repo.archived && !repo.fork)
          : [];
        return { ok: true, repos };
      },
    );
  } catch (error) {
    // Timeouts and network errors are not cached.
    console.error("github search failed", error instanceof Error ? error.name : "error");
    return { ok: false, reason: "error" };
  }
}

export async function searchGitHub(keywords: string[], signal?: AbortSignal): Promise<SearchOutcome> {
  const attempts = buildSearchQueries(keywords);
  if (attempts.length === 0) return { ok: true, repos: [] };

  let lastEmpty: SearchOutcome = { ok: true, repos: [] };
  for (const attempt of attempts) {
    if (signal?.aborted) return { ok: false, reason: "error" };
    const outcome = await searchOnce(attempt, signal);
    if (!outcome.ok) return outcome;
    if (outcome.repos.length > 0) return outcome;
    lastEmpty = outcome;
  }
  return lastEmpty;
}

type RepoStats = { stars: number; pushedAt: string } | null;

/** Refreshes stars and last push for picked repos. Only with a working token, to save the anonymous quota. */
export async function hydrateRepos(
  names: string[],
  signal?: AbortSignal,
): Promise<Map<string, { stars: number; pushedAt: string }>> {
  const fresh = new Map<string, { stars: number; pushedAt: string }>();
  if (!hasUsableGithubToken()) return fresh;

  await Promise.all(
    names.map(async (name) => {
      if (!isSafeRepoName(name) || signal?.aborted) return;
      try {
        const stats = await cached<RepoStats>(
          `gh:stats:${name.toLowerCase()}`,
          (value) => (value ? STATS_TTL : NEGATIVE_TTL),
          async () => {
            const { response } = await githubGet(`/repos/${name}`, { signal });
            if (!response.ok) return null;
            const data = (await readJsonLimited(response)) as { stargazers_count?: unknown; pushed_at?: unknown };
            if (typeof data.stargazers_count !== "number" || typeof data.pushed_at !== "string") return null;
            return { stars: data.stargazers_count, pushedAt: data.pushed_at.slice(0, 10) };
          },
        );
        if (stats) fresh.set(name, stats);
      } catch (error) {
        console.error("github hydrate failed", error instanceof Error ? error.name : "error");
      }
    }),
  );

  return fresh;
}
