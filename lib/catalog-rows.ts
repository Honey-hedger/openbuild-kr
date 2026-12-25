import branches from "../data/repo-branches.json";
import { ERROR_PATTERNS, isErrorCategory, type ErrorPattern } from "./error-patterns";
import { galleryCategoryOf } from "./gallery";
import { isSafeRepoName } from "./github-name";
import { SEED_REPOS, type SeedRepo } from "./seed-catalog";
import type { GalleryCategory } from "./types";

/**
 * Database rows for public.curated_repos and public.error_patterns, built from the static catalog.
 * Pure (no server-only): shared by supabase/seed.sql generation, scripts/seed-db.ts and tests.
 */

export const SHELVES = ["pdf", "media", "finance", "automation", "agent", "productivity", "site", "selfhost"] as const;
export type Shelf = (typeof SHELVES)[number];

export const RUNTIME_ENVS = ["desktop", "docker", "python", "node", "ruby", "browser", "cli", "other"] as const;
export type RuntimeEnv = (typeof RUNTIME_ENVS)[number];

export type CuratedRepoRow = {
  full_name: string;
  name: string;
  owner: string;
  category: Shelf;
  categories: string[];
  title_ko: string;
  summary_ko: string;
  use_cases: string[];
  tags: string[];
  difficulty: "beginner" | "intermediate" | "advanced";
  runtime_env: RuntimeEnv;
  setup_minutes: number;
  license: string | null;
  language: string | null;
  stars: number;
  pushed_at: string | null;
  default_branch: string;
  url: string;
  featured: boolean;
};

export type ErrorPatternRow = {
  id: string;
  category: string;
  title_ko: string;
  pattern: string;
  match_keywords: string[];
  os: string;
  cause_ko: string;
  fix_steps_ko: string[];
  ai_fix_prompt_ko: string | null;
};

const BRANCHES = branches as Record<string, string>;
const FEATURED_PER_SHELF = 2;

export function isShelf(value: unknown): value is Shelf {
  return typeof value === "string" && (SHELVES as readonly string[]).includes(value);
}

/** Where the project mainly runs, from its prerequisites. Descriptive only. */
export function runtimeEnvOf(repo: Pick<SeedRepo, "prerequisites" | "form">): RuntimeEnv {
  const first = repo.prerequisites.map((item) => item.toLowerCase());
  const has = (needle: string) => first.some((item) => item.includes(needle));
  if (has("데스크톱 앱")) return "desktop";
  if (first[0]?.startsWith("docker")) return "docker";
  if (has("python")) return "python";
  if (has("node")) return "node";
  if (has("ruby")) return "ruby";
  if (has("docker")) return "docker";
  if (has("브라우저")) return "browser";
  if (repo.form === "cli") return "cli";
  return "other";
}

export function shelfOf(repo: Pick<SeedRepo, "categories" | "shelf">): Shelf {
  const shelf: GalleryCategory = galleryCategoryOf(repo.categories, repo.shelf);
  return isShelf(shelf) ? shelf : "productivity";
}

function featuredSet(repos: readonly SeedRepo[]): Set<string> {
  const byShelf = new Map<Shelf, SeedRepo[]>();
  for (const repo of repos) {
    const shelf = shelfOf(repo);
    byShelf.set(shelf, [...(byShelf.get(shelf) ?? []), repo]);
  }
  const featured = new Set<string>();
  for (const list of byShelf.values()) {
    [...list]
      .sort((a, b) => b.stars - a.stars || a.fullName.localeCompare(b.fullName))
      .slice(0, FEATURED_PER_SHELF)
      .forEach((repo) => featured.add(repo.fullName));
  }
  return featured;
}

export function toCuratedRow(repo: SeedRepo, featured = false): CuratedRepoRow {
  if (!isSafeRepoName(repo.fullName)) throw new Error(`unsafe repo name: ${repo.fullName}`);
  const [owner = "", name = ""] = repo.fullName.split("/");
  return {
    full_name: repo.fullName,
    name,
    owner,
    category: shelfOf(repo),
    categories: [...repo.categories],
    title_ko: repo.headlineKo,
    summary_ko: repo.summaryKo.join(" "),
    use_cases: [repo.useCaseKo],
    tags: [...repo.tags],
    difficulty: repo.difficulty,
    runtime_env: runtimeEnvOf(repo),
    setup_minutes: repo.setupMinutes,
    license: repo.license,
    language: repo.language || null,
    stars: Math.max(0, Math.round(repo.stars)),
    pushed_at: repo.pushedAt || null,
    default_branch: BRANCHES[repo.fullName] ?? "main",
    url: `https://github.com/${repo.fullName}`,
    featured,
  };
}

export function curatedRows(repos: readonly SeedRepo[] = SEED_REPOS): CuratedRepoRow[] {
  const featured = featuredSet(repos);
  return repos.map((repo) => toCuratedRow(repo, featured.has(repo.fullName)));
}

const ERROR_CATEGORY_PREFIXES: Array<[RegExp, string]> = [
  [/^(python|pip|venv|module)/, "python"],
  [/^(node|npm|npx|pnpm|yarn)/, "node"],
  [/^(git|github)/, "git"],
  [/^docker/, "docker"],
  [/^(port|address)/, "network"],
  [/^(permission|access|eacces)/, "permission"],
  [/^(env|api-key|key|token|auth|unauthorized|rate)/, "api"],
];

export function errorCategoryOf(id: string): string {
  for (const [pattern, category] of ERROR_CATEGORY_PREFIXES) if (pattern.test(id)) return category;
  return id.split("-")[0] || "general";
}

export function toErrorPatternRow(pattern: ErrorPattern): ErrorPatternRow {
  const keywords = pattern.matchKeywords.map((keyword) => keyword.trim()).filter(Boolean);
  return {
    id: pattern.id,
    category: pattern.category || errorCategoryOf(pattern.id),
    title_ko: pattern.titleKo,
    pattern: keywords.join("\n"),
    match_keywords: keywords,
    os: pattern.os || "all",
    cause_ko: pattern.plainCauseKo,
    fix_steps_ko: [...pattern.quickFixStepsKo],
    ai_fix_prompt_ko: pattern.aiFixPromptKo || null,
  };
}

export function errorPatternRows(patterns: readonly ErrorPattern[] = ERROR_PATTERNS): ErrorPatternRow[] {
  return patterns.map(toErrorPatternRow);
}

// ── SQL generation for supabase/seed.sql ─────────────────────────────────────

/**
 * Standard SQL string literal: single quotes doubled. Relies on standard_conforming_strings
 * (on by default since Postgres 9.1, and on Supabase), so backslashes are plain characters.
 */
export function sqlText(value: string | null): string {
  if (value === null) return "null";
  if (value.includes("\0")) throw new Error("NUL is not allowed in seed text");
  return `'${value.replaceAll("'", "''")}'`;
}

export function sqlArray(values: readonly string[]): string {
  if (values.length === 0) return "'{}'::text[]";
  return `array[${values.map(sqlText).join(", ")}]::text[]`;
}

const CURATED_COLUMNS = [
  "full_name", "name", "owner", "category", "categories", "title_ko", "summary_ko", "use_cases", "tags",
  "difficulty", "runtime_env", "setup_minutes", "license", "language", "stars", "pushed_at",
  "default_branch", "url", "featured",
] as const;

const ERROR_COLUMNS = [
  "id", "category", "title_ko", "pattern", "match_keywords", "os", "cause_ko", "fix_steps_ko", "ai_fix_prompt_ko",
] as const;

function curatedValues(row: CuratedRepoRow): string {
  return `(${[
    sqlText(row.full_name),
    sqlText(row.name),
    sqlText(row.owner),
    sqlText(row.category),
    sqlArray(row.categories),
    sqlText(row.title_ko),
    sqlText(row.summary_ko),
    sqlArray(row.use_cases),
    sqlArray(row.tags),
    sqlText(row.difficulty),
    sqlText(row.runtime_env),
    String(row.setup_minutes),
    sqlText(row.license),
    sqlText(row.language),
    String(row.stars),
    sqlText(row.pushed_at),
    sqlText(row.default_branch),
    sqlText(row.url),
    row.featured ? "true" : "false",
  ].join(", ")})`;
}

function errorValues(row: ErrorPatternRow): string {
  return `(${[
    sqlText(row.id),
    sqlText(row.category),
    sqlText(row.title_ko),
    sqlText(row.pattern),
    sqlArray(row.match_keywords),
    sqlText(row.os),
    sqlText(row.cause_ko),
    sqlArray(row.fix_steps_ko),
    sqlText(row.ai_fix_prompt_ko),
  ].join(", ")})`;
}

export function buildSeedSql(
  repos: readonly CuratedRepoRow[] = curatedRows(),
  errors: readonly ErrorPatternRow[] = errorPatternRows(),
): string {
  const updateCurated = CURATED_COLUMNS.filter((column) => column !== "full_name").map((column) => {
    // A re-seed never rolls back fresher numbers written by `npm run db:sync`.
    if (column === "stars") return "  stars = greatest(public.curated_repos.stars, excluded.stars)";
    if (column === "pushed_at") return "  pushed_at = greatest(public.curated_repos.pushed_at, excluded.pushed_at)";
    return `  ${column} = excluded.${column}`;
  });
  const updateErrors = ERROR_COLUMNS.filter((column) => column !== "id").map((column) => `  ${column} = excluded.${column}`);
  return [
    "-- Generated by `npm run db:seed-sql` from lib/seed-catalog.ts and data/error-patterns.json. Do not edit by hand.",
    "-- Paste into the Supabase SQL Editor after migrations 0001 and 0002. Safe to run again.",
    `-- ${repos.length} curated public repositories, ${errors.length} error patterns.`,
    "",
    "begin;",
    "",
    `insert into public.curated_repos (${CURATED_COLUMNS.join(", ")}) values`,
    repos.map(curatedValues).join(",\n"),
    "on conflict (full_name) do update set",
    `${updateCurated.join(",\n")};`,
    "",
    `insert into public.error_patterns (${ERROR_COLUMNS.join(", ")}) values`,
    errors.map(errorValues).join(",\n"),
    "on conflict (id) do update set",
    `${updateErrors.join(",\n")};`,
    "",
    "commit;",
    "",
  ].join("\n");
}

// ── Reading rows back from the database ─────────────────────────────────────

const str = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.length > 0 && value.length <= max ? value : null;
const strings = (value: unknown, max = 50): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.length <= 300).slice(0, max) : [];

/** Validates a curated_repos row from the database. Anything malformed is dropped, never trusted. */
export function parseCuratedRow(row: unknown): CuratedRepoRow | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const fullName = str(r.full_name, 140);
  if (!fullName || !isSafeRepoName(fullName)) return null;
  const [owner = "", name = ""] = fullName.split("/");
  const difficulty = r.difficulty === "beginner" || r.difficulty === "intermediate" || r.difficulty === "advanced" ? r.difficulty : null;
  const titleKo = str(r.title_ko, 200);
  const summaryKo = str(r.summary_ko, 1000);
  if (!difficulty || !titleKo || !summaryKo || !isShelf(r.category)) return null;
  const runtime = typeof r.runtime_env === "string" && (RUNTIME_ENVS as readonly string[]).includes(r.runtime_env)
    ? (r.runtime_env as RuntimeEnv)
    : "other";
  const stars = typeof r.stars === "number" && Number.isFinite(r.stars) && r.stars > 0 ? Math.floor(r.stars) : 0;
  const minutes = typeof r.setup_minutes === "number" && r.setup_minutes > 0 && r.setup_minutes <= 600 ? Math.floor(r.setup_minutes) : 15;
  const pushedAt = str(r.pushed_at, 40);
  const branch = str(r.default_branch, 100);
  return {
    full_name: fullName,
    name,
    owner,
    category: r.category,
    categories: strings(r.categories, 10),
    title_ko: titleKo,
    summary_ko: summaryKo,
    use_cases: strings(r.use_cases, 10),
    tags: strings(r.tags, 20),
    difficulty,
    runtime_env: runtime,
    setup_minutes: minutes,
    license: str(r.license, 64),
    language: str(r.language, 64),
    stars,
    pushed_at: pushedAt && /^\d{4}-\d{2}-\d{2}/.test(pushedAt) ? pushedAt.slice(0, 10) : null,
    default_branch: branch && /^[A-Za-z0-9._/-]+$/.test(branch) ? branch : "main",
    // Always rebuilt from the validated name, never taken from the row.
    url: `https://github.com/${fullName}`,
    featured: r.featured === true,
  };
}

const ERROR_ID = /^[a-z0-9][a-z0-9-]{1,63}$/;
const STATIC_ERROR_BY_ID = new Map(ERROR_PATTERNS.map((pattern) => [pattern.id, pattern]));

/** Used when a database pattern has no AI prompt of its own. Same placeholders as the static ones. */
export const GENERIC_ERROR_PROMPT_KO =
  "나는 코딩 초보자야. {{os}}에서 오픈소스를 실행하다가 아래 에러가 나왔어.\n\n{{error}}\n\n원인을 한 문장으로 알려 주고, 고치는 방법을 명령어와 함께 한 단계씩 알려 줘. 각 단계가 성공하면 화면에 무엇이 보여야 하는지도 알려 줘.";

/**
 * Validates an error_patterns row and turns it into the shape /error-119 renders.
 * Anything malformed is dropped. Unknown categories become "system" so every chip still adds up.
 */
export function parseErrorPatternRow(row: unknown): ErrorPattern | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const id = str(r.id, 64);
  if (!id || !ERROR_ID.test(id)) return null;
  const titleKo = str(r.title_ko, 200);
  const causeKo = str(r.cause_ko, 2000);
  if (!titleKo || !causeKo) return null;
  const listed = strings(r.match_keywords, 30).map((keyword) => keyword.trim()).filter((keyword) => keyword.length >= 2);
  const fromPattern =
    typeof r.pattern === "string" && r.pattern.length <= 4000
      ? r.pattern.split("\n").map((keyword) => keyword.trim()).filter((keyword) => keyword.length >= 2 && keyword.length <= 300)
      : [];
  const matchKeywords = (listed.length > 0 ? listed : fromPattern).slice(0, 30);
  const steps = strings(r.fix_steps_ko, 12).map((step) => step.trim()).filter(Boolean);
  if (matchKeywords.length === 0 || steps.length === 0) return null;
  const prompt = str(r.ai_fix_prompt_ko, 4000);
  const os = str(r.os, 20);
  return {
    id,
    category: isErrorCategory(r.category) ? r.category : "system",
    titleKo,
    matchKeywords,
    os: os && /^[a-z]+$/.test(os) ? os : "all",
    plainCauseKo: causeKo,
    quickFixStepsKo: steps,
    aiFixPromptKo:
      prompt && prompt.includes("{{error}}") ? prompt : (STATIC_ERROR_BY_ID.get(id)?.aiFixPromptKo ?? GENERIC_ERROR_PROMPT_KO),
  };
}
