import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cached, serverCache, type CacheStore } from "./cache";
import { parseCuratedRow, type CuratedRepoRow } from "./catalog-rows";
import { GALLERY_CARDS, seedToCard } from "./gallery";
import { seedByName } from "./seed-catalog";
import { getSupabaseAdmin, logDbError } from "./supabase";
import type { Category, ProjectCard, RepoForm } from "./types";
import { isCategory } from "./types";

/**
 * The store catalog, from Supabase when it is connected and has rows, otherwise the static
 * 100-repo catalog. Never throws: any database problem falls back to the static list.
 *
 * - Reads go through `serverCache` (public data only) for 5 minutes.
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

/** Test hook. */
export function resetCatalogDbPause(): void {
  pausedUntil = 0;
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
    prerequisites: [],
    stack: [],
    install: [],
    run: [],
    note: "README의 현재 설치 안내를 따르세요.",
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
