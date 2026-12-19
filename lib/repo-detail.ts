import "server-only";

import { isSafeRepoName, publicRepoUrl } from "./github-name";
import { resolveLlm, summarizeReadme } from "./llm";
import { buildReadmeSummaryPrompt, parseReadme } from "./readme-parse";
import { readJsonLimited, readTextLimited, ResponseTooLargeError } from "./read-limited";
import { seedByName } from "./seed-catalog";
import type { LlmStatus, RepoDetailResponse } from "./types";

const README_LIMIT = 256_000;
const META_LIMIT = 1_000_000;
const CACHE_TTL = 5 * 60 * 1000;
const cache = new Map<string, { at: number; value: RepoDetailResponse }>();

type RepoMeta = {
  fullName: string;
  description: string;
  stars: number;
  openIssues: number;
  license: string | null;
  defaultBranch: string;
  pushedAt: string | null;
  language: string | null;
  private: boolean;
};

function githubToken(): string | null {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token || /[\r\n]/.test(token)) return null;
  return token;
}

function githubHeaders(token: string | null, accept: string): HeadersInit {
  const headers: Record<string, string> = {
    Accept: accept,
    "User-Agent": "openbuild-kr",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function combineSignals(parent: AbortSignal | undefined, ms: number): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  if (!parent) return timeout;
  return AbortSignal.any([parent, timeout]);
}

function readCache(key: string): RepoDetailResponse | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function writeCache(key: string, value: RepoDetailResponse) {
  if (cache.size > 40) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), value });
}

function parseMeta(value: unknown): RepoMeta | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (typeof item.full_name !== "string" || !isSafeRepoName(item.full_name)) return null;
  if (item.private === true) return null;
  const license = item.license && typeof item.license === "object"
    ? (item.license as { spdx_id?: unknown }).spdx_id
    : null;
  return {
    fullName: item.full_name,
    description: typeof item.description === "string" ? item.description : "",
    stars: typeof item.stargazers_count === "number" ? item.stargazers_count : 0,
    openIssues: typeof item.open_issues_count === "number" ? item.open_issues_count : 0,
    license: typeof license === "string" && license !== "NOASSERTION" ? license : null,
    defaultBranch: typeof item.default_branch === "string" ? item.default_branch : "main",
    pushedAt: typeof item.pushed_at === "string" ? item.pushed_at.slice(0, 10) : null,
    language: typeof item.language === "string" ? item.language : null,
    private: item.private === true,
  };
}

async function fetchMeta(fullName: string, signal?: AbortSignal): Promise<RepoMeta | null> {
  const token = githubToken();
  const response = await fetch(`https://api.github.com/repos/${fullName}`, {
    headers: githubHeaders(token, "application/vnd.github+json"),
    cache: "no-store",
    signal: combineSignals(signal, 8000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`github meta ${response.status}`);
  const payload = await readJsonLimited(response, META_LIMIT);
  const meta = parseMeta(payload);
  if (!meta || meta.private) return null;
  return meta;
}

async function fetchReadme(fullName: string, signal?: AbortSignal): Promise<string> {
  const token = githubToken();
  const response = await fetch(`https://api.github.com/repos/${fullName}/readme`, {
    headers: githubHeaders(token, "application/vnd.github.raw+json"),
    cache: "no-store",
    signal: combineSignals(signal, 8000),
  });
  if (response.status === 404) return "";
  if (!response.ok) throw new Error(`github readme ${response.status}`);
  return readTextLimited(response, README_LIMIT);
}

export async function loadRepoDetail(
  fullName: string,
  headers: Headers,
  signal?: AbortSignal,
): Promise<RepoDetailResponse | { error: string; status: number }> {
  if (!isSafeRepoName(fullName)) {
    return { error: "저장소 이름을 확인해 주세요.", status: 400 };
  }
  const url = publicRepoUrl(fullName);
  if (!url) return { error: "저장소 이름을 확인해 주세요.", status: 400 };

  const cached = readCache(fullName.toLowerCase());
  const resolved = resolveLlm(headers);
  const cred = resolved.kind === "ready" ? resolved.cred : null;

  let base = cached;
  if (!base) {
    try {
      const meta = await fetchMeta(fullName, signal);
      if (!meta) return { error: "공개 저장소를 찾지 못했습니다.", status: 404 };
      let readme = "";
      try {
        readme = await fetchReadme(meta.fullName, signal);
      } catch (error) {
        if (!(error instanceof ResponseTooLargeError)) {
          console.error("readme fetch failed", error instanceof Error ? error.name : "error");
        }
      }
      const parsed = parseReadme(readme || meta.description);
      const seed = seedByName(meta.fullName);
      base = {
        fullName: meta.fullName,
        url,
        description: meta.description,
        stars: meta.stars,
        openIssues: meta.openIssues,
        license: meta.license ?? seed?.license ?? null,
        defaultBranch: meta.defaultBranch,
        pushedAt: meta.pushedAt,
        language: meta.language ?? seed?.language ?? null,
        parsed,
        summaryPrompt: buildReadmeSummaryPrompt(meta.fullName, parsed),
        aiSummary: null,
        llm: "off",
        curated: Boolean(seed),
        headlineKo: seed?.headlineKo ?? null,
        useCaseKo: seed?.useCaseKo ?? null,
        prosKo: seed?.prosKo ?? null,
        watchoutKo: seed?.watchoutKo ?? null,
        setupMinutes: seed?.setupMinutes ?? null,
        prerequisites: seed?.prerequisites ?? [],
      };
      writeCache(fullName.toLowerCase(), base);
    } catch (error) {
      if (signal?.aborted || (error instanceof Error && error.name === "TimeoutError")) {
        return { error: "요청 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.", status: 504 };
      }
      console.error("repo detail failed", error instanceof Error ? error.name : "error");
      return { error: "저장소 정보를 가져오지 못했습니다.", status: 502 };
    }
  }

  let llm: LlmStatus = resolved.kind === "invalid-user" ? "failed" : cred ? "failed" : "off";
  let aiSummary = null;
  if (cred && !signal?.aborted) {
    aiSummary = await summarizeReadme(cred, base.fullName, base.parsed.excerpt, signal);
    llm = aiSummary ? "on" : "failed";
  }

  return { ...base, aiSummary, llm };
}
