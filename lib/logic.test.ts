import assert from "node:assert/strict";
import test from "node:test";
import { classifyQuery, toGithubKeywords } from "./classify";
import { buildErrorPrompt, buildGuide } from "./guide";
import { recommend } from "./recommend";
import { AI_TOOLS, LLM_PROVIDERS, parseRecommendInput } from "./types";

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
  assert.equal(result.repos.length >= 2 && result.repos.length <= 3, true);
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
      ["Step 1. 준비물 설치", "Step 2. 뼈대 실행", "Step 3. 내 입맛대로 개조"],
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
});
