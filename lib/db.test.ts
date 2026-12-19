import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { createMemoryCache, createSupabaseCache, createTieredCache, REMOTE_KEY_MAX, serverCache, supabaseRemoteCache } from "./cache";
import type { RemoteCache } from "./cache";
import {
  cleanReason,
  parseGithubRepoUrl,
  parseStatEventInput,
  parseStatsQuery,
  parseSubmissionInput,
  REASON_MAX,
  TOP_MAX,
  toRepoStat,
} from "./db-input";
import { createEventDeduper, readRepoStat, readTopStats, recordRepoEvent, saveSubmission } from "./repo-stats";
import { createSupabaseAdmin, getSupabaseAdmin, isSupabaseConfigured, readSupabaseConfig, resetSupabaseAdmin } from "./supabase";
import * as statsRoute from "../app/api/stats/route";
import * as submissionsRoute from "../app/api/submissions/route";

const ROOT = join(__dirname, "..");
const FAKE_KEY = "service-role-test-key-0123456789abcdef";

let ipCounter = 0;
function freshIp(): string {
  ipCounter += 1;
  return `203.0.113.${ipCounter}`;
}

function post(path: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`http://localhost:3000${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost:3000",
      "sec-fetch-site": "same-origin",
      "x-vercel-forwarded-for": freshIp(),
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function get(path: string): Request {
  return new Request(`http://localhost:3000${path}`, { headers: { "x-vercel-forwarded-for": freshIp() } });
}

function quiet<T>(run: () => Promise<T>): Promise<{ value: T; logs: string[] }> {
  const logs: string[] = [];
  const original = { warn: console.warn, error: console.error };
  console.warn = (...args: unknown[]) => logs.push(args.map(String).join(" "));
  console.error = (...args: unknown[]) => logs.push(args.map(String).join(" "));
  return run()
    .then((value) => ({ value, logs }))
    .finally(() => {
      console.warn = original.warn;
      console.error = original.error;
    });
}

test("supabase env: missing, malformed or public names mean no database", () => {
  assert.equal(process.env.SUPABASE_URL, undefined, "tests must run without a database");
  assert.equal(readSupabaseConfig({}), null);
  assert.equal(readSupabaseConfig({ SUPABASE_URL: "https://x.supabase.co" }), null);
  assert.equal(readSupabaseConfig({ SUPABASE_SERVICE_ROLE_KEY: FAKE_KEY }), null);
  assert.equal(
    readSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: FAKE_KEY }),
    null,
    "browser-exposed names are never read",
  );
  assert.equal(readSupabaseConfig({ SUPABASE_URL: "http://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: FAKE_KEY }), null);
  assert.equal(readSupabaseConfig({ SUPABASE_URL: "https://u:p@x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: FAKE_KEY }), null);
  assert.equal(readSupabaseConfig({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "short" }), null);
  assert.equal(readSupabaseConfig({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: `${FAKE_KEY} x` }), null);
  assert.deepEqual(readSupabaseConfig({ SUPABASE_URL: " https://x.supabase.co/ ", SUPABASE_SERVICE_ROLE_KEY: FAKE_KEY }), {
    url: "https://x.supabase.co",
    serviceRoleKey: FAKE_KEY,
  });
  assert.ok(readSupabaseConfig({ SUPABASE_URL: "http://localhost:54321", SUPABASE_SERVICE_ROLE_KEY: FAKE_KEY }));

  resetSupabaseAdmin();
  assert.equal(isSupabaseConfigured(), false);
  assert.equal(getSupabaseAdmin(), null);
});

test("without a database the server cache is the plain memory cache", async () => {
  await serverCache.set("t:server", { a: 1 }, 1_000);
  assert.deepEqual(await serverCache.get("t:server"), { a: 1 });
  await serverCache.delete("t:server");
  assert.equal(await serverCache.get("t:server"), undefined);

  let clock = 0;
  const memoryOnly = createSupabaseCache({ client: null });
  await memoryOnly.set("k", "v", 100);
  assert.equal(await memoryOnly.get("k"), "v");
  await memoryOnly.set("zero", "v", 0);
  assert.equal(await memoryOnly.get("zero"), undefined);
  const timed = createMemoryCache({ now: () => clock });
  await timed.set("k", 1, 10);
  clock = 10;
  assert.equal(await timed.get("k"), undefined);
});

function fakeRemote() {
  const rows = new Map<string, { value: unknown; expiresAt: number }>();
  const calls: string[] = [];
  let mode: "ok" | "fail" | "hang" = "ok";
  const remote: RemoteCache = {
    async get(key) {
      calls.push(`get ${key}`);
      if (mode === "fail") throw Object.assign(new Error("db down"), { code: "PGRST000" });
      if (mode === "hang") return new Promise(() => undefined);
      return rows.get(key);
    },
    async set(key, value, expiresAt) {
      calls.push(`set ${key}`);
      if (mode === "fail") throw new Error("db down");
      rows.set(key, { value, expiresAt });
    },
    async delete(key) {
      calls.push(`delete ${key}`);
      if (mode === "fail") throw new Error("db down");
      rows.delete(key);
    },
  };
  return { remote, rows, calls, setMode: (next: typeof mode) => (mode = next) };
}

test("tiered cache: L2 fills L1, and database errors fall back to memory without breaking", async () => {
  let clock = 1_000;
  const now = () => clock;
  const errors: string[] = [];
  const fake = fakeRemote();
  const cache = createTieredCache({
    l1: createMemoryCache({ now }),
    remote: fake.remote,
    now,
    timeoutMs: 30,
    cooldownMs: 500,
    l1MaxTtlMs: 100,
    onError: (where) => errors.push(where),
  });

  await cache.set("gh:a", { stars: 1 }, 1_000);
  assert.deepEqual(fake.rows.get("gh:a"), { value: { stars: 1 }, expiresAt: 2_000 });

  // Another instance (empty L1) reads from L2 and keeps it locally only up to l1MaxTtlMs.
  fake.rows.set("gh:b", { value: "shared", expiresAt: 5_000 });
  assert.equal(await cache.get("gh:b"), "shared");
  fake.rows.delete("gh:b");
  assert.equal(await cache.get("gh:b"), "shared", "served from L1");
  clock += 101;
  assert.equal(await cache.get("gh:b"), undefined, "L1 copy expired, L2 row gone");

  // Expired L2 rows are ignored.
  fake.rows.set("gh:old", { value: "stale", expiresAt: clock - 1 });
  assert.equal(await cache.get("gh:old"), undefined);

  // Failure: the call still resolves, memory keeps working, and L2 is paused for the cooldown.
  fake.setMode("fail");
  await cache.set("gh:c", "memory only", 1_000);
  assert.equal(await cache.get("gh:c"), "memory only");
  assert.equal(await cache.get("gh:missing"), undefined);
  assert.deepEqual(errors, ["cache set"]);
  const callsDuringPause = fake.calls.length;
  await cache.get("gh:missing2");
  assert.equal(fake.calls.length, callsDuringPause, "remote skipped while paused");

  // A hanging database times out instead of hanging the request.
  clock += 501;
  fake.setMode("hang");
  const started = Date.now();
  assert.equal(await cache.get("gh:slow"), undefined);
  assert.ok(Date.now() - started < 1_000);
  assert.equal(errors.at(-1), "cache get");

  // Over-long keys and huge values stay in memory only.
  clock += 501;
  fake.setMode("ok");
  const longKey = `gh:${"x".repeat(REMOTE_KEY_MAX)}`;
  await cache.set(longKey, 1, 1_000);
  assert.equal(fake.rows.has(longKey), false);
  assert.equal(await cache.get(longKey), 1);
  await cache.set("gh:big", "y".repeat(600_000), 1_000);
  assert.equal(fake.rows.has("gh:big"), false);
  await cache.set("gh:zero", 1, 0);
  assert.equal(fake.rows.has("gh:zero"), false);

  await cache.delete("gh:a");
  assert.equal(fake.rows.has("gh:a"), false);
  assert.equal(await cache.get("gh:a"), undefined);
});

type Seen = { method: string; url: string; headers: Headers; body: string };

function fakeSupabase(reply: (seen: Seen) => Response) {
  const seen: Seen[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const entry = { method: request.method, url: request.url, headers: request.headers, body: await request.text() };
    seen.push(entry);
    return reply(entry);
  }) as typeof fetch;
  const client = createSupabaseAdmin({ url: "https://db.example.supabase.co", serviceRoleKey: FAKE_KEY }, fetcher);
  return { client, seen };
}

test("supabase remote cache talks to api_cache with the service key only on the server", async () => {
  const expires = new Date(Date.now() + 60_000).toISOString();
  const { client, seen } = fakeSupabase((request) => {
    if (request.method === "GET") {
      return Response.json([{ value: { stars: 7 }, expires_at: expires }]);
    }
    return new Response(null, { status: 201 });
  });
  const remote = supabaseRemoteCache(client);
  const signal = new AbortController().signal;
  const hit = await remote.get("gh:search:pdf", signal);
  assert.deepEqual(hit?.value, { stars: 7 });
  await remote.set("gh:search:pdf", { stars: 8 }, Date.now() + 1_000, signal);
  await remote.delete("gh:search:pdf", signal);

  assert.ok(seen.every((call) => call.url.startsWith("https://db.example.supabase.co/rest/v1/api_cache")));
  assert.ok(seen[0]?.url.includes("key=eq.gh%3Asearch%3Apdf") || seen[0]?.url.includes("key=eq.gh:search:pdf"));
  assert.ok(seen[0]?.url.includes("expires_at=gt."));
  assert.equal(seen[1]?.method, "POST");
  assert.match(seen[1]?.headers.get("prefer") ?? "", /merge-duplicates/);
  assert.deepEqual(Object.keys(JSON.parse(seen[1]?.body ?? "{}")).sort(), ["expires_at", "key", "updated_at", "value"]);
  assert.equal(seen[2]?.method, "DELETE");
  assert.equal(seen[0]?.headers.get("apikey"), FAKE_KEY);

  // A database error inside the tiered cache is logged by code only, never with the key.
  const broken = fakeSupabase(() => Response.json({ code: "42P01", message: `relation missing ${FAKE_KEY}` }, { status: 404 }));
  const tiered = createTieredCache({ remote: supabaseRemoteCache(broken.client) });
  const { value, logs } = await quiet(() => tiered.get("gh:x"));
  assert.equal(value, undefined);
  assert.ok(logs.length === 1 && logs[0]?.includes("42P01"));
  assert.ok(logs.every((line) => !line.includes(FAKE_KEY)));
});

test("stats and submissions are no-ops without a database", async () => {
  assert.deepEqual(await readRepoStat("jsvine/pdfplumber", null), { enabled: false, repo: null });
  assert.deepEqual(await readTopStats(10, null), { enabled: false, top: [] });
  assert.equal(await recordRepoEvent("jsvine/pdfplumber", "view", null), false);
  assert.equal(
    await saveSubmission({ repoUrl: "https://github.com/a/b", fullName: "a/b", reason: "좋은 도구예요" }, null),
    "disabled",
  );
});

test("stats use the whitelisted RPC and submissions are inserted as pending", async () => {
  const { client, seen } = fakeSupabase((request) => {
    if (request.url.includes("/rpc/")) return new Response(null, { status: 204 });
    if (request.url.includes("repo_submissions")) {
      const body = JSON.parse(request.body) as { full_name: string };
      if (body.full_name === "dup/repo") return Response.json({ code: "23505", message: "duplicate" }, { status: 409 });
      return new Response(null, { status: 201 });
    }
    return Response.json([{ full_name: "a/b", view_count: "12", bookmark_count: 3, guide_count: -1 }]);
  });
  assert.equal(await recordRepoEvent("a/b", "bookmark", client), true);
  assert.ok(seen[0]?.url.endsWith("/rest/v1/rpc/increment_repo_stat"));
  assert.deepEqual(JSON.parse(seen[0]?.body ?? "{}"), { p_full_name: "a/b", p_field: "bookmark" });

  const read = await readRepoStat("a/b", client);
  assert.deepEqual(read, { enabled: true, repo: { fullName: "a/b", views: 12, bookmarks: 3, guides: 0 } });

  const input = { repoUrl: "https://github.com/a/c", fullName: "a/c", reason: "표를 잘 읽어요" };
  assert.equal(await saveSubmission(input, client), "saved");
  const inserted = JSON.parse(seen.at(-1)?.body ?? "{}") as Record<string, unknown>;
  assert.deepEqual(Object.keys(inserted).sort(), ["full_name", "reason", "repo_url", "status"], "no ip, header or key columns");
  assert.equal(inserted.status, "pending");
  const duplicate = await quiet(() => saveSubmission({ ...input, fullName: "dup/repo", repoUrl: "https://github.com/dup/repo" }, client));
  assert.equal(duplicate.value, "duplicate");

  const failing = fakeSupabase(() => Response.json({ code: "PGRST301", message: "jwt" }, { status: 401 }));
  const result = await quiet(() => recordRepoEvent("a/b", "view", failing.client));
  assert.equal(result.value, false);
  const readFail = await quiet(() => readRepoStat("x/broken", failing.client));
  assert.deepEqual(readFail.value, { enabled: true, repo: null }, "a failing database shows nothing but stays enabled");
});

test("stat and submission input is validated with SAFE_NAME and strict URL rules", () => {
  assert.deepEqual(parseStatEventInput({ fullName: "jsvine/pdfplumber", event: "view" }), {
    fullName: "jsvine/pdfplumber",
    event: "view",
  });
  for (const bad of [
    { fullName: "../etc", event: "view" },
    { fullName: "a/b/c", event: "view" },
    { fullName: "a/..b", event: "view" },
    { fullName: "a/b", event: "delete" },
    { fullName: "a/b", event: "view_count" },
    { fullName: 42, event: "view" },
    null,
    [],
  ]) {
    assert.equal(parseStatEventInput(bad), null, JSON.stringify(bad));
  }

  assert.deepEqual(parseStatsQuery(new URLSearchParams("repo=a/b")), { kind: "repo", fullName: "a/b" });
  assert.deepEqual(parseStatsQuery(new URLSearchParams("top=10")), { kind: "top", limit: 10 });
  assert.deepEqual(parseStatsQuery(new URLSearchParams("top=999")), { kind: "top", limit: TOP_MAX });
  for (const bad of ["", "repo=../x", "repo=a", "top=0", "top=-1", "top=1e3", "top=abc", "repo=a/b&top=3"]) {
    assert.equal(parseStatsQuery(new URLSearchParams(bad)), null, bad);
  }

  assert.deepEqual(parseGithubRepoUrl("https://github.com/jsvine/pdfplumber"), {
    fullName: "jsvine/pdfplumber",
    repoUrl: "https://github.com/jsvine/pdfplumber",
  });
  assert.equal(parseGithubRepoUrl("https://www.github.com/a/b.git/")?.repoUrl, "https://github.com/a/b");
  for (const bad of [
    "http://github.com/a/b",
    "https://gitlab.com/a/b",
    "https://github.com.evil.com/a/b",
    "https://evil.com/github.com/a/b",
    "https://user:pw@github.com/a/b",
    "https://github.com:8443/a/b",
    "https://github.com/a",
    "https://github.com/a/b/issues",
    "https://github.com/a/b?tab=readme",
    "https://github.com/a/b#x",
    "https://github.com/../b",
    "javascript:alert(1)",
    `https://github.com/a/${"b".repeat(300)}`,
  ]) {
    assert.equal(parseGithubRepoUrl(bad), null, bad);
  }

  assert.equal(cleanReason("  표를   엑셀로\n잘 바꿔요  "), "표를 엑셀로 잘 바꿔요");
  assert.equal(cleanReason("짧음"), null);
  assert.equal(cleanReason("가".repeat(REASON_MAX + 1)), null);
  assert.equal(cleanReason("좋아요\u202e 숨김"), null, "bidi override");
  assert.equal(cleanReason("좋아요\u0000좋아요"), null, "control char");
  assert.equal(parseSubmissionInput({ repoUrl: "https://github.com/a/b", reason: "짧" }).ok, false);
  assert.equal(parseSubmissionInput({ repoUrl: "https://example.com/a/b", reason: "충분히 긴 이유입니다" }).ok, false);

  assert.equal(toRepoStat({ full_name: "../x", view_count: 1 }), null);
  assert.deepEqual(toRepoStat({ full_name: "a/b", view_count: "NaN", bookmark_count: null, guide_count: 2.7 }), {
    fullName: "a/b",
    views: 0,
    bookmarks: 0,
    guides: 2,
  });
});

test("event deduper counts one event per visitor per window, in memory", () => {
  let clock = 0;
  const dedupe = createEventDeduper({ windowMs: 100, maxEntries: 2, now: () => clock });
  assert.equal(dedupe.firstTime("ip\na/b\nview"), true);
  assert.equal(dedupe.firstTime("ip\na/b\nview"), false);
  clock = 100;
  assert.equal(dedupe.firstTime("ip\na/b\nview"), true);
  dedupe.firstTime("x");
  dedupe.firstTime("y");
  assert.equal(dedupe.firstTime("ip\na/b\nview"), true, "oldest entry evicted at the cap");
});

test("/api/stats keeps working with no database and keeps the request guards", async () => {
  const ok = await statsRoute.POST(post("/api/stats", { fullName: "jsvine/pdfplumber", event: "view" }));
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { ok: true, persisted: false });
  assert.equal(ok.headers.get("cache-control"), "no-store");

  assert.equal((await statsRoute.POST(post("/api/stats", { fullName: "../x", event: "view" }))).status, 400);
  assert.equal((await statsRoute.POST(post("/api/stats", { fullName: "a/b", event: "admin" }))).status, 400);
  assert.equal((await statsRoute.POST(post("/api/stats", "{nope"))).status, 400);
  assert.equal((await statsRoute.POST(post("/api/stats", { fullName: "a/b", event: "view" }, { "content-type": "text/plain" }))).status, 415);
  assert.equal(
    (await statsRoute.POST(post("/api/stats", { fullName: "a/b", event: "view" }, { origin: "https://evil.example", "sec-fetch-site": "cross-site" }))).status,
    403,
  );
  assert.equal((await statsRoute.POST(post("/api/stats", { fullName: "a/b", event: "view", pad: "x".repeat(2_000) }))).status, 413);

  const ip = "198.51.100.7";
  let last = 0;
  for (let i = 0; i < 31; i += 1) {
    last = (await statsRoute.POST(post("/api/stats", { fullName: "a/b", event: "view" }, { "x-vercel-forwarded-for": ip }))).status;
  }
  assert.equal(last, 429);

  const repo = await statsRoute.GET(get("/api/stats?repo=jsvine/pdfplumber"));
  assert.deepEqual(await repo.json(), { enabled: false, repo: null });
  const top = await statsRoute.GET(get("/api/stats?top=10"));
  assert.deepEqual(await top.json(), { enabled: false, top: [] });
  assert.equal((await statsRoute.GET(get("/api/stats?repo=../../etc"))).status, 400);
  assert.equal((await statsRoute.GET(get("/api/stats"))).status, 400);
});

test("/api/submissions validates input and answers 503 without a database", async () => {
  const valid = { repoUrl: "https://github.com/jsvine/pdfplumber", reason: "PDF 표를 엑셀로 옮길 때 편해요" };
  const res = await submissionsRoute.POST(post("/api/submissions", valid));
  assert.equal(res.status, 503);
  const payload = (await res.json()) as { error: string };
  assert.match(payload.error, /제보/);

  assert.equal((await submissionsRoute.POST(post("/api/submissions", { ...valid, repoUrl: "https://evil.com/a/b" }))).status, 400);
  assert.equal((await submissionsRoute.POST(post("/api/submissions", { ...valid, reason: "짧" }))).status, 400);
  assert.equal(
    (await submissionsRoute.POST(post("/api/submissions", valid, { origin: "https://evil.example", "sec-fetch-site": "cross-site" }))).status,
    403,
  );

  const ip = "198.51.100.9";
  const statuses: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    statuses.push((await submissionsRoute.POST(post("/api/submissions", valid, { "x-vercel-forwarded-for": ip }))).status);
  }
  assert.deepEqual(statuses, [503, 503, 503, 429], "strict limit: 3 per visitor per 10 minutes");
});

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(ts|tsx|sql|md|example)$/.test(entry) || entry === ".env.example") out.push(path);
  }
  return out;
}

test("migration enables RLS on every table and stores no secrets or personal data", () => {
  const sql = readFileSync(join(ROOT, "supabase/migrations/0001_init.sql"), "utf8");
  const tables = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map((match) => match[1]);
  assert.deepEqual(tables, ["api_cache", "repo_stats", "repo_submissions"]);
  for (const table of tables) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security;`), table);
  }
  assert.doesNotMatch(sql, /create policy/i, "no public policies: service role only");
  assert.match(sql, /revoke all on table public\.api_cache, public\.repo_stats, public\.repo_submissions from anon, authenticated/);
  assert.match(sql, /p_field not in \('view', 'bookmark', 'guide'\)/);
  const columns = sql.replace(/--.*$/gm, "").toLowerCase();
  for (const banned of [/\bip\b/, /\bemail\b/, /api_key/, /\btoken\b/, /\bheaders?\b/, /user_agent/]) {
    assert.doesNotMatch(columns, banned, String(banned));
  }
});

test("service key stays server-only and is never exposed under a public name", () => {
  const supabaseSource = readFileSync(join(ROOT, "lib/supabase.ts"), "utf8");
  assert.ok(supabaseSource.startsWith('import "server-only";'));
  for (const file of ["lib/cache.ts", "lib/repo-stats.ts"]) {
    assert.ok(readFileSync(join(ROOT, file), "utf8").startsWith('import "server-only";'), file);
  }
  const files = [...walk(join(ROOT, "app")), ...walk(join(ROOT, "lib")), ...walk(join(ROOT, "components")), ...walk(join(ROOT, "scripts")), join(ROOT, ".env.example")];
  for (const file of files) {
    if (file.endsWith(".test.ts")) continue;
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /NEXT_PUBLIC_SUPABASE/, file);
    if (/\/(components|app)\//.test(file) && !file.includes("/app/api/")) {
      assert.doesNotMatch(text, /SUPABASE_SERVICE_ROLE_KEY|lib\/supabase|lib\/repo-stats/, file);
    }
    assert.doesNotMatch(text, /dangerouslySetInnerHTML/, file);
  }
  const clientStats = readFileSync(join(ROOT, "lib/stats-client.ts"), "utf8");
  assert.match(clientStats, /"openbuild-kr:stats-off"/, "tab flag uses the prefix the wipe button clears");
  assert.doesNotMatch(clientStats, /import (?!type)[^;]*from "\.\/(supabase|repo-stats|cache)"/);
});
