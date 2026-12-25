import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ORDERED_AI_TOOL_TEMPLATES } from "./ai-tool-templates";
import { classifyQuery, toGithubKeywords } from "./classify";
import { ERROR_PATTERNS, matchErrorPattern } from "./error-patterns";
import { filterGallery, GALLERY_CARDS, searchStore, seedToCard } from "./gallery";
import { parseRepoRoute, repoHref } from "./repo-route";
import { buildSearchQueries, isSafeRepoName, parseLiveRepo } from "./github";
import { parseReadme } from "./readme-parse";
import { SEED_REPOS, seedByName } from "./seed-catalog";
import { stepPromptsFor, withStepPrompts } from "./step-prompts";
import { buildStarterKit, starterHint } from "./starter-kit";
import { buildErrorPrompt, buildGuide, envNoteKo, filesToCreate } from "./guide";
import { installSteps } from "./install-steps";
import { usageOf } from "./usage";
import { termsIn } from "./terms";
import { KEYWORD_DICTIONARY } from "./keyword-dictionary";
import { resolveLlm, summaryLinesAreSafe } from "./llm";
import { clientIp, createRateLimiter } from "./rate-limit";
import { recommend } from "./recommend";
import { BodyTooLargeError, isJsonContentType, originAllowed, readBodyWithLimit } from "./request-guard";
import { errorHelpHref, exploreHref, exploreReposHref, repoGoalHref, scratchHref, startGoalHref } from "./flow";
import {
  buildScratchPlan,
  buildScratchPrompt,
  buildScratchStarter,
  cleanGoal,
  inferScratchEnv,
  SCRATCH_COSTS,
  SCRATCH_ENVS,
  starterKindForTool,
} from "./scratch-plan";
import { AI_TOOLS, AI_TOOL_LABEL, LLM_PROVIDERS, parseRecommendInput } from "./types";
import { cached, createMemoryCache } from "./cache";
import { githubGet, isRateLimited, resetGithubTokenBench } from "./github-client";
import { pageMetadata } from "./page-meta";
import { SITE_URL } from "./site";
import {
  clearAllUserState,
  getBookmarksSnapshot,
  parseBookmarks,
  readWizard,
  toggleBookmark,
  writeLlm,
  writeWizard,
} from "./storage";
import { parseScratchProgress, parseStartProgress } from "./wizard-progress";
import robots from "../app/robots";
import sitemap from "../app/sitemap";

const now = new Date("2026-12-18T00:00:00Z");
const headers = new Headers();
const base = { where: "recommend" as const, experience: "none" as const, ops: "free-local" as const };

const stubs = {
  now,
  search: async () => ({ ok: true as const, repos: [] }),
  interpret: async () => null,
  summarize: async () => null,
  hydrate: async () => new Map(),
  resolve: () => null,
};

test("github keywords drop hangul", () => {
  const classified = classifyQuery("PDF에서 표를 뽑아 엑셀로 저장하고 싶어요");
  assert.equal(classified.category, "pdf");
  assert.deepEqual(toGithubKeywords(classified.keywords), ["pdf", "table", "excel"]);
});

test("stock news telegram prefers data and a bot over a crypto trader", async () => {
  const result = await recommend(
    { ...base, where: "messenger", query: "주식 뉴스를 모아 텔레그램으로 보내 주는 봇" },
    headers,
    stubs,
  );
  const names = result.repos.map((repo) => repo.id);
  assert.equal(names[0], "ranaroussi/yfinance");
  assert.ok(names.includes("python-telegram-bot/python-telegram-bot"));
  assert.equal(names.includes("freqtrade/freqtrade"), false);
  assert.equal(result.repos.length >= 2 && result.repos.length <= 6, true);
  assert.equal(result.scratch.kind, "scratch");
});

test("pdf example leads with a lightweight table tool", async () => {
  const result = await recommend(
    { ...base, query: "PDF에서 표를 뽑아 엑셀로 저장하고 싶어요" },
    headers,
    stubs,
  );
  assert.equal(result.repos[0]?.id, "jsvine/pdfplumber");
  assert.ok(result.repos.some((repo) => repo.id === "camelot-dev/camelot"));
  assert.equal(result.repos.some((repo) => repo.id === "datalab-to/marker"), false);
  for (const repo of result.repos) {
    assert.equal(repo.summaryKo.length, 3);
  }
});

test("shopping prefers a scratch calculator and still lists repos", async () => {
  const result = await recommend(
    { ...base, query: "쇼핑할 때 용량 대비 단위가격을 바로 계산하고 싶어요" },
    headers,
    stubs,
  );
  assert.equal(result.preferScratch, true);
  assert.ok(result.repos.length >= 2);
  assert.equal(result.repos.some((repo) => repo.id === "yt-dlp/yt-dlp"), false);
  assert.match(result.scratch.files.join(" "), /index\.html/);
  assert.match(result.notice, /계산기/);
});

test("lecture recording stays on local speech tools", async () => {
  const result = await recommend(
    { ...base, query: "강의 녹음을 텍스트로 풀고 목차처럼 정리하고 싶어요" },
    headers,
    stubs,
  );
  assert.ok(result.repos.some((repo) => repo.id === "SYSTRAN/faster-whisper"));
});

test("rate limit still returns the seed catalog", async () => {
  const result = await recommend({ ...base, query: "PDF 표 엑셀" }, headers, {
    ...stubs,
    search: async () => ({ ok: false as const, reason: "rate" as const }),
  });
  assert.equal(result.source, "seed");
  assert.match(result.notice, /한도/);
  assert.ok(result.repos.length >= 2);
});

test("prompts stay tool-neutral and include the pasted error", () => {
  assert.deepEqual(AI_TOOLS, ["cursor", "claude-code", "chatgpt", "claude", "grok"]);
  assert.deepEqual(LLM_PROVIDERS, ["openrouter", "groq", "gemini", "xai"]);
  const project = {
    kind: "scratch" as const,
    id: "scratch:shopping",
    title: "새로 만들기 · 단위가격 계산기",
    url: null,
    summaryKo: ["a", "b", "c"] as [string, string, string],
    difficulty: "beginner" as const,
    stars: null,
    updatedAt: null,
    license: null,
    language: null,
    form: "web" as const,
    prerequisites: ["웹 브라우저"],
    stack: ["HTML"],
    install: ["설치 없음"],
    run: ["index.html 열기"],
    note: "로컬",
    files: ["index.html"],
  };
  const context = { ...base, query: "단위가격 계산기" };
  for (const tool of AI_TOOLS) {
    const guide = buildGuide(project, context, tool);
    assert.deepEqual(
      guide.map((step) => step.title),
      ["1. 설치", "2. 첫 실행", "3. 내 목적에 맞게"],
    );
    const joined = guide.map((step) => step.prompt).join("\n");
    assert.equal(/추천 도구|Grok \(추천\)|기본으로 Grok/.test(joined), false);
  }
  const prompt = buildErrorPrompt({
    tool: "claude",
    project,
    context,
    error: "ModuleNotFoundError: no module named sample",
  });
  assert.match(prompt, /ModuleNotFoundError/);
  assert.match(prompt, /Claude/);
  assert.equal(/추천 도구|Grok \(추천\)/.test(prompt), false);
});

test("input parser rejects a short query", () => {
  assert.equal(parseRecommendInput({ query: "a", where: "web", experience: "none", ops: "free-local" }), null);
  assert.ok(parseRecommendInput({ query: "PDF 표", where: "pc", experience: "basic", ops: "recommend" }));
  assert.ok(parseRecommendInput({ query: "PDF 표", where: "server", experience: "none", ops: "free-deploy" }));
});

test("github search queries stay public and repo links are constructed", () => {
  const queries = buildSearchQueries(["pdf", "table"]);
  assert.equal(queries.length, 3);
  assert.ok(queries.every((query) => query.includes("is:public")));
  assert.equal(isSafeRepoName("octocat/Hello-World"), true);
  assert.equal(isSafeRepoName("../.."), false);
  assert.equal(isSafeRepoName("foo/.."), false);
  assert.equal(isSafeRepoName("foo/bar..baz"), false);
  const repo = parseLiveRepo({
    full_name: "octocat/Hello-World",
    html_url: "javascript:alert(1)",
    stargazers_count: 1,
    description: "demo",
  });
  assert.equal(repo?.url, "https://github.com/octocat/Hello-World");
});

test("server llm fallback stays off unless explicitly allowed", () => {
  const previousFlag = process.env.ALLOW_SERVER_LLM_FALLBACK;
  const previousGroq = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "gsk_test_key_value";
  delete process.env.ALLOW_SERVER_LLM_FALLBACK;
  try {
    assert.equal(resolveLlm(new Headers()).kind, "off");
    process.env.ALLOW_SERVER_LLM_FALLBACK = "true";
    const server = resolveLlm(new Headers());
    assert.equal(server.kind, "ready");
    if (server.kind === "ready") assert.equal(server.cred.via, "server");
    const bad = new Headers({ "x-llm-provider": "groq", "x-llm-api-key": "short" });
    assert.equal(resolveLlm(bad).kind, "invalid-user");
    const good = new Headers({ "x-llm-provider": "groq", "x-llm-api-key": "user-key-123456" });
    const user = resolveLlm(good);
    assert.equal(user.kind, "ready");
    if (user.kind === "ready") assert.equal(user.cred.via, "user");
  } finally {
    if (previousFlag === undefined) delete process.env.ALLOW_SERVER_LLM_FALLBACK;
    else process.env.ALLOW_SERVER_LLM_FALLBACK = previousFlag;
    if (previousGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousGroq;
  }
});

test("recommend response does not label a server key", async () => {
  const result = await recommend({ ...base, query: "PDF 표" }, headers, {
    ...stubs,
    resolve: () => ({
      kind: "ready",
      cred: { provider: "groq", apiKey: "secret-value-123", via: "server" },
    }),
    interpret: async () => ({ keywords: ["pdf", "table"] }),
  });
  assert.equal(result.llm, "on");
  const encoded = JSON.stringify(result);
  assert.equal(encoded.includes("secret-value-123"), false);
  assert.equal(encoded.includes('"env"'), false);
});

test("client ip prefers platform headers over a spoofed forwarded chain", () => {
  assert.equal(
    clientIp(
      new Headers({
        "x-vercel-forwarded-for": "203.0.113.5",
        "x-real-ip": "198.51.100.8",
        "x-forwarded-for": "1.1.1.1, 198.51.100.7",
      }),
    ),
    "203.0.113.5",
  );
  assert.equal(
    clientIp(new Headers({ "x-real-ip": "203.0.113.9", "x-forwarded-for": "1.2.3.4, 10.0.0.8" })),
    "203.0.113.9",
  );
  assert.equal(clientIp(new Headers({ "x-forwarded-for": "1.1.1.1, 198.51.100.7" })), "198.51.100.7");
});

test("rate limiter caps each ip and the whole process", () => {
  const limiter = createRateLimiter({ ipLimit: 2, globalLimit: 3, windowMs: 60_000 });
  assert.equal(limiter.consume("a", 1_000).ok, true);
  assert.equal(limiter.consume("a", 1_001).ok, true);
  assert.equal(limiter.consume("a", 1_002).ok, false);
  assert.equal(limiter.consume("b", 1_003).ok, true);
  assert.equal(limiter.consume("c", 1_004).ok, false);
});

test("origin and content type checks reject cross-site posts", async () => {
  assert.equal(isJsonContentType("application/json; charset=utf-8"), true);
  assert.equal(isJsonContentType("text/plain"), false);
  const same = new Request("https://openbuild.example/api/recommend", {
    method: "POST",
    headers: { origin: "https://openbuild.example", host: "openbuild.example" },
  });
  const cross = new Request("https://openbuild.example/api/recommend", {
    method: "POST",
    headers: {
      origin: "https://evil.example",
      host: "openbuild.example",
      "sec-fetch-site": "cross-site",
    },
  });
  assert.equal(originAllowed(same), true);
  assert.equal(originAllowed(cross), false);

  const big = new Request("https://openbuild.example/api/recommend", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "가".repeat(10_000),
  });
  await assert.rejects(() => readBodyWithLimit(big, 20_000), BodyTooLargeError);
});

test("curated datasets stay wired and tool-neutral", () => {
  assert.equal(ERROR_PATTERNS.length, 40);
  assert.equal(KEYWORD_DICTIONARY.length, 30);
  assert.deepEqual(
    ORDERED_AI_TOOL_TEMPLATES.map((template) => template.id),
    AI_TOOLS,
  );
  const python = matchErrorPattern("python: command not found");
  assert.equal(python?.id, "python-not-found");
  assert.equal(matchErrorPattern("zzzz completely unknown failure"), null);
  const classified = classifyQuery("뽀모도로 타이머를 만들고 싶어요");
  assert.equal(classified.matched, true);
  assert.equal(classified.category, "productivity");
  assert.ok(toGithubKeywords(classified.keywords).includes("pomodoro"));
  assert.equal(summaryLinesAreSafe(["저장소를 설치합니다.", "표를 읽습니다.", "결과를 저장합니다."]), true);
  assert.equal(summaryLinesAreSafe(["https://evil.example 로 가세요", "표를 읽습니다.", "결과를 저장합니다."]), false);
});

test("matched errors keep the pasted log and the selected tool", () => {
  const project = {
    kind: "scratch" as const,
    id: "scratch:shopping",
    title: "새로 만들기 · 단위가격 계산기",
    url: null,
    summaryKo: ["a", "b", "c"] as [string, string, string],
    difficulty: "beginner" as const,
    stars: null,
    updatedAt: null,
    license: null,
    language: null,
    form: "web" as const,
    prerequisites: ["웹 브라우저"],
    stack: ["HTML"],
    install: ["설치 없음"],
    run: ["index.html 열기"],
    note: "로컬",
    files: ["index.html"],
  };
  const context = { ...base, query: "단위가격 계산기" };
  const prompt = buildErrorPrompt({
    tool: "cursor",
    project,
    context,
    error: "ModuleNotFoundError: no module named sample",
    osLabel: "Windows",
  });
  assert.match(prompt, /ModuleNotFoundError/);
  assert.match(prompt, /Cursor/);
  assert.equal(/추천 도구|Grok \(추천\)/.test(prompt), false);
  const guide = buildGuide(project, context, "cursor");
  assert.match(guide[0]?.prompt ?? "", /README와 설정 파일/);
});

test("catalog has one hundred verified public repos with Korean card fields", () => {
  assert.equal(SEED_REPOS.length, 215);
  assert.equal(GALLERY_CARDS.length, 215);
  const names = new Set(SEED_REPOS.map((repo) => repo.fullName.toLowerCase()));
  assert.equal(names.size, 215, "no duplicate full_name");
  for (const repo of SEED_REPOS) {
    assert.equal(isSafeRepoName(repo.fullName), true);
    assert.ok(repo.headlineKo.length > 8);
    assert.ok(repo.useCaseKo.length > 8);
    assert.ok(repo.prosKo.length > 8);
    assert.ok(repo.watchoutKo.length > 8);
    assert.ok(repo.setupMinutes >= 5);
    assert.ok(repo.prerequisites.length > 0);
  }
});

test("zero-key gallery scoring prefers pdf table tools for a Korean query", () => {
  const cards = filterGallery({
    query: "PDF에서 표를 뽑아 엑셀로 저장하고 싶어요",
    category: "all",
    difficulty: "all",
    sort: "popular",
    where: "pc",
    experience: "none",
    ops: "free-local",
  });
  assert.equal(cards[0]?.id, "jsvine/pdfplumber");
});

test("readme parser extracts install commands without returning html", () => {
  const parsed = parseReadme(`
# Demo
Install with pip.

\`\`\`
pip install pdfplumber pandas
git clone https://github.com/jsvine/pdfplumber.git
\`\`\`

Requires Python 3.11 and a .env key.
<script>alert(1)</script>
`);
  assert.ok(parsed.commands.some((command) => command.includes("pip install pdfplumber")));
  assert.ok(parsed.commands.some((command) => command.includes("git clone")));
  assert.ok(parsed.requirements.includes("Python"));
  assert.equal(parsed.excerpt.includes("<script>"), false);
  assert.equal(parsed.excerpt.includes("alert(1)"), true);
});

test("store search filters the catalog and repo routes stay safe", () => {
  const all = searchStore({ query: "", category: "all", difficulty: "all", sort: "popular" });
  assert.equal(all.length, 215);
  for (const shelf of ["pdf", "media", "finance", "automation", "agent", "productivity", "site", "selfhost"] as const) {
    assert.ok(searchStore({ query: "", category: shelf, difficulty: "all", sort: "popular" }).length >= 3, shelf);
  }
  const pdf = searchStore({ query: "pdfplumber", category: "all", difficulty: "all", sort: "popular" });
  assert.equal(pdf[0]?.id, "jsvine/pdfplumber");
  assert.equal(pdf.length < 10, true);
  assert.equal(parseRepoRoute("jsvine", "pdfplumber"), "jsvine/pdfplumber");
  assert.equal(parseRepoRoute("..", "pdfplumber"), null);
  assert.equal(parseRepoRoute("jsvine", ".."), null);
  assert.equal(repoHref("jsvine/pdfplumber"), "/repo/jsvine/pdfplumber");
});

test("starter kit stays tool-neutral and includes stack hints", () => {
  const project = GALLERY_CARDS[0];
  assert.ok(project);
  for (const kind of ["claude", "cursor", "generic"] as const) {
    const text = buildStarterKit(project, kind);
    assert.match(text, /없는 설치 플래그/);
    assert.equal(/추천 도구|Grok \(추천\)/.test(text), false);
    assert.match(text, /https:\/\/github.com\//);
  }
});

test("flow links carry the goal as an encoded q and keep repo routes safe", () => {
  assert.equal(exploreHref("  PDF 표 추출 "), "/explore?q=PDF%20%ED%91%9C%20%EC%B6%94%EC%B6%9C");
  assert.equal(exploreHref(""), "/explore");
  assert.equal(exploreReposHref("표"), "/explore/repos?q=%ED%91%9C");
  assert.equal(scratchHref("a&b=c"), "/scratch?q=a%26b%3Dc");
  assert.equal(repoGoalHref("jsvine/pdfplumber", "표"), "/repo/jsvine/pdfplumber?q=%ED%91%9C");
  assert.equal(repoGoalHref("jsvine/pdfplumber"), "/repo/jsvine/pdfplumber");
  assert.equal(startGoalHref("jsvine/pdfplumber", "표"), "/repo/jsvine/pdfplumber/start?q=%ED%91%9C");
  assert.equal(repoGoalHref("../etc", "x"), null);
  assert.equal(cleanGoal("  a\u0000\n b  "), "a b");
  assert.equal(cleanGoal("x".repeat(500)).length, 400);
});

test("scratch plan picks a stack per environment", () => {
  assert.equal(inferScratchEnv("폰에서 쓰는 가계부 앱"), "mobile");
  assert.equal(inferScratchEnv("PDF 표를 보여 주는 웹사이트"), "web");
  assert.equal(inferScratchEnv("PDF에서 표를 뽑아 엑셀로 저장"), "pc");

  const pc = buildScratchPlan("PDF에서 표를 뽑아 엑셀로 저장하고 싶어요", "pc", "free-local");
  assert.match(pc.stackLabel, /^Python/);
  assert.ok(pc.stack.includes("pdfplumber"));

  const web = buildScratchPlan("PDF에서 표를 뽑아 엑셀로 저장하고 싶어요", "web", "free-deploy");
  assert.match(web.stackLabel, /Streamlit/);
  assert.ok(web.install.some((line) => line.startsWith("pip install streamlit")));

  const audio = buildScratchPlan("강의 녹음을 텍스트로 풀고 싶어요", "web", "free-local");
  const pip = audio.install.find((line) => line.startsWith("pip install")) ?? "";
  assert.equal(/ffmpeg/.test(pip), false, "ffmpeg is not a pip package");

  const mobile = buildScratchPlan("쇼핑할 때 단위가격을 바로 계산", "mobile", "free-local");
  assert.match(mobile.stackLabel, /Next\.js/);
  assert.ok(mobile.folders.some((line) => line.includes("manifest")));

  for (const env of SCRATCH_ENVS) {
    for (const cost of SCRATCH_COSTS) {
      const plan = buildScratchPlan("텔레그램으로 주식 뉴스를 보내는 봇", env, cost);
      assert.equal(plan.mvp.length, 3);
      assert.ok(plan.security.some((line) => line.includes(".gitignore")));
      assert.ok(plan.folders.length >= 4);
    }
  }
  assert.ok(
    buildScratchPlan("문서 질의", "web", "paid-ok").security.some((line) => line.includes("브라우저 번들")),
  );
});

test("scratch starter and prompt stay tool-neutral", () => {
  const plan = buildScratchPlan("유튜브 영상 링크를 넣으면 요약", "pc", "free-local");
  assert.equal(starterKindForTool("cursor"), "cursor");
  assert.equal(starterKindForTool("claude-code"), "claude");
  for (const tool of ["chatgpt", "claude", "grok"] as const) assert.equal(starterKindForTool(tool), "generic");

  for (const kind of ["claude", "cursor", "generic"] as const) {
    const text = buildScratchStarter(plan, kind);
    assert.match(text, /## 폴더 구조/);
    assert.match(text, /## 보안 기본 원칙/);
    assert.equal(/추천 도구|\(추천\)/.test(text), false);
  }
  const generic = buildScratchStarter(plan, "generic");
  for (const tool of AI_TOOLS) assert.ok(generic.includes(AI_TOOL_LABEL[tool]));

  const lengths = AI_TOOLS.map((tool) => {
    const prompt = buildScratchPrompt(plan, tool);
    assert.ok(prompt.includes(`붙여 넣을 도구: ${AI_TOOL_LABEL[tool]}`));
    assert.ok(prompt.includes(plan.query));
    assert.equal(/추천/.test(prompt.replace(plan.query, "")), false);
    return prompt.length;
  });
  assert.ok(Math.max(...lengths) - Math.min(...lengths) < 400, "prompts get similar treatment");
});

test("connect modal speaks plain Korean and keeps every provider equal", () => {
  const source = readFileSync(new URL("../components/connect-modal.tsx", import.meta.url), "utf8");
  const visible = source.replace(/\{[^{}]*\}/g, " ");
  for (const jargon of ["sessionStorage", "localStorage", "요청 헤더", "헤더"]) {
    assert.equal(visible.includes(jargon), false, `modal copy mentions ${jargon}`);
  }
  assert.match(source, /이 탭을 닫으면 자동으로 지워지며, 서버에는 저장하지 않습니다/);
  assert.match(source, /내 키·기록 전부 지우기/);
  assert.match(source, /LLM_PROVIDERS\.map/);
  assert.equal(/추천/.test(source), false);
  assert.equal(LLM_PROVIDERS.length, 4);
});

test("memory cache honours TTL, evicts least recently used, and skips ttl 0", async () => {
  let clock = 1_000;
  const store = createMemoryCache({ maxEntries: 2, now: () => clock });
  await store.set("a", 1, 100);
  await store.set("b", 2, 100);
  assert.equal(await store.get("a"), 1); // a is now most recent
  await store.set("c", 3, 100); // evicts b
  assert.equal(await store.get("b"), undefined);
  assert.equal(await store.get("c"), 3);
  clock += 101;
  assert.equal(await store.get("a"), undefined);

  let loads = 0;
  const load = async () => {
    loads += 1;
    return { ok: false };
  };
  await cached("k", () => 0, load, store);
  await cached("k", () => 0, load, store);
  assert.equal(loads, 2, "ttl 0 is never cached");
  await cached("k2", () => 50, load, store);
  await cached("k2", () => 50, load, store);
  assert.equal(loads, 3);
});

test("github token is attached, and a rejected token falls back to anonymous without leaking", async () => {
  const previous = process.env.GITHUB_TOKEN;
  const secret = "ghp_secretvalue1234567890";
  process.env.GITHUB_TOKEN = secret;
  resetGithubTokenBench();
  const logged: string[] = [];
  const originalError = console.error;
  console.error = (...args: unknown[]) => logged.push(args.map(String).join(" "));
  try {
    const seen: (string | null)[] = [];
    const ok = await githubGet("/repos/jsvine/pdfplumber", {
      fetcher: async (_url, init) => {
        seen.push(new Headers(init.headers).get("authorization"));
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(ok.auth, "token");
    assert.deepEqual([...seen], [`Bearer ${secret}`]);

    seen.length = 0;
    const retried = await githubGet("/repos/jsvine/pdfplumber", {
      fetcher: async (_url, init) => {
        const auth = new Headers(init.headers).get("authorization");
        seen.push(auth);
        return new Response("{}", { status: auth ? 401 : 200 });
      },
    });
    assert.equal(retried.auth, "anonymous");
    assert.equal(retried.response.status, 200);
    assert.deepEqual([...seen], [`Bearer ${secret}`, null]);

    // While benched, the token is not sent at all.
    seen.length = 0;
    await githubGet("/repos/a/b", {
      fetcher: async (_url, init) => {
        seen.push(new Headers(init.headers).get("authorization"));
        return new Response("{}", { status: 200 });
      },
    });
    assert.deepEqual([...seen], [null]);
    resetGithubTokenBench();

    // A rate-limit 403 is not mistaken for a bad token.
    seen.length = 0;
    const limited = await githubGet("/search/repositories?q=x", {
      fetcher: async (_url, init) => {
        seen.push(new Headers(init.headers).get("authorization"));
        return new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0" } });
      },
    });
    assert.equal(limited.auth, "token");
    assert.equal(seen.length, 1);
    assert.equal(isRateLimited(limited.response), true);

    await assert.rejects(githubGet("https://evil.example/x"));
    assert.equal(logged.some((line) => line.includes(secret)), false, "token must not be logged");
  } finally {
    console.error = originalError;
    resetGithubTokenBench();
    if (previous === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = previous;
  }
});

test("saved bookmarks and wizard progress are validated on read", () => {
  assert.deepEqual(parseBookmarks(JSON.stringify(["jsvine/pdfplumber", "../x", 3, "jsvine/pdfplumber", "a/b"])), [
    "jsvine/pdfplumber",
    "a/b",
  ]);
  assert.deepEqual(parseBookmarks("not json"), []);
  assert.deepEqual(parseBookmarks(JSON.stringify({ a: 1 })), []);

  assert.equal(parseScratchProgress(null, null), null);
  const bad = parseScratchProgress({ step: 99, env: "moon", cost: "free", tool: "skynet", starter: "x" }, null);
  assert.deepEqual(bad, { step: 1, env: null, cost: null, tool: null, starter: null, experience: "none" });
  assert.equal(parseScratchProgress({ step: 4, env: "web", cost: null }, "cursor")?.step, 2, "no cost, back to step 2");
  assert.equal(parseScratchProgress({ step: 5, env: "web", cost: "paid-ok" }, null)?.step, 3, "no tool, back to step 3");
  assert.equal(parseScratchProgress({ step: 5, env: "web", cost: "paid-ok" }, "grok")?.step, 5);
  const start = parseStartProgress({ step: 3, tool: "claude", env: "mobile", starter: "claude", goal: " a\u0000b " }, null);
  assert.deepEqual(start, { step: 3, env: "mobile", tool: "claude", starter: "claude", goal: "a b", stage: "prep", experience: "none" });
  assert.equal(parseStartProgress({ step: 3 }, null)?.step, 1);
});

test("wiping user data clears keys, bookmarks and wizard progress together", () => {
  class MemoryStorage {
    private map = new Map<string, string>();
    get length() {
      return this.map.size;
    }
    key(index: number) {
      return [...this.map.keys()][index] ?? null;
    }
    getItem(key: string) {
      return this.map.get(key) ?? null;
    }
    setItem(key: string, value: string) {
      this.map.set(key, String(value));
    }
    removeItem(key: string) {
      this.map.delete(key);
    }
  }
  const local = new MemoryStorage();
  const session = new MemoryStorage();
  const globals = globalThis as unknown as { window?: unknown };
  const previous = globals.window;
  globals.window = { localStorage: local, sessionStorage: session };
  try {
    local.setItem("other-site:keep", "1");
    writeLlm({ provider: "groq", apiKey: "gsk_1234567890abcdef" }, false);
    writeLlm({ provider: "gemini", apiKey: "AIza1234567890abcdef" }, true);
    assert.equal(toggleBookmark("jsvine/pdfplumber"), true);
    assert.equal(toggleBookmark("../etc"), false);
    writeWizard("scratch", "PDF 표", { step: 3 });
    assert.deepEqual(getBookmarksSnapshot(), ["jsvine/pdfplumber"]);
    assert.ok(readWizard("scratch", "PDF 표"));
    assert.ok(local.length >= 3);

    clearAllUserState();
    assert.deepEqual(getBookmarksSnapshot(), []);
    assert.equal(readWizard("scratch", "PDF 표"), null);
    assert.equal(session.length, 0);
    assert.equal(local.length, 1, "only other sites' keys remain");
    assert.equal(local.getItem("other-site:keep"), "1");
  } finally {
    globals.window = previous;
  }
});

test("sitemap, robots and page metadata point at the public site", () => {
  const entries = sitemap();
  const urls = entries.map((entry) => entry.url);
  for (const path of ["/", "/store", "/error-119"]) assert.ok(urls.includes(`${SITE_URL}${path}`), path);
  const repoUrls = urls.filter((url) => url.startsWith(`${SITE_URL}/repo/`));
  assert.equal(repoUrls.length, 215);
  assert.ok(urls.every((url) => url.startsWith(SITE_URL) && !url.includes("..")));
  assert.equal(new Set(urls).size, urls.length);

  const rules = robots();
  assert.equal(rules.sitemap, `${SITE_URL}/sitemap.xml`);
  const disallow = Array.isArray(rules.rules) ? rules.rules[0]?.disallow : rules.rules.disallow;
  assert.ok(([] as string[]).concat(disallow ?? []).includes("/api/"));

  const meta = pageMetadata({ title: "스토어", description: "설명", path: "/store" });
  assert.equal(meta.openGraph?.locale, "ko_KR");
  assert.equal(meta.alternates?.canonical, "/store");
  assert.equal(meta.robots, undefined);
  assert.deepEqual(pageMetadata({ title: "x", description: "y", path: "/explore", index: false }).robots, {
    index: false,
    follow: true,
  });
});

const OFFLINE = {
  search: async () => ({ ok: false as const, reason: "error" as const }),
  hydrate: async () => new Map<string, { stars: number; pushedAt: string }>(),
};

test("uppercase words are classified like lowercase ones, and merging a PDF finds merge tools", async () => {
  for (const [upper, lower] of [
    ["PDF 여러 개를 합치고 싶어", "pdf 여러 개를 합치고 싶어"],
    ["YouTube 영상 요약", "youtube 영상 요약"],
    ["Telegram 봇", "telegram 봇"],
    ["XLSX 정리", "xlsx 정리"],
  ]) {
    assert.deepEqual(classifyQuery(upper), classifyQuery(lower), upper);
    assert.equal(classifyQuery(upper).matched, true, upper);
  }
  const result = await recommend(
    { query: "PDF 여러 개를 합치고 싶어", where: "recommend", experience: "none", ops: "free-local" },
    new Headers(),
    OFFLINE,
  );
  const top = result.repos.slice(0, 3).map((repo) => repo.id);
  assert.ok(top.includes("py-pdf/pypdf") && top.includes("pdfarranger/pdfarranger"), top.join(", "));
  // Asking for a table still finds table tools first.
  assert.ok(classifyQuery("PDF에서 표를 뽑아 합치기").tags.includes("table"));
});

test("the first-run prompt creates a script the repo does not ship", () => {
  const card = (name: string) => withStepPrompts(seedToCard(seedByName(name)!));
  const context = { ...base, query: "PDF 여러 개를 합치고 싶어" };
  assert.deepEqual(filesToCreate(card("py-pdf/pypdf")), ["merge.py"]);
  assert.deepEqual(filesToCreate(card("ranaroussi/yfinance")), ["prices.py"]);
  assert.deepEqual(filesToCreate(card("Comfy-Org/ComfyUI")), [], "an app ships its own main.py");
  for (const tool of AI_TOOLS) {
    const run = buildGuide(card("py-pdf/pypdf"), context, tool)[1].prompt;
    assert.match(run, /merge\.py 파일은 저장소에 들어 있지 않고 아직 없다/);
    assert.ok(run.includes(stepPromptsFor("py-pdf/pypdf")!.run), "the repo's own run prompt is used");
  }
});

test("the visitor's goal replaces the repo's sample request", () => {
  const card = withStepPrompts(seedToCard(seedByName("ranaroussi/yfinance")!));
  const sample = card.stepPrompts!.customize;
  const goal = "주식 차트를 그리고 싶어";
  const own = buildGuide(card, { ...base, query: goal }, "chatgpt")[2].prompt;
  assert.ok(own.includes(goal));
  assert.equal(own.includes(sample), false, "no competing request");
  const noGoal = buildGuide(card, { ...base, query: card.headlineKo! }, "chatgpt", { ownGoal: false })[2].prompt;
  assert.ok(noGoal.includes(sample));
});

test("no prompt claims work the visitor has not done yet", () => {
  const card = withStepPrompts(seedToCard(seedByName("py-pdf/pypdf")!));
  const plan = buildScratchPlan("출석 체크 앱", "mobile", "free-local");
  for (const tool of AI_TOOLS) {
    const [prep] = buildGuide(card, { ...base, query: "PDF 합치기" }, tool);
    assert.doesNotMatch(prep.prompt, /실행에 성공했어|실행됐어|방금 GitHub에서 받은|붙여넣는 README/, tool);
    const scratch = buildScratchPrompt(plan, tool);
    assert.doesNotMatch(scratch, /GitHub 프로젝트를 내려받아|로컬에서 실행해 줘|설치는 끝났|README 내용을/, tool);
    assert.match(scratch.split("\n")[0], /새 프로젝트를 처음부터/, tool);
  }
  // The wizard opens on the install prompt, and a saved stage is validated.
  assert.equal(parseStartProgress({ step: 4, tool: "claude" }, null)?.stage, "prep");
  assert.equal(parseStartProgress({ step: 4, tool: "claude", stage: "run" }, null)?.stage, "run");
  assert.equal(parseStartProgress({ step: 4, tool: "claude", stage: "x" }, null)?.stage, "prep");
});

test("permission errors are diagnosed by who raised them", () => {
  const cases: Array<[string, string]> = [
    ["PermissionError: [Errno 13] Permission denied: 'merged.pdf'", "script-permission-denied"],
    ["ERROR: Could not install packages due to an OSError: [Errno 13] Permission denied: '/usr/lib'", "script-permission-denied"],
    ["bash: ./run.sh: Permission denied", "script-permission-denied"],
    ["npm ERR! code EACCES\nnpm ERR! Error: EACCES: permission denied, mkdir '/usr/lib/node_modules'", "npm-eacces"],
    ["npm error code EACCES\nnpm error syscall mkdir\nnpm error Error: EACCES: permission denied", "npm-eacces"],
    ["git@github.com: Permission denied (publickey).", "git-publickey"],
    ["permission denied while trying to connect to the Docker daemon socket", "docker-permission-denied"],
  ];
  for (const [log, id] of cases) assert.equal(matchErrorPattern(log)?.id, id, log);
});

test("Korean Windows 'command not found' logs reach the right pattern", () => {
  const cases: Array<[string, string]> = [
    ["'python'은(는) 내부 또는 외부 명령, 실행할 수 있는 프로그램, 또는\n배치 파일이 아닙니다.", "python-not-found"],
    ["pip : 'pip' 용어가 cmdlet, 함수, 스크립트 파일 또는 실행할 수 있는 프로그램 이름으로 인식되지 않습니다.", "pip-not-found"],
    ["'npm'은(는) 내부 또는 외부 명령, 실행할 수 있는 프로그램, 또는 배치 파일이 아닙니다.", "node-not-found"],
    ["git : 'git' 용어가 cmdlet, 함수, 스크립트 파일 이름으로 인식되지 않습니다.", "git-not-found"],
    ["'docker'은(는) 내부 또는 외부 명령, 실행할 수 있는 프로그램, 또는 배치 파일이 아닙니다.", "docker-daemon-not-running"],
    ["bash: npm: 명령어를 찾을 수 없음", "node-not-found"],
  ];
  for (const [log, id] of cases) assert.equal(matchErrorPattern(log)?.id, id, log);
});

test("install rows add the activation step, link releases, and copy only real commands", () => {
  const pypdf = installSteps(seedByName("py-pdf/pypdf")!.install, { kind: "repo", id: "py-pdf/pypdf" });
  assert.deepEqual(pypdf.map((step) => step.kind), ["command", "activate", "command"]);
  const arranger = seedByName("pdfarranger/pdfarranger")!;
  const [first] = installSteps(arranger.install, { kind: "repo", id: arranger.fullName });
  assert.deepEqual(first.kind === "text" && first.href, "https://github.com/pdfarranger/pdfarranger/releases");
  assert.match(first.kind === "text" ? first.text : "", /윈도우/);
  assert.ok(seedByName("Stirling-Tools/Stirling-PDF")!.run[0].startsWith("docker run "));
  assert.match(seedByName("ranaroussi/yfinance")!.install.join(" "), /matplotlib openpyxl/);
  const prep = buildGuide(seedToCard(seedByName("py-pdf/pypdf")!), { ...base, query: "PDF 합치기" }, "grok")[0].prompt;
  assert.match(prep, /가상환경 켜기: 윈도우/);
});

test("a phone choice stays a phone choice in the prompt", () => {
  const card = seedToCard(seedByName("py-pdf/pypdf")!);
  for (const step of buildGuide(card, { ...base, query: "PDF 합치기", where: "mobile" }, "chatgpt")) {
    assert.match(step.prompt, /어디서: 모바일/);
    assert.match(step.prompt, /설치와 실행은 PC에서/);
  }
  assert.match(envNoteKo(card, "mobile"), /폰에 설치할 수 없어요/);
  assert.doesNotMatch(envNoteKo(seedToCard(seedByName("localsend/localsend")!), "mobile"), /설치할 수 없어요/);
});

test("rule files go to the chat for chat tools and to the folder for editors", () => {
  for (const tool of ["chatgpt", "claude", "grok"] as const) {
    assert.doesNotMatch(starterHint(tool, "AI-INSTRUCTIONS.md", "copy") + starterHint(tool, "AI-INSTRUCTIONS.md", "download"), /폴더/);
  }
  for (const tool of ["cursor", "claude-code"] as const) assert.match(starterHint(tool, "CLAUDE.md", "copy"), /폴더/);
});

test("cards say whether code is needed, and stay silent outside the catalog", () => {
  assert.equal(usageOf({ id: "py-pdf/pypdf" }), "code");
  assert.equal(usageOf({ id: "pdfarranger/pdfarranger" }), "app");
  assert.equal(usageOf({ id: "Stirling-Tools/Stirling-PDF" }), "setup");
  assert.equal(usageOf({ id: "yt-dlp/yt-dlp" }), "command");
  assert.equal(usageOf({ id: "someone/unknown" }), null);
});

test("merge searches show every PDF merge tool, and only for PDF", () => {
  const find = (query: string) =>
    searchStore({ query, category: "all", difficulty: "all", sort: "popular" }).map((card) => card.id);
  for (const query of ["합치기", "PDF 합치기", "PDF 여러 개를 합치고 싶어"]) {
    const ids = find(query);
    for (const id of ["py-pdf/pypdf", "pdfarranger/pdfarranger", "Stirling-Tools/Stirling-PDF"]) assert.ok(ids.includes(id), `${query}: ${id}`);
    assert.ok(ids.length < 10, `${query} stays focused (${ids.length})`);
  }
  assert.equal(classifyQuery("엑셀 파일 합치기").tags.includes("merge"), false);
  assert.equal(classifyQuery("영상 합치기").tags.includes("merge"), false);
});

test("new-project plans match the environment and keep records", () => {
  const goal = "우리 반 출석 체크 앱";
  for (const env of SCRATCH_ENVS) {
    const plan = buildScratchPlan(goal, env, "free-deploy");
    const mvp = plan.mvp.join("\n");
    assert.match(mvp, /출석·지각·결석/, env);
    assert.match(mvp, /저장: /, env);
    assert.doesNotMatch(mvp, /짧은 파이썬 스크립트/, env);
    assert.match(buildScratchPrompt(plan, "claude"), /저장: /);
  }
  assert.match(buildScratchPlan(goal, "web", "free-deploy").mvp.join(" "), /무료 호스팅은 다시 시작하면/);
  const other = buildScratchPlan("동아리 소개 페이지", "mobile", "free-local");
  assert.doesNotMatch(buildScratchStarter(other, "generic"), /파이썬 스크립트/);
  assert.match(buildScratchPrompt(other, "claude"), /세 개까지 먼저 제안/);
});

test("prerequisites are explained and license jargon is gone", () => {
  assert.deepEqual(termsIn(["Python 3.11+", "pip"]).map((term) => term.word), ["Python", "pip"]);
  assert.deepEqual(termsIn(["GitHub 계정", "사진 폴더"]), []);
  for (const repo of SEED_REPOS) assert.doesNotMatch(repo.note, /SPDX/, repo.fullName);
});

test("README excerpts drop badges and tables and end at a sentence", () => {
  const excerpt = parseReadme(
    ["# Tool", "[![CI](https://x/y.svg)](https://x)", "| a | b |", "| --- | --- |", "[link]: https://example.com", "Merge &amp; split. ", "word ".repeat(60) + "end. ", "tail ".repeat(400)].join("\n"),
  ).excerpt;
  assert.doesNotMatch(excerpt, /\||example\.com|&amp;|\]/);
  assert.match(excerpt, /Merge & split\./);
  assert.ok(excerpt.length <= 902 && excerpt.endsWith("…"));
});

test("a searched store list keeps the chosen sort", () => {
  const stars = searchStore({ query: "pdf", category: "all", difficulty: "all", sort: "popular" }).map((card) => card.stars ?? 0);
  assert.deepEqual(stars, [...stars].sort((a, b) => b - a));
  assert.equal(searchStore({ query: "pypdf", category: "all", difficulty: "all", sort: "popular" })[0]?.id, "py-pdf/pypdf");
});

test("error 119 links carry only a safe repo name and the goal", () => {
  assert.equal(errorHelpHref({ repo: "py-pdf/pypdf", goal: "PDF 합치기" }), "/error-119?repo=py-pdf%2Fpypdf&q=PDF+%ED%95%A9%EC%B9%98%EA%B8%B0");
  assert.equal(errorHelpHref({ repo: "../x", goal: " " }), "/error-119");
});

test("prompts speak to the chosen experience and match the screen's step names", () => {
  const card = seedToCard(seedByName("py-pdf/pypdf")!);
  const plan = buildScratchPlan("동아리 소개 페이지", "web", "free-local");
  for (const tool of AI_TOOLS) {
    const text = buildGuide(card, { ...base, query: "PDF 합치기", experience: "dev" }, tool).map((step) => step.prompt).join("\n") + buildScratchPrompt(plan, tool, "dev");
    assert.match(text, /나는 개발자다/, tool);
    assert.doesNotMatch(text, /코딩을 전혀 모른다|초보자|코딩을 처음|코딩을 몰라도|Step \d/, tool);
    assert.match(buildScratchPrompt(plan, tool), /코딩을 전혀 모른다/, tool);
  }
  assert.equal(parseStartProgress({ step: 1, experience: "dev" }, null)?.experience, "dev");
  assert.equal(parseScratchProgress({ step: 1, experience: "boss" }, null)?.experience, "none");
});
