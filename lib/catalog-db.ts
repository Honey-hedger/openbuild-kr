import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cached, serverCache, type CacheStore } from "./cache";
import { parseCuratedRow, parseErrorPatternRow, type CuratedRepoRow, type RuntimeEnv } from "./catalog-rows";
import { ERROR_PATTERNS, type ErrorPattern } from "./error-patterns";
import { GALLERY_CARDS, seedToCard } from "./gallery";
import { seedByName } from "./seed-catalog";
import { withStepPrompts } from "./step-prompts";
import { getSupabaseAdmin, logDbError } from "./supabase";
import type { Category, ProjectCard, RepoForm } from "./types";
import { isCategory } from "./types";

/**
 * The store catalog and the error 119 patterns, from Supabase when it is connected and has rows,
 * otherwise the static 215-repo catalog and 40 patterns. Never throws: any database problem falls
 * back to the static lists.
 *
 * - Pages read these through `lib/catalog-cache.ts` (`use cache`, refreshed about every 5 minutes).
 * - Reads also go through `serverCache` (public data only) for 5 minutes.
 * - Each database read has a 1.5 s limit; after a failure the database is skipped for 30 s.
 * - Rows are validated (SAFE_NAME, enums, lengths) and the GitHub URL is rebuilt from the name.
 */

export type CatalogSource = "db" | "static";
export type CatalogResult = { source: CatalogSource; cards: ProjectCard[] };

const CACHE_KEY = "db:curated_repos:v1";
const CACHE_TTL_MS = 5 * 60_000;
const DB_TIMEOUT_MS = 1_500;
const COOLDOWN_MS = 30_000;
const MAX_ROWS = 500;

let pausedUntil = 0;
let errorsPausedUntil = 0;

/** Test hook. */
export function resetCatalogDbPause(): void {
  pausedUntil = 0;
  errorsPausedUntil = 0;
}

type Options = { client?: SupabaseClient | null; cache?: CacheStore; now?: () => number };

export async function readCuratedRows(options: Options = {}): Promise<CuratedRepoRow[] | null> {
  const client = options.client === undefined ? getSupabaseAdmin() : options.client;
  const now = options.now ?? Date.now;
  if (!client || now() < pausedUntil) return null;
  try {
    const { data, error } = await client
      .from("curated_repos")
      .select(
        "full_name, name, owner, category, categories, title_ko, summary_ko, use_cases, tags, difficulty, runtime_env, setup_minutes, license, language, stars, pushed_at, default_branch, url, featured",
      )
      .order("stars", { ascending: false })
      .limit(MAX_ROWS)
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    if (error) throw error;
    const rows = (Array.isArray(data) ? data : []).map(parseCuratedRow).filter((row): row is CuratedRepoRow => row !== null);
    return rows;
  } catch (error) {
    pausedUntil = now() + COOLDOWN_MS;
    logDbError("catalog read", error);
    return null;
  }
}

const FORM_BY_RUNTIME: Record<string, RepoForm> = {
  desktop: "web",
  docker: "web",
  browser: "web",
  python: "library",
  node: "framework",
  ruby: "cli",
  cli: "cli",
  other: "cli",
};

const PREREQ_BY_RUNTIME: Record<RuntimeEnv, string[]> = {
  desktop: ["데스크톱 앱 설치"],
  docker: ["Docker"],
  browser: ["브라우저"],
  python: ["Python 3", "Git"],
  node: ["Node.js", "Git"],
  ruby: ["Ruby", "Git"],
  cli: ["터미널", "Git"],
  other: ["Git"],
};

/** Turns a database row into a store card, keeping the static guide data when the repo is known. */
export function rowToCard(row: CuratedRepoRow): ProjectCard {
  const seed = seedByName(row.full_name);
  const categories = row.categories.filter(isCategory) as Category[];
  if (seed) {
    const base = seedToCard(seed);
    return {
      ...base,
      // GitHub numbers kept fresh by `npm run db:sync`.
      stars: row.stars,
      updatedAt: row.pushed_at ?? base.updatedAt,
      license: row.license ?? base.license,
      language: row.language ?? base.language,
      headlineKo: row.title_ko,
      shelf: row.category,
    };
  }
  return {
    kind: "repo",
    id: row.full_name,
    title: row.full_name,
    url: row.url,
    summaryKo: [row.title_ko, row.summary_ko, row.use_cases[0] ?? row.summary_ko],
    difficulty: row.difficulty,
    stars: row.stars,
    updatedAt: row.pushed_at,
    license: row.license,
    language: row.language,
    form: FORM_BY_RUNTIME[row.runtime_env] ?? "cli",
    // A repo added only in the database has no reviewed guide yet. The detail page and the start
    // guide add the README's own commands from /api/repo-detail; until then, a safe first step.
    prerequisites: PREREQ_BY_RUNTIME[row.runtime_env] ?? ["Git"],
    stack: row.language ? [row.language] : [],
    install: [`git clone ${row.url}.git`],
    run: ["README의 빠른 시작을 따라 한 번 실행합니다."],
    note: "이 저장소는 아직 전용 설치 안내가 없어요. README의 현재 설치 안내를 기준으로 따르세요.",
    files: ["README.md"],
    headlineKo: row.title_ko,
    useCaseKo: row.use_cases[0],
    setupMinutes: row.setup_minutes,
    categories: categories.length > 0 ? categories : ["productivity"],
    shelf: row.category,
  };
}

export async function loadCatalog(options: Options = {}): Promise<CatalogResult> {
  const client = options.client === undefined ? getSupabaseAdmin() : options.client;
  if (!client) return { source: "static", cards: GALLERY_CARDS };
  const rows = await cached<CuratedRepoRow[] | null>(
    CACHE_KEY,
    // Cache real rows; do not cache a failure or an empty table so a fresh seed shows up quickly.
    (value) => (value && value.length > 0 ? CACHE_TTL_MS : 0),
    () => readCuratedRows({ ...options, client }),
    options.cache ?? serverCache,
  );
  if (!rows || rows.length === 0) return { source: "static", cards: GALLERY_CARDS };
  return { source: "db", cards: rows.map(rowToCard) };
}

/** A card by name from the given catalog (case-insensitive), or the static seed card, with its step prompts. */
export function findCatalogCard(cards: readonly ProjectCard[], fullName: string): ProjectCard | null {
  const key = fullName.toLowerCase();
  const hit = cards.find((card) => card.id.toLowerCase() === key);
  if (hit) return withStepPrompts(hit);
  const seed = seedByName(fullName);
  return seed ? withStepPrompts(seedToCard(seed)) : null;
}

// ── Error 119 patterns ──────────────────────────────────────────────────────

export type ErrorPatternSource = "db" | "static";
export type ErrorPatternResult = { source: ErrorPatternSource; patterns: ErrorPattern[] };

const ERROR_CACHE_KEY = "db:error_patterns:v1";
const MAX_ERROR_ROWS = 200;

export async function readErrorPatternRows(options: Options = {}): Promise<ErrorPattern[] | null> {
  const client = options.client === undefined ? getSupabaseAdmin() : options.client;
  const now = options.now ?? Date.now;
  if (!client || now() < errorsPausedUntil) return null;
  try {
    const { data, error } = await client
      .from("error_patterns")
      .select("id, category, title_ko, pattern, match_keywords, os, cause_ko, fix_steps_ko, ai_fix_prompt_ko")
      .order("id", { ascending: true })
      .limit(MAX_ERROR_ROWS)
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    if (error) throw error;
    return (Array.isArray(data) ? data : [])
      .map(parseErrorPatternRow)
      .filter((pattern): pattern is ErrorPattern => pattern !== null);
  } catch (error) {
    errorsPausedUntil = now() + COOLDOWN_MS;
    logDbError("error patterns read", error);
    return null;
  }
}

/** Error 119 patterns from the database when it has valid rows, otherwise the static 40. Never throws. */
export async function loadErrorPatterns(options: Options = {}): Promise<ErrorPatternResult> {
  const client = options.client === undefined ? getSupabaseAdmin() : options.client;
  if (!client) return { source: "static", patterns: ERROR_PATTERNS };
  const patterns = await cached<ErrorPattern[] | null>(
    ERROR_CACHE_KEY,
    (value) => (value && value.length > 0 ? CACHE_TTL_MS : 0),
    () => readErrorPatternRows({ ...options, client }),
    options.cache ?? serverCache,
  );
  if (!patterns || patterns.length === 0) return { source: "static", patterns: ERROR_PATTERNS };
  return { source: "db", patterns };
}
