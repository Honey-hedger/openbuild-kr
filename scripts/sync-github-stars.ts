/**
 * Refreshes stars, language, license, pushed_at and default_branch in public.curated_repos
 * from the GitHub API.
 *   npm run db:sync              # needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY; GITHUB_TOKEN optional
 *   npm run db:sync -- --dry-run # ask GitHub and print the changes, write nothing
 *   npm run db:sync -- --local   # check the static catalog instead of the database (no Supabase needed)
 *
 * - Uses the search API with up to 7 `repo:` qualifiers per call, paced for the rate limit
 *   (about 35 calls for 215 repos). Rate-limited answers wait and retry.
 * - Repos GitHub does not return are looked up one by one and reported as missing, private,
 *   renamed or archived. Nothing is deleted and primary keys are never changed automatically.
 * - The token is sent only to api.github.com through lib/github-client.ts and never printed.
 */
import {
  parseGithubMeta,
  planSync,
  rateLimitWaitMs,
  searchPauseMs,
  searchQueriesFor,
  type GithubMeta,
  type SyncWarning,
} from "../lib/catalog-sync";
import { SEED_REPOS } from "../lib/seed-catalog";
import { githubGet, hasUsableGithubToken, isRateLimited } from "../lib/github-client";
import { readJsonLimited } from "../lib/read-limited";
import { getSupabaseAdmin, readSupabaseConfig } from "../lib/supabase";
import { hasFlag, loadLocalEnv } from "./env";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function getWithRetry(path: string, attempts = 3): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    const { response } = await githubGet(path, { timeoutMs: 15_000 });
    if (!isRateLimited(response) || attempt >= attempts) return response;
    const wait = rateLimitWaitMs(response.headers);
    console.warn(`GitHub rate limit, waiting ${Math.ceil(wait / 1000)}s…`);
    await sleep(wait);
  }
}

async function searchAll(names: readonly string[]): Promise<GithubMeta[]> {
  const found: GithubMeta[] = [];
  const queries = searchQueriesFor(names);
  for (const [index, query] of queries.entries()) {
    // Re-read each time: a rejected token is benched and the anonymous limit is lower.
    if (index > 0) await sleep(searchPauseMs(hasUsableGithubToken()));
    const params = new URLSearchParams({ q: query, per_page: "100" });
    const response = await getWithRetry(`/search/repositories?${params.toString()}`);
    if (!response.ok) {
      console.warn(`search ${index + 1}/${queries.length} failed with ${response.status}; those repos are checked one by one.`);
      continue;
    }
    const payload = (await readJsonLimited(response, 2_000_000)) as { items?: unknown[] };
    for (const item of payload.items ?? []) {
      const meta = parseGithubMeta(item);
      if (meta) found.push(meta);
    }
  }
  return found;
}

/** Tells a rename (the API follows it) from a deleted or private repo. */
async function explainMissing(fullName: string): Promise<SyncWarning> {
  const response = await getWithRetry(`/repos/${fullName}`);
  if (response.status === 404) return { fullName, kind: "missing", detail: "404: deleted, renamed without redirect, or private" };
  if (!response.ok) return { fullName, kind: "missing", detail: `GitHub answered ${response.status}` };
  const meta = parseGithubMeta(await readJsonLimited(response, 1_000_000));
  if (!meta) return { fullName, kind: "missing", detail: "unreadable answer" };
  if (meta.isPrivate) return { fullName, kind: "private" };
  if (meta.fullName.toLowerCase() !== fullName.toLowerCase()) return { fullName, kind: "renamed", detail: `now ${meta.fullName}` };
  return { fullName, kind: "missing", detail: "not in search results; try again later" };
}

async function main() {
  loadLocalEnv();
  const local = hasFlag("--local");
  const dryRun = hasFlag("--dry-run") || local;
  const authenticated = hasUsableGithubToken();
  console.log(`GitHub: ${authenticated ? "token set" : "no token (slower, 10 searches/min)"}`);

  const db = local ? null : readSupabaseConfig() ? getSupabaseAdmin() : null;
  if (!local && !db) {
    console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not set. Use --local to check the static catalog only.");
    process.exit(1);
  }

  let names: string[];
  let before = new Map<string, { stars: number; pushed_at: string | null }>();
  if (db) {
    const { data, error } = await db.from("curated_repos").select("full_name, stars, pushed_at").order("full_name");
    if (error) throw new Error(`read curated_repos failed (${error.code ?? "error"})`);
    names = (data ?? []).map((row) => String(row.full_name));
    before = new Map((data ?? []).map((row) => [String(row.full_name), { stars: Number(row.stars) || 0, pushed_at: row.pushed_at as string | null }]));
  } else {
    names = SEED_REPOS.map((repo) => repo.fullName);
    before = new Map(SEED_REPOS.map((repo) => [repo.fullName, { stars: repo.stars, pushed_at: repo.pushedAt }]));
  }
  if (names.length === 0) {
    console.log("curated_repos is empty. Run npm run db:seed first.");
    return;
  }
  console.log(`checking ${names.length} repos…`);

  const found = await searchAll(names);
  const plan = planSync(names, found);
  const warnings: SyncWarning[] = [];
  for (const warning of plan.warnings) {
    warnings.push(warning.kind === "missing" ? await explainMissing(warning.fullName) : warning);
  }

  let changed = 0;
  for (const update of plan.updates) {
    const old = before.get(update.full_name);
    if (old && (old.stars !== update.stars || old.pushed_at !== update.pushed_at)) changed += 1;
  }
  console.log(`GitHub answered for ${plan.updates.length}/${names.length}; ${changed} with new stars or push dates.`);
  for (const warning of warnings) {
    console.warn(`WARN ${warning.kind.padEnd(8)} ${warning.fullName}${warning.detail ? ` — ${warning.detail}` : ""}`);
  }

  if (dryRun || !db) {
    console.log("dry run: nothing written.");
    return;
  }

  let written = 0;
  for (const update of plan.updates) {
    const { full_name: fullName, ...fields } = update;
    const { error } = await db.from("curated_repos").update(fields).eq("full_name", fullName);
    if (error) console.warn(`WARN update ${fullName} failed (${error.code ?? "error"})`);
    else written += 1;
  }
  console.log(`done: updated ${written} rows. ${warnings.length} warning(s).`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "sync failed");
  process.exit(1);
});
