import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { createMemoryCache } from "./cache";
import {
  findCatalogCard,
  loadCatalog,
  loadErrorPatterns,
  readCuratedRows,
  readErrorPatternRows,
  resetCatalogDbPause,
  rowToCard,
} from "./catalog-db";
import {
  buildSeedSql,
  curatedRows,
  errorPatternRows,
  GENERIC_ERROR_PROMPT_KO,
  parseCuratedRow,
  parseErrorPatternRow,
  runtimeEnvOf,
  SHELVES,
  sqlArray,
  sqlText,
} from "./catalog-rows";
import { parseGithubMeta, planSync, rateLimitWaitMs, searchPauseMs, searchQueriesFor } from "./catalog-sync";
import { ERROR_CATEGORIES, ERROR_PATTERNS, matchErrorPattern } from "./error-patterns";
import { GALLERY_CARDS, searchStore } from "./gallery";
import { buildErrorPrompt } from "./guide";
import { isSafeRepoName } from "./github-name";
import { SEED_REPOS } from "./seed-catalog";
import { STEP_PROMPT_ROWS } from "./step-prompts";
import { MORE_SEED_INPUTS } from "./seed-more";
import { WIDE_SEED_INPUTS } from "./seed-wide";
import { createSupabaseAdmin } from "./supabase";
import { AI_TOOL_LABEL, AI_TOOLS } from "./types";

const ROOT = join(__dirname, "..");
const FAKE_KEY = "service-role-test-key-0123456789abcdef";

test("forty added repos are new, safe, and spread across the beginner domains", () => {
  assert.equal(MORE_SEED_INPUTS.length, 40);
  const before = new Set(SEED_REPOS.slice(0, 60).map((repo) => repo.fullName.toLowerCase()));
  for (const input of MORE_SEED_INPUTS) {
    assert.ok(isSafeRepoName(input.fullName), input.fullName);
    assert.equal(before.has(input.fullName.toLowerCase()), false, `duplicate ${input.fullName}`);
    assert.ok(input.stars > 1_000, `${input.fullName} is a well-known project`);
    assert.ok(input.pushedAt >= "2026-06-01", `${input.fullName} was pushed in the last six months`);
    assert.ok(input.install.length > 0 && input.run.length > 0, input.fullName);
    assert.ok(input.headlineKo.length > 8 && input.watchoutKo.length > 8, input.fullName);
    // Secrets are always pointed to env files or app settings, never pasted inline.
    assert.doesNotMatch([...input.install, ...input.run].join("\n"), /(ghp_|sk-|xox[bp]-|AKIA)[A-Za-z0-9]/);
  }
  const rows = curatedRows();
  const shelves = new Map<string, number>();
  for (const row of rows) shelves.set(row.category, (shelves.get(row.category) ?? 0) + 1);
  for (const shelf of SHELVES) assert.ok((shelves.get(shelf) ?? 0) >= 3, `${shelf} has at least three repos`);
});

test("wide catalog adds 115 new, verified-shape repos and keeps every shelf even", () => {
  assert.equal(WIDE_SEED_INPUTS.length, 115);
  const before = new Set([...SEED_REPOS.slice(0, 100)].map((repo) => repo.fullName.toLowerCase()));
  const seen = new Set<string>();
  for (const input of WIDE_SEED_INPUTS) {
    const key = input.fullName.toLowerCase();
    assert.ok(isSafeRepoName(input.fullName), input.fullName);
    assert.equal(before.has(key), false, `duplicate ${input.fullName}`);
    assert.equal(seen.has(key), false, `listed twice ${input.fullName}`);
    seen.add(key);
    assert.ok(input.stars > 300, `${input.fullName} has a real community`);
    assert.ok(input.pushedAt >= "2026-06-01", `${input.fullName} was pushed in the last six months`);
    assert.ok(input.description.length > 5, input.fullName);
    assert.ok(input.install.length > 0 && input.run.length > 0, input.fullName);
    assert.ok(input.headlineKo.length > 8 && input.watchoutKo.length > 8 && input.useCaseKo.length > 8, input.fullName);
    assert.doesNotMatch([...input.install, ...input.run].join("\n"), /(ghp_|sk-|xox[bp]-|AKIA)[A-Za-z0-9]/);
  }
  const counts = new Map<string, number>();
  for (const row of curatedRows()) counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
  for (const shelf of SHELVES) {
    const count = counts.get(shelf) ?? 0;
    assert.ok(count >= 20 && count <= 32, `${shelf} has ${count} repos`);
  }
});

test("error patterns cover 35-40 beginner errors in known families", () => {
  assert.ok(ERROR_PATTERNS.length >= 35 && ERROR_PATTERNS.length <= 40);
  const families = new Set<string>(ERROR_CATEGORIES.map((category) => category.id));
  const used = new Map<string, number>();
  for (const pattern of ERROR_PATTERNS) {
    assert.ok(families.has(pattern.category), `${pattern.id} has a known category`);
    used.set(pattern.category, (used.get(pattern.category) ?? 0) + 1);
    assert.match(pattern.aiFixPromptKo, /\{\{error\}\}/, pattern.id);
  }
  for (const family of families) assert.ok((used.get(family) ?? 0) >= 2, `${family} has at least two patterns`);
  assert.equal(new Set(ERROR_PATTERNS.map((pattern) => pattern.id)).size, ERROR_PATTERNS.length);
  for (const row of errorPatternRows()) assert.ok(families.has(row.category), row.id);

  const cases: Array<[string, string]> = [
    ["remote: Support for password authentication was removed on August 13, 2021.", "git-auth-failed"],
    ["git@github.com: Permission denied (publickey).", "git-publickey"],
    ["! [rejected] main -> main (fetch first)\nerror: failed to push some refs", "git-push-rejected"],
    ["fatal: not a git repository (or any of the parent directories): .git", "git-not-a-repo"],
    ["Error: Cannot find module 'express'", "node-cannot-find-module"],
    ["SyntaxError: Cannot use import statement outside a module", "node-esm-import"],
    ["/usr/bin/python3: No module named pip", "pip-not-found"],
    ["IndentationError: unexpected indent", "python-indentation"],
    ["permission denied while trying to connect to the Docker daemon socket at unix:///var/run/docker.sock", "docker-permission-denied"],
    ["docker-compose: command not found", "docker-compose-not-found"],
    ['WARN[0000] The "DB_PASSWORD" variable is not set. Defaulting to a blank string.', "env-variable-not-set"],
    ["Error code: 429 - Rate limit reached for requests", "api-rate-limit"],
    ["connect ECONNREFUSED 127.0.0.1:5432", "connection-refused"],
    ["OSError: [Errno 28] No space left on device", "disk-full"],
    ["Error: listen EADDRINUSE: address already in use :::3000", "port-in-use"],
  ];
  for (const [log, id] of cases) assert.equal(matchErrorPattern(log)?.id, id, log);
});

test("catalog copy stays neutral about AI tools", () => {
  const text = JSON.stringify([...MORE_SEED_INPUTS, ...WIDE_SEED_INPUTS, ...ERROR_PATTERNS]);
  for (const tool of AI_TOOLS) {
    const label = AI_TOOL_LABEL[tool];
    assert.doesNotMatch(text, new RegExp(`${label}[^"]{0,12}(추천|최고|가장 좋)`), label);
  }
  assert.doesNotMatch(text, /(OpenRouter|Groq|Gemini|xAI)[^"]{0,12}(추천|최고)/);
});

test("curated rows match the database constraints", () => {
  const rows = curatedRows();
  assert.equal(rows.length, 215);
  assert.equal(new Set(rows.map((row) => row.full_name.toLowerCase())).size, 215);
  for (const row of rows) {
    assert.equal(row.full_name, `${row.owner}/${row.name}`);
    assert.equal(row.url, `https://github.com/${row.full_name}`);
    assert.ok(SHELVES.includes(row.category));
    assert.match(row.default_branch, /^[A-Za-z0-9._/-]{1,100}$/);
    assert.ok(row.title_ko.length <= 200 && row.summary_ko.length <= 1000);
    assert.ok(row.setup_minutes >= 1 && row.setup_minutes <= 600);
    assert.ok(row.pushed_at === null || /^\d{4}-\d{2}-\d{2}$/.test(row.pushed_at));
  }
  // Every shelf gets its two most-starred repos featured.
  assert.equal(rows.filter((row) => row.featured).length, SHELVES.length * 2);
  assert.equal(rows.find((row) => row.full_name === "jsvine/pdfplumber")?.default_branch, "stable");
  assert.equal(rows.find((row) => row.full_name === "lobehub/lobehub")?.default_branch, "canary");
  assert.equal(runtimeEnvOf({ prerequisites: ["데스크톱 앱"], form: "web" }), "desktop");
  assert.equal(runtimeEnvOf({ prerequisites: ["Docker"], form: "web" }), "docker");
  assert.equal(runtimeEnvOf({ prerequisites: ["Python 3.11+", "pip"], form: "library" }), "python");
});

test("error pattern rows carry every pattern from data/error-patterns.json", () => {
  const rows = errorPatternRows();
  assert.equal(rows.length, ERROR_PATTERNS.length);
  for (const row of rows) {
    assert.match(row.id, /^[a-z0-9][a-z0-9-]{1,63}$/);
    assert.ok(row.match_keywords.length > 0 && row.pattern.length > 0);
    assert.ok(row.fix_steps_ko.length > 0);
  }
});

test("seed.sql is generated, quoted safely, idempotent, and up to date", () => {
  assert.equal(sqlText("it's"), "'it''s'");
  assert.equal(sqlText("a\\b"), "'a\\b'");
  assert.equal(sqlText(null), "null");
  assert.throws(() => sqlText("a\0b"));
  assert.equal(sqlArray([]), "'{}'::text[]");
  assert.equal(sqlArray(["x'y"]), "array['x''y']::text[]");

  const sql = buildSeedSql();
  const file = readFileSync(join(ROOT, "supabase/seed.sql"), "utf8");
  assert.equal(file, sql, "run npm run db:seed-sql");
  assert.match(sql, /on conflict \(full_name\) do update set/);
  assert.match(sql, /on conflict \(id\) do update set/);
  assert.match(sql, /stars = greatest\(public\.curated_repos\.stars, excluded\.stars\)/);
  assert.equal((sql.match(/^\('/gm) ?? []).length, 215 + ERROR_PATTERNS.length);
  // Only public catalog data: no personal or secret fields.
  assert.doesNotMatch(sql, /(ghp_|github_pat_|service_role|@gmail\.com|sk-[A-Za-z0-9]{10})/);
});

test("migration 0002 enables RLS on both tables and revokes public access", () => {
  const sql = readFileSync(join(ROOT, "supabase/migrations/0002_catalog_seed.sql"), "utf8");
  const tables = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map((match) => match[1]);
  assert.deepEqual(tables, ["curated_repos", "error_patterns"]);
  for (const table of tables) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security;`));
  }
  assert.doesNotMatch(sql, /create policy/i);
  assert.match(sql, /revoke all on table public\.curated_repos, public\.error_patterns from anon, authenticated;/);
  assert.match(sql, /check \(public\.is_safe_repo_name\(full_name\)\)/);
  assert.match(sql, /curated_repos_url_matches check \(url = 'https:\/\/github\.com\/' \|\| full_name\)/);
  assert.match(sql, /create index if not exists curated_repos_category_idx/);
  assert.match(sql, /create index if not exists curated_repos_stars_idx/);
  const columns = sql.replace(/--.*$/gm, "").toLowerCase();
  for (const banned of [/\bip\b/, /\bemail\b/, /api_key/, /\btoken\b/, /\bheaders?\b/, /user_agent/]) {
    assert.doesNotMatch(columns, banned, String(banned));
  }
});

test("database rows are validated before they reach a card", () => {
  const good = curatedRows()[0];
  assert.deepEqual(parseCuratedRow(good), good);
  assert.equal(parseCuratedRow({ ...good, full_name: "../etc" }), null);
  assert.equal(parseCuratedRow({ ...good, category: "admin" }), null);
  assert.equal(parseCuratedRow({ ...good, difficulty: "easy" }), null);
  const spoofed = parseCuratedRow({ ...good, url: "https://evil.example/x" });
  assert.equal(spoofed?.url, `https://github.com/${good?.full_name}`, "url is rebuilt from the name");
  assert.equal(parseCuratedRow({ ...good, default_branch: "main; drop" })?.default_branch, "main");

  // Known repo: keeps the static guide, takes fresh numbers from the row.
  const card = rowToCard({ ...curatedRows()[0]!, stars: 123_456, pushed_at: "2026-12-31" });
  assert.equal(card.stars, 123_456);
  assert.equal(card.updatedAt, "2026-12-31");
  assert.ok(card.install.length > 0);
  // Unknown repo: minimal card that points to the README.
  const unknown = rowToCard({ ...curatedRows()[0]!, full_name: "someone/new-tool", owner: "someone", name: "new-tool", url: "https://github.com/someone/new-tool" });
  assert.equal(unknown.url, "https://github.com/someone/new-tool");
  assert.deepEqual(unknown.install, ["git clone https://github.com/someone/new-tool.git"]);
  assert.ok(unknown.prerequisites.length > 0);
  assert.equal(unknown.stepPrompts, undefined);
});

function fakeDb(reply: () => Response) {
  let calls = 0;
  const fetcher = (async () => {
    calls += 1;
    return reply();
  }) as unknown as typeof fetch;
  return { client: createSupabaseAdmin({ url: "https://db.example.supabase.co", serviceRoleKey: FAKE_KEY }, fetcher), calls: () => calls };
}

async function quietly<T>(run: () => Promise<T>): Promise<T> {
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    return await run();
  } finally {
    console.warn = warn;
  }
}

test("catalog falls back to the static 215 without a database, on errors, and on an empty table", async () => {
  resetCatalogDbPause();
  const none = await loadCatalog({ client: null });
  assert.equal(none.source, "static");
  assert.equal(none.cards, GALLERY_CARDS);
  assert.equal(none.cards.length, 215);

  const empty = fakeDb(() => Response.json([]));
  const emptyResult = await loadCatalog({ client: empty.client, cache: createMemoryCache() });
  assert.equal(emptyResult.source, "static");

  const rows = curatedRows().slice(0, 3).map((row) => ({ ...row, stars: row.stars + 1 }));
  const live = fakeDb(() => Response.json(rows));
  const cache = createMemoryCache();
  const fromDb = await loadCatalog({ client: live.client, cache });
  assert.equal(fromDb.source, "db");
  assert.equal(fromDb.cards.length, 3);
  assert.equal(fromDb.cards[0]?.stars, rows[0]!.stars);
  await loadCatalog({ client: live.client, cache });
  assert.equal(live.calls(), 1, "second read served from the cache");

  let clock = 1_000;
  const broken = fakeDb(() => Response.json({ code: "42P01", message: "missing" }, { status: 404 }));
  const failed = await quietly(() => loadCatalog({ client: broken.client, cache: createMemoryCache(), now: () => clock }));
  assert.equal(failed.source, "static");
  assert.equal(await quietly(() => readCuratedRows({ client: broken.client, now: () => clock })), null);
  assert.equal(broken.calls(), 1, "database skipped during the 30 s cooldown");
  clock += 30_001;
  await quietly(() => readCuratedRows({ client: broken.client, now: () => clock }));
  assert.equal(broken.calls(), 2);
  resetCatalogDbPause();
});

test("github sync plans batched searches and reports missing, private and archived repos", () => {
  const names = SEED_REPOS.map((repo) => repo.fullName);
  const queries = searchQueriesFor([...names, "../bad"]);
  assert.ok(queries.length >= 31 && queries.length <= 60, `${queries.length} queries`);
  assert.ok(queries.every((query) => query.length <= 240 && query.split(" ").length <= 7));
  assert.equal(queries.join(" ").split(" ").length, 215, "unsafe names dropped");

  const meta = parseGithubMeta({
    full_name: "JSVine/PDFPlumber",
    stargazers_count: 11_000,
    language: "Python",
    license: { spdx_id: "NOASSERTION" },
    pushed_at: "2026-12-19T01:02:03Z",
    default_branch: "stable",
    archived: false,
    private: false,
  });
  assert.deepEqual(meta, {
    fullName: "JSVine/PDFPlumber",
    stars: 11_000,
    language: "Python",
    license: null,
    pushedAt: "2026-12-19",
    defaultBranch: "stable",
    archived: false,
    isPrivate: false,
  });
  assert.equal(parseGithubMeta({ full_name: "../x" }), null);
  assert.equal(parseGithubMeta({ full_name: "a/b", default_branch: "x; rm -rf" })?.defaultBranch, "main");

  const plan = planSync(
    ["jsvine/pdfplumber", "gone/repo", "secret/repo", "old/repo"],
    [
      meta!,
      { ...meta!, fullName: "secret/repo", isPrivate: true },
      { ...meta!, fullName: "old/repo", archived: true },
    ],
  );
  assert.deepEqual(plan.updates.map((update) => update.full_name), ["jsvine/pdfplumber", "old/repo"]);
  assert.deepEqual(Object.keys(plan.updates[0]!).sort(), ["default_branch", "full_name", "language", "license", "pushed_at", "stars"]);
  assert.deepEqual(
    plan.warnings.map((warning) => `${warning.kind}:${warning.fullName}`),
    ["missing:gone/repo", "private:secret/repo", "archived:old/repo"],
  );

  assert.equal(searchPauseMs(true) < searchPauseMs(false), true);
  assert.equal(rateLimitWaitMs(new Headers({ "retry-after": "5" })), 5_000);
  assert.equal(rateLimitWaitMs(new Headers({ "x-ratelimit-reset": "100" }), 90_000), 10_000);
  assert.equal(rateLimitWaitMs(new Headers({ "x-ratelimit-reset": "999999" }), 0), 65_000, "capped");
});

test("scripts and catalog reader never expose the service key", () => {
  for (const file of ["scripts/seed-db.ts", "scripts/sync-github-stars.ts", "lib/catalog-db.ts"]) {
    const text = readFileSync(join(ROOT, file), "utf8");
    assert.doesNotMatch(text, /NEXT_PUBLIC_SUPABASE/, file);
    // Messages may name a setting, but never interpolate a secret value.
    assert.doesNotMatch(text, /\$\{[^}]*(SERVICE_ROLE_KEY|serviceRoleKey|GITHUB_TOKEN|githubToken\(\))[^}]*\}/, file);
  }
  assert.ok(readFileSync(join(ROOT, "lib/catalog-db.ts"), "utf8").startsWith('import "server-only";'));
});

const DB_ONLY_ROW = {
  ...curatedRows()[0]!,
  full_name: "someone/db-only-tool",
  owner: "someone",
  name: "db-only-tool",
  url: "https://github.com/someone/db-only-tool",
  category: "pdf",
  categories: ["pdf"],
  title_ko: "데이터베이스에만 있는 PDF 합치기 도구",
  summary_ko: "운영자가 Supabase에 바로 추가한 저장소입니다.",
  use_cases: ["PDF 여러 개를 한 파일로 합칩니다."],
  stars: 999_999_999,
};

test("store reads Supabase rows when present: DB-only repos are listed, searchable and resolvable", async () => {
  resetCatalogDbPause();
  const rows = [...curatedRows().slice(0, 4), DB_ONLY_ROW, { ...DB_ONLY_ROW, full_name: "../evil" }];
  const live = fakeDb(() => Response.json(rows));
  const result = await loadCatalog({ client: live.client, cache: createMemoryCache() });
  assert.equal(result.source, "db");
  assert.equal(result.cards.length, 5, "the unsafe row is dropped");

  // The store's list, search, filters and count all come from this one list.
  const all = searchStore({ query: "", category: "all", difficulty: "all", sort: "popular", cards: result.cards });
  assert.equal(all.length, 5);
  assert.equal(all[0]?.id, "someone/db-only-tool", "sorted by the row's stars");
  const pdf = searchStore({ query: "", category: "pdf", difficulty: "all", sort: "popular", cards: result.cards });
  assert.ok(pdf.some((card) => card.id === "someone/db-only-tool"));
  const found = searchStore({ query: "db-only", category: "all", difficulty: "all", sort: "popular", cards: result.cards });
  assert.deepEqual(found.map((card) => card.id), ["someone/db-only-tool"]);

  // Detail and start pages resolve the DB-only repo from its row (case-insensitive) ...
  const card = findCatalogCard(result.cards, "Someone/DB-Only-Tool");
  assert.equal(card?.id, "someone/db-only-tool");
  assert.equal(card?.url, "https://github.com/someone/db-only-tool");
  assert.equal(card?.headlineKo, DB_ONLY_ROW.title_ko);
  // ... still find static repos missing from the table, and return null for unknown names.
  const seedName = curatedRows()[10]!.full_name;
  assert.equal(findCatalogCard(result.cards, seedName)?.id, seedName);
  assert.equal(findCatalogCard(result.cards, "nobody/not-a-repo"), null);
  resetCatalogDbPause();
});

test("store and repo pages use the static 215 when the database is absent, failing, slow or empty", async () => {
  resetCatalogDbPause();
  const none = await loadCatalog({ client: null });
  assert.equal(none.source, "static");
  assert.equal(searchStore({ query: "", category: "all", difficulty: "all", sort: "popular", cards: none.cards }).length, 215);
  assert.equal(findCatalogCard(none.cards, "someone/db-only-tool"), null);
  assert.equal(findCatalogCard(none.cards, "jsvine/pdfplumber")?.id, "jsvine/pdfplumber");

  const empty = await loadCatalog({ client: fakeDb(() => Response.json([])).client, cache: createMemoryCache() });
  assert.equal(empty.source, "static");
  assert.equal(empty.cards.length, 215);

  // A table full of rows that fail validation counts as empty.
  const junk = await loadCatalog({ client: fakeDb(() => Response.json([{ full_name: "x" }])).client, cache: createMemoryCache() });
  assert.equal(junk.source, "static");

  const broken = await quietly(() =>
    loadCatalog({ client: fakeDb(() => Response.json({ message: "boom" }, { status: 500 })).client, cache: createMemoryCache() }),
  );
  assert.equal(broken.source, "static");
  assert.equal(broken.cards.length, 215);
  resetCatalogDbPause();

  // A database slower than the 1.5 s limit is abandoned.
  const slowFetch = ((_input: unknown, init?: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => resolve(Response.json(curatedRows().slice(0, 2))), 5_000);
      init?.signal?.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(init.signal?.reason ?? new Error("aborted"));
      });
    })) as unknown as typeof fetch;
  const slowClient = createSupabaseAdmin({ url: "https://db.example.supabase.co", serviceRoleKey: FAKE_KEY }, slowFetch);
  const started = Date.now();
  const slow = await quietly(() => loadCatalog({ client: slowClient, cache: createMemoryCache() }));
  assert.equal(slow.source, "static");
  assert.ok(Date.now() - started < 4_000, "gave up near the 1.5 s limit");
  resetCatalogDbPause();
});

test("error patterns come from Supabase when present and match logs in the browser", async () => {
  resetCatalogDbPause();
  const rows = errorPatternRows().slice(0, 5);
  const dbOnly = {
    id: "db-only-oops",
    category: "python",
    title_ko: "데이터베이스에만 있는 오류",
    pattern: "totally-unique-db-error",
    match_keywords: ["totally-unique-db-error"],
    os: "all",
    cause_ko: "운영자가 Supabase에 바로 추가한 패턴입니다.",
    fix_steps_ko: ["첫 단계", "둘째 단계"],
    ai_fix_prompt_ko: null,
  };
  const live = fakeDb(() => Response.json([...rows, dbOnly, { ...dbOnly, id: "Bad ID!" }]));
  const result = await loadErrorPatterns({ client: live.client, cache: createMemoryCache() });
  assert.equal(result.source, "db");
  assert.equal(result.patterns.length, 6, "the malformed row is dropped");
  assert.deepEqual(result.patterns[0], ERROR_PATTERNS.find((pattern) => pattern.id === rows[0]!.id), "round-trips the seed");

  const hit = matchErrorPattern("Traceback ... totally-unique-db-error at line 3", result.patterns);
  assert.equal(hit?.id, "db-only-oops");
  assert.equal(hit?.aiFixPromptKo, GENERIC_ERROR_PROMPT_KO, "missing prompt gets the generic template");
  assert.equal(matchErrorPattern("totally-unique-db-error"), null, "the static list does not know it");
  const prompt = buildErrorPrompt({
    tool: "chatgpt",
    project: GALLERY_CARDS[0]!,
    context: { query: "테스트", where: "pc", experience: "none", ops: "free-local" },
    error: "totally-unique-db-error",
    patterns: result.patterns,
  });
  assert.match(prompt, /totally-unique-db-error/);
  assert.match(prompt, /원인을 한 문장으로/);
});

test("error patterns fall back to the static 40 without a database, on errors and on an empty table", async () => {
  resetCatalogDbPause();
  const none = await loadErrorPatterns({ client: null });
  assert.equal(none.source, "static");
  assert.equal(none.patterns, ERROR_PATTERNS);
  assert.equal(none.patterns.length, 40);

  const empty = await loadErrorPatterns({ client: fakeDb(() => Response.json([])).client, cache: createMemoryCache() });
  assert.equal(empty.source, "static");

  let clock = 5_000;
  const broken = fakeDb(() => Response.json({ code: "42P01", message: "missing" }, { status: 404 }));
  const failed = await quietly(() => loadErrorPatterns({ client: broken.client, cache: createMemoryCache(), now: () => clock }));
  assert.equal(failed.source, "static");
  assert.equal(failed.patterns.length, 40);
  assert.equal(await quietly(() => readErrorPatternRows({ client: broken.client, now: () => clock })), null);
  assert.equal(broken.calls(), 1, "database skipped during the 30 s cooldown");
  clock += 30_001;
  await quietly(() => readErrorPatternRows({ client: broken.client, now: () => clock }));
  assert.equal(broken.calls(), 2);
  resetCatalogDbPause();
});

test("error pattern rows are validated before they reach the page", () => {
  const good = errorPatternRows()[0]!;
  assert.ok(parseErrorPatternRow(good));
  assert.equal(parseErrorPatternRow({ ...good, id: "../x" }), null);
  assert.equal(parseErrorPatternRow({ ...good, title_ko: "" }), null);
  assert.equal(parseErrorPatternRow({ ...good, fix_steps_ko: [] }), null);
  assert.equal(parseErrorPatternRow({ ...good, match_keywords: [], pattern: "" }), null);
  assert.equal(parseErrorPatternRow({ ...good, category: "admin" })?.category, "system");
  assert.deepEqual(parseErrorPatternRow({ ...good, match_keywords: [], pattern: "a-error\nb-error" })?.matchKeywords, [
    "a-error",
    "b-error",
  ]);
  // A prompt without the {{error}} slot would drop the visitor's log from the prompt; use the seed's.
  assert.equal(parseErrorPatternRow({ ...good, ai_fix_prompt_ko: "no slot" })?.aiFixPromptKo, ERROR_PATTERNS[0]!.aiFixPromptKo);
});

test("error 119 never sends the pasted log, and the suggestion form sends only the URL and reason", () => {
  const errorPage = readFileSync(join(ROOT, "components/error-119-page.tsx"), "utf8");
  assert.doesNotMatch(errorPage, /fetch\(|sendBeacon|XMLHttpRequest|\/api\//, "the log stays in the browser");
  const route = readFileSync(join(ROOT, "app/error-119/page.tsx"), "utf8");
  assert.match(route, /getErrorPatterns\(\)/, "the page reads the pattern list on the server");

  const form = readFileSync(join(ROOT, "components/repo-submit-form.tsx"), "utf8");
  assert.match(form, /fetch\("\/api\/submissions"/);
  assert.match(form, /"content-type": "application\/json"/);
  assert.match(form, /JSON\.stringify\(\{ repoUrl: url, reason: reason\.trim\(\) \}\)/);
  assert.doesNotMatch(form, /x-llm-api-key|localStorage|sessionStorage/);
  for (const file of ["lib/catalog-cache.ts", "lib/catalog-db.ts"]) {
    assert.match(readFileSync(join(ROOT, file), "utf8"), /^import "server-only";/, file);
  }
});

test("all 215 repos have their own step prompts, attached only on the server", () => {
  const names = STEP_PROMPT_ROWS.map((row) => row.repo.toLowerCase());
  assert.equal(new Set(names).size, names.length, "one entry per repo");
  const sentences = new Map<string, string>();
  for (const repo of SEED_REPOS) {
    const prompts = findCatalogCard(GALLERY_CARDS, repo.fullName)?.stepPrompts;
    assert.ok(prompts, `${repo.fullName} has prompts`);
    for (const text of [prompts.setup, prompts.run, prompts.customize]) {
      assert.ok(text.trim().length >= 20, repo.fullName);
      assert.equal(sentences.get(text), undefined, `${repo.fullName} repeats ${sentences.get(text)}`);
      sentences.set(text, repo.fullName);
      assert.doesNotMatch(text, /(ghp_|sk-|xox[bp]-|AKIA)[A-Za-z0-9]/, repo.fullName);
      // Asking for a model that fits this PC is fine; naming a favourite tool or key provider is not.
      assert.doesNotMatch(text, /(Cursor|Claude|ChatGPT|Grok|OpenRouter|Groq|Gemini|xAI)[^.]{0,20}추천/, repo.fullName);
    }
  }
  // The store list and the browser bundle must not carry them.
  assert.ok(GALLERY_CARDS.every((card) => card.stepPrompts === undefined));
  assert.match(readFileSync(join(ROOT, "lib/step-prompts.ts"), "utf8"), /^import "server-only";/);
});
