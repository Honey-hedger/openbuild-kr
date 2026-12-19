import { isSafeRepoName } from "./github-name";

/**
 * Input rules for /api/stats and /api/submissions. Pure functions, shared by routes and tests.
 * Nothing here accepts or keeps personal data: only a repository name, an event name,
 * and a short free-text reason.
 */

export const STAT_EVENTS = ["view", "bookmark", "guide"] as const;
export type StatEvent = (typeof STAT_EVENTS)[number];

export const TOP_DEFAULT = 10;
export const TOP_MAX = 50;
export const REASON_MIN = 5;
export const REASON_MAX = 300;
export const SUBMISSION_URL_MAX = 200;

export type RepoStat = { fullName: string; views: number; bookmarks: number; guides: number };

export function isStatEvent(value: unknown): value is StatEvent {
  return typeof value === "string" && (STAT_EVENTS as readonly string[]).includes(value);
}

function safeName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  if (name.length === 0 || name.length > 140) return null;
  return isSafeRepoName(name) ? name : null;
}

export function parseStatEventInput(body: unknown): { fullName: string; event: StatEvent } | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  const fullName = safeName(record.fullName);
  if (!fullName || !isStatEvent(record.event)) return null;
  return { fullName, event: record.event };
}

export type StatsQuery = { kind: "repo"; fullName: string } | { kind: "top"; limit: number };

export function parseStatsQuery(params: URLSearchParams): StatsQuery | null {
  const repo = params.get("repo");
  const top = params.get("top");
  if (repo !== null && top !== null) return null;
  if (repo !== null) {
    const fullName = safeName(repo);
    return fullName ? { kind: "repo", fullName } : null;
  }
  if (top !== null) {
    if (top === "") return { kind: "top", limit: TOP_DEFAULT };
    if (!/^\d{1,3}$/.test(top)) return null;
    const limit = Number(top);
    if (limit < 1) return null;
    return { kind: "top", limit: Math.min(limit, TOP_MAX) };
  }
  return null;
}

/**
 * Accepts only https://github.com/{owner}/{name}, with an optional trailing slash or `.git`.
 * Returns the canonical URL built from the validated name, never the raw input.
 */
export function parseGithubRepoUrl(value: unknown): { fullName: string; repoUrl: string } | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.length > SUBMISSION_URL_MAX) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") return null;
  if (url.port || url.username || url.password || url.search || url.hash) return null;
  const path = url.pathname.replace(/\/+$/, "").replace(/\.git$/, "");
  const parts = path.split("/").filter(Boolean);
  if (parts.length !== 2) return null;
  const fullName = `${parts[0]}/${parts[1]}`;
  if (fullName.length > 140 || !isSafeRepoName(fullName)) return null;
  return { fullName, repoUrl: `https://github.com/${fullName}` };
}

// Control characters (except plain spaces) and bidi overrides are not allowed in a reason.
const BAD_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/;

export function cleanReason(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (BAD_CHARS.test(value)) return null;
  const text = value.replace(/\s+/g, " ").trim();
  const length = [...text].length;
  if (length < REASON_MIN || length > REASON_MAX) return null;
  return text;
}

export type SubmissionInput = { repoUrl: string; fullName: string; reason: string };

export function parseSubmissionInput(body: unknown): { ok: true; value: SubmissionInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "입력 내용을 확인해 주세요." };
  }
  const record = body as Record<string, unknown>;
  const repo = parseGithubRepoUrl(record.repoUrl);
  if (!repo) {
    return { ok: false, error: "https://github.com/소유자/저장소 형식의 주소를 넣어 주세요." };
  }
  const reason = cleanReason(record.reason);
  if (!reason) {
    return { ok: false, error: `추천 이유는 ${REASON_MIN}자 이상 ${REASON_MAX}자 이하로 적어 주세요.` };
  }
  return { ok: true, value: { ...repo, reason } };
}

/** Turns a database row into a public count. Bad rows become zeros, never errors. */
export function toRepoStat(row: unknown): RepoStat | null {
  if (!row || typeof row !== "object") return null;
  const record = row as Record<string, unknown>;
  const fullName = typeof record.full_name === "string" ? record.full_name : "";
  if (!isSafeRepoName(fullName)) return null;
  const count = (value: unknown) => {
    const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : 0;
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  };
  return {
    fullName,
    views: count(record.view_count),
    bookmarks: count(record.bookmark_count),
    guides: count(record.guide_count),
  };
}
