import "server-only";

import { classifyQuery, inferCategories, toGithubKeywords } from "./classify";
import { formatDate, formatStars } from "./format";
import { hydrateRepos, publicRepoUrl, searchGitHub, type LiveRepo, type SearchOutcome } from "./github";
import {
  interpretQuery,
  resolveLlm,
  summarizeRepos,
  type Interpretation,
  type LlmCred,
  type LlmResolution,
} from "./llm";
import { scoreRepo, type Scoreable } from "./score";
import { buildScratch } from "./scratch";
import { SEED_REPOS, seedByName, type SeedRepo } from "./seed-catalog";
import { stepPromptsFor } from "./step-prompts";
import type {
  Category,
  Difficulty,
  LlmStatus,
  ProjectCard,
  RecommendInput,
  RecommendResponse,
  RepoForm,
} from "./types";

const MIN_SCORE = 48;
const FIXED_NOW = () => new Date();

type Candidate = {
  scoreable: Scoreable;
  origin: "github" | "seed";
  card: Omit<ProjectCard, "stars" | "updatedAt"> & { stars: number | null; updatedAt: string | null };
};

export type RecommendDeps = {
  now: Date;
  search: (keywords: string[], signal?: AbortSignal) => Promise<SearchOutcome>;
  interpret: (cred: LlmCred, query: string, signal?: AbortSignal) => Promise<Interpretation | null>;
  summarize: (
    cred: LlmCred,
    repos: Array<{ fullName: string; description: string; language: string | null }>,
    signal?: AbortSignal,
  ) => Promise<Record<string, [string, string, string]> | null>;
  hydrate: (
    names: string[],
    signal?: AbortSignal,
  ) => Promise<Map<string, { stars: number; pushedAt: string }>>;
  resolve: (headers: Headers) => LlmResolution | null;
  signal?: AbortSignal;
  deadlineAt?: number;
};

const defaultDeps: RecommendDeps = {
  now: FIXED_NOW(),
  search: searchGitHub,
  interpret: interpretQuery,
  summarize: summarizeRepos,
  hydrate: hydrateRepos,
  resolve: resolveLlm,
};

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

function heuristicDifficulty(repo: LiveRepo): Difficulty {
  if (repo.stars > 80000) return "advanced";
  if (repo.stars < 4000) return "beginner";
  return "intermediate";
}

function starterFor(language: string | null, fullName: string): { install: string[]; run: string[]; files: string[] } {
  const name = fullName.split("/")[1] ?? "project";
  if (language === "Python") {
    return {
      install: ["python --version", "python -m venv .venv", "pip install -r requirements.txt"],
      run: [`git clone https://github.com/${fullName}.git`, `cd ${name}`],
      files: ["README.md", "requirements.txt"],
    };
  }
  if (language === "TypeScript" || language === "JavaScript") {
    return {
      install: ["node --version", "npm install"],
      run: [`git clone https://github.com/${fullName}.git`, `cd ${name}`],
      files: ["README.md", "package.json"],
    };
  }
  return {
    install: ["git --version"],
    run: [`git clone https://github.com/${fullName}.git`, `cd ${name}`],
    files: ["README.md"],
  };
}

function fallbackSummary(repo: LiveRepo): [string, string, string] {
  const language = repo.language ?? "공개";
  return [
    `${repo.fullName} 은 이번 GitHub 검색에서 찾은 ${language} 저장소입니다.`,
    `스타 ${formatStars(repo.stars)}, 최근 갱신 ${formatDate(repo.pushedAt) ?? "날짜 없음"}입니다.`,
    "기본 목록 밖의 저장소라 설치는 README의 현재 빠른 시작을 기준으로 안내합니다.",
  ];
}

function seedCandidate(repo: SeedRepo, live?: LiveRepo): Candidate {
  const stars = live?.stars ?? repo.stars;
  const pushedAt = live?.pushedAt || repo.pushedAt;
  return {
    origin: live ? "github" : "seed",
    scoreable: {
      fullName: repo.fullName,
      description: live?.description || repo.description,
      stars,
      pushedAt,
      categories: repo.categories,
      tags: unique([...repo.tags, ...(live?.topics ?? [])]),
      difficulty: repo.difficulty,
      form: repo.form,
      heavy: repo.heavy,
      needsPaidApi: repo.needsPaidApi,
      extraSetup: repo.extraSetup,
      curated: true,
      koreanText: [repo.headlineKo, repo.useCaseKo, repo.prosKo, repo.watchoutKo, ...repo.summaryKo].join(" "),
    },
    card: {
      kind: "repo",
      id: repo.fullName,
      title: repo.fullName,
      url: publicRepoUrl(repo.fullName),
      summaryKo: repo.summaryKo,
      difficulty: repo.difficulty,
      stars,
      updatedAt: pushedAt,
      license: repo.license,
      language: repo.language,
      form: repo.form,
      prerequisites: repo.prerequisites,
      stack: repo.stack,
      install: repo.install,
      run: repo.run,
      note: repo.note,
      files: repo.files,
      stepPrompts: stepPromptsFor(repo.fullName),
      headlineKo: repo.headlineKo,
      useCaseKo: repo.useCaseKo,
      prosKo: repo.prosKo,
      watchoutKo: repo.watchoutKo,
      setupMinutes: repo.setupMinutes,
      highlightsKo: repo.highlightsKo,
      categories: repo.categories,
    },
  };
}

function liveCandidate(repo: LiveRepo): Candidate {
  const categories = inferCategories(`${repo.description} ${repo.topics.join(" ")}`);
  const starter = starterFor(repo.language, repo.fullName);
  const form: RepoForm = repo.language === "Python" || repo.language === "TypeScript" ? "library" : "cli";
  return {
    origin: "github",
    scoreable: {
      fullName: repo.fullName,
      description: repo.description,
      stars: repo.stars,
      pushedAt: repo.pushedAt,
      categories,
      tags: repo.topics.map((topic) => topic.toLowerCase()),
      difficulty: heuristicDifficulty(repo),
      form,
      heavy: false,
      needsPaidApi: /openai|api key/i.test(repo.description),
      extraSetup: false,
      curated: false,
    },
    card: {
      kind: "repo",
      id: repo.fullName,
      title: repo.fullName,
      url: publicRepoUrl(repo.fullName),
      summaryKo: fallbackSummary(repo),
      difficulty: heuristicDifficulty(repo),
      stars: repo.stars,
      updatedAt: repo.pushedAt,
      license: repo.license,
      language: repo.language,
      form,
      prerequisites: [repo.language === "Python" ? "Python 3.11+" : repo.language === "TypeScript" ? "Node.js 20+" : "Git"],
      stack: [repo.language ?? "README의 언어", "Git"],
      install: starter.install,
      run: starter.run,
      note: "기본 목록에 없는 저장소입니다. 설치 명령은 README의 현재 빠른 시작을 기준으로 하세요.",
      files: starter.files,
      headlineKo: repo.description || `${repo.fullName} 공개 저장소`,
      useCaseKo: "기본 목록 밖의 실시간 검색 결과입니다. README를 열어 설치 방법을 확인하세요.",
      prosKo: `스타 ${formatStars(repo.stars)}개인 공개 저장소입니다.`,
      watchoutKo: "설치 명령은 README의 현재 빠른 시작을 기준으로 하세요.",
      setupMinutes: 20,
      highlightsKo: [
        repo.description || "GitHub 실시간 검색 결과",
        "준비 시간 약 20분",
        "설치 전 README 확인",
      ],
      categories,
    },
  };
}

function noticeFor(args: {
  source: RecommendResponse["source"];
  search: SearchOutcome;
  llm: LlmStatus;
  matched: boolean;
  category: Category;
}): string {
  const lead =
    !args.search.ok && args.search.reason === "rate"
      ? "GitHub 검색 한도에 걸려, 기본 목록에서 최근까지 갱신된 저장소를 골랐습니다."
      : !args.search.ok && args.search.reason === "auth"
        ? "GitHub 토큰이 거절되어, 기본 목록으로 골랐습니다."
        : !args.search.ok
          ? "GitHub 검색이 잠시 실패해, 기본 목록으로 골랐습니다."
          : args.source === "github"
            ? "GitHub에서 최근 활동과 스타를 보고 골랐습니다."
            : args.source === "mixed"
              ? "GitHub 실시간 결과와 기본 목록을 같이 보고 골랐습니다."
              : args.matched
                ? "GitHub 검색 결과가 조건과 덜 맞아, 기본 목록에서 골랐습니다."
                : "요청과 정확히 겹치는 저장소가 적어, 가까운 도구와 새로 만들기를 같이 보여 드립니다.";

  const llmNote =
    args.llm === "failed"
      ? " 연결한 AI로는 검색어를 다듬지 못해 기본 규칙으로 골랐습니다."
      : args.llm === "on"
        ? " AI로 영어 검색어를 다듬었습니다."
        : "";

  const scratchNote =
    args.category === "shopping"
      ? " 이 목적은 새로 만드는 계산기가 더 가볍습니다."
      : "";

  return `${lead}${llmNote}${scratchNote}`;
}

export async function recommend(
  input: RecommendInput,
  headers: Headers,
  overrides: Partial<RecommendDeps> = {},
): Promise<RecommendResponse> {
  const deps: RecommendDeps = {
    ...defaultDeps,
    ...overrides,
    now: overrides.now ?? new Date(),
  };
  const signal = deps.signal;
  const deadlineAt = deps.deadlineAt ?? Number.POSITIVE_INFINITY;
  const local = classifyQuery(input.query);
  const resolved = deps.resolve(headers) ?? { kind: "off" as const };
  const cred = resolved.kind === "ready" ? resolved.cred : null;
  const localKeywords = toGithubKeywords(local.keywords);

  const [searchResult, interpretation] = await Promise.all([
    deps.search(localKeywords, signal),
    cred ? deps.interpret(cred, input.query, signal) : Promise.resolve(null),
  ]);

  let keywords = local.keywords;
  let category = local.category;
  let extraCategories = local.extraCategories;

  if (interpretation) {
    const english = toGithubKeywords(interpretation.keywords);
    if (english.length > 0) keywords = unique([...english, ...local.keywords]).slice(0, 6);
    if (!local.matched && interpretation.category) category = interpretation.category;
    else if (interpretation.category && interpretation.category !== category && !extraCategories.includes(interpretation.category)) {
      extraCategories = [...extraCategories, interpretation.category];
    }
  }

  let search = searchResult;
  const interpretedKeywords = interpretation ? toGithubKeywords(interpretation.keywords) : [];
  if (
    search.ok &&
    search.repos.length === 0 &&
    interpretedKeywords.join(" ") !== localKeywords.join(" ") &&
    interpretedKeywords.length > 0
  ) {
    search = await deps.search(interpretedKeywords, signal);
  }

  const liveByName = new Map<string, LiveRepo>();
  if (search.ok) {
    for (const repo of search.repos) liveByName.set(repo.fullName.toLowerCase(), repo);
  }

  const candidates: Candidate[] = [];
  const seen = new Set<string>();

  for (const repo of SEED_REPOS) {
    const key = repo.fullName.toLowerCase();
    seen.add(key);
    candidates.push(seedCandidate(repo, liveByName.get(key)));
  }
  if (search.ok) {
    for (const repo of search.repos) {
      const key = repo.fullName.toLowerCase();
      if (seen.has(key) || seedByName(repo.fullName) || repo.stars < 80) continue;
      candidates.push(liveCandidate(repo));
    }
  }

  const ranked = candidates
    .map((candidate) => ({
      candidate,
      score: scoreRepo(candidate.scoreable, {
        category,
        extraCategories,
        keywords,
        tags: local.tags,
        where: input.where,
        experience: input.experience,
        ops: input.ops,
        now: deps.now,
      }),
    }))
    .sort((a, b) => b.score - a.score || b.candidate.scoreable.stars - a.candidate.scoreable.stars);

  const relevant = ranked.filter((item) => {
    const repo = item.candidate.scoreable;
    if (repo.categories.includes(category) || extraCategories.some((extra) => repo.categories.includes(extra))) {
      return true;
    }
    const haystack = `${repo.fullName} ${repo.description} ${repo.tags.join(" ")}`.toLowerCase();
    if (keywords.some((keyword) => keyword.length >= 3 && haystack.includes(keyword.toLowerCase()))) return true;
    return local.tags.some((tag) => repo.tags.includes(tag));
  });
  const pool = relevant.length >= 2 ? relevant : ranked;
  const qualified = pool.filter((item) => item.score >= MIN_SCORE);
  const sourcePool = qualified.length >= 2 ? qualified : pool;
  let picked = sourcePool.slice(0, 6);
  if (extraCategories.length > 0 && picked.length >= 3) {
    const coversExtra = picked.some((item) =>
      extraCategories.some((extra) => item.candidate.scoreable.categories.includes(extra)),
    );
    if (!coversExtra) {
      const extraHit = sourcePool.find(
        (item) =>
          item.score >= MIN_SCORE &&
          extraCategories.some((extra) => item.candidate.scoreable.categories.includes(extra)),
      );
      if (extraHit && !picked.includes(extraHit)) picked = [...picked.slice(0, 5), extraHit];
    }
  }

  const hydration = await deps.hydrate(
    picked.map((item) => item.candidate.card.id),
    signal,
  );
  let repos: ProjectCard[] = picked.map((item) => {
    const fresh = hydration.get(item.candidate.card.id);
    return {
      ...item.candidate.card,
      stars: fresh?.stars ?? item.candidate.card.stars,
      updatedAt: fresh?.pushedAt ?? item.candidate.card.updatedAt,
    };
  });

  if (cred && deadlineAt - Date.now() > 2_500 && !signal?.aborted) {
    const unknown = repos.filter((repo) => repo.kind === "repo" && !seedByName(repo.id));
    const descriptions = new Map(picked.map((item) => [item.candidate.card.id, item.candidate.scoreable.description]));
    if (unknown.length > 0) {
      const summaries = await deps.summarize(
        cred,
        unknown.map((repo) => ({
          fullName: repo.id,
          description: descriptions.get(repo.id) || repo.title,
          language: repo.language,
        })),
        signal,
      );
      if (summaries) {
        repos = repos.map((repo) =>
          summaries[repo.id] ? { ...repo, summaryKo: summaries[repo.id], summaryAi: true } : repo,
        );
      }
    }
  }

  const fromGitHub = picked.filter((item) => item.candidate.origin === "github").length;
  const source: RecommendResponse["source"] =
    fromGitHub === 0 ? "seed" : fromGitHub === picked.length ? "github" : "mixed";
  const preferScratch = category === "shopping" || !local.matched || (picked[0]?.score ?? 0) < 80;

  const llm: LlmStatus =
    resolved.kind === "invalid-user" ? "failed" : cred ? (interpretation ? "on" : "failed") : "off";

  return {
    keywords: toGithubKeywords(keywords),
    category,
    source,
    notice: noticeFor({ source, search, llm, matched: local.matched, category }),
    llm,
    preferScratch,
    repos,
    scratch: buildScratch({ ...input }, { ...local, category, extraCategories, keywords }),
  };
}
