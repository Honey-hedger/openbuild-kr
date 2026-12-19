import "server-only";

import { readJsonLimited } from "./read-limited";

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

const SAFE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;
const cache = new Map<string, { at: number; value: SearchOutcome }>();
const POSITIVE_TTL = 10 * 60 * 1000;
const NEGATIVE_TTL = 60 * 1000;

export function isSafeRepoName(name: string): boolean {
  if (!SAFE_NAME.test(name)) return false;
  return name.split("/").every((part) => part !== "." && part !== ".." && !part.includes(".."));
}

export function publicRepoUrl(fullName: string): string | null {
  if (!isSafeRepoName(fullName)) return null;
  return `https://github.com/${fullName}`;
}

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

function githubToken(): string | null {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token || /[\r\n]/.test(token)) return null;
  return token;
}

function githubHeaders(token: string | null): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "openbuild-kr",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function readCache(key: string): SearchOutcome | null {
  const hit = cache.get(key);
  if (!hit) return null;
  const ttl = hit.value.ok ? POSITIVE_TTL : NEGATIVE_TTL;
  if (Date.now() - hit.at > ttl) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function writeCache(key: string, value: SearchOutcome) {
  if (cache.size > 40) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), value });
}

function combineSignals(parent: AbortSignal | undefined, ms: number): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  if (!parent) return timeout;
  return AbortSignal.any([parent, timeout]);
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

async function searchOnce(query: string, token: string | null, signal?: AbortSignal): Promise<SearchOutcome> {
  const cached = readCache(query);
  if (cached) return cached;

  const params = new URLSearchParams({
    q: query,
    sort: "stars",
    order: "desc",
    per_page: "8",
  });

  try {
    const response = await fetch(`https://api.github.com/search/repositories?${params.toString()}`, {
      headers: githubHeaders(token),
      cache: "no-store",
      signal: combineSignals(signal, 8000),
    });

    if (response.status === 401) {
      const outcome: SearchOutcome = { ok: false, reason: "auth" };
      writeCache(query, outcome);
      return outcome;
    }
    if (response.status === 403 || response.status === 429) {
      const outcome: SearchOutcome = { ok: false, reason: "rate" };
      writeCache(query, outcome);
      return outcome;
    }
    if (!response.ok) {
      const outcome: SearchOutcome = { ok: false, reason: "error" };
      writeCache(query, outcome);
      return outcome;
    }

    const payload = (await readJsonLimited(response)) as { items?: unknown };
    const repos = Array.isArray(payload.items)
      ? payload.items
          .map(parseLiveRepo)
          .filter((repo): repo is LiveRepo => repo !== null && !repo.archived && !repo.fork)
      : [];
    const outcome: SearchOutcome = { ok: true, repos };
    writeCache(query, outcome);
    return outcome;
  } catch (error) {
    console.error("github search failed", error instanceof Error ? error.name : "error");
    return { ok: false, reason: "error" };
  }
}

export async function searchGitHub(keywords: string[], signal?: AbortSignal): Promise<SearchOutcome> {
  const token = githubToken();
  const attempts = buildSearchQueries(keywords);
  if (attempts.length === 0) return { ok: true, repos: [] };

  let lastEmpty: SearchOutcome = { ok: true, repos: [] };
  for (const attempt of attempts) {
    if (signal?.aborted) return { ok: false, reason: "error" };
    const outcome = await searchOnce(attempt, token, signal);
    if (!outcome.ok) return outcome;
    if (outcome.repos.length > 0) return outcome;
    lastEmpty = outcome;
  }
  return lastEmpty;
}

export async function hydrateRepos(
  names: string[],
  signal?: AbortSignal,
): Promise<Map<string, { stars: number; pushedAt: string }>> {
  const token = githubToken();
  const fresh = new Map<string, { stars: number; pushedAt: string }>();
  if (!token) return fresh;

  await Promise.all(
    names.map(async (name) => {
      if (!isSafeRepoName(name) || signal?.aborted) return;
      try {
        const response = await fetch(`https://api.github.com/repos/${name}`, {
          headers: githubHeaders(token),
          cache: "no-store",
          signal: combineSignals(signal, 8000),
        });
        if (!response.ok) return;
        const data = (await readJsonLimited(response)) as { stargazers_count?: unknown; pushed_at?: unknown };
        if (typeof data.stargazers_count !== "number" || typeof data.pushed_at !== "string") return;
        fresh.set(name, { stars: data.stargazers_count, pushedAt: data.pushed_at.slice(0, 10) });
      } catch (error) {
        console.error("github hydrate failed", error instanceof Error ? error.name : "error");
      }
    }),
  );

  return fresh;
}
