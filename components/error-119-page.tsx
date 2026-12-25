"use client";

import { ChipCheck, choiceClass } from "./choice";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { CopyButton } from "@/components/copy-button";
import { ERROR_CATEGORIES, matchErrorPattern, type ErrorCategory, type ErrorPattern } from "@/lib/error-patterns";
import { isSafeRepoName, publicRepoUrl } from "@/lib/github-name";
import { buildErrorPrompt } from "@/lib/guide";
import { cleanGoal } from "@/lib/scratch-plan";
import { getAiToolServerSnapshot, getAiToolSnapshot, subscribeAiTool, writeAiTool } from "@/lib/storage";
import { AI_TOOLS, AI_TOOL_LABEL, type GuideContext, type ProjectCard } from "@/lib/types";

const FALLBACK_PROJECT: ProjectCard = {
  kind: "scratch",
  id: "scratch:error-lab",
  title: "일반 디버깅",
  url: null,
  summaryKo: ["로그를 보고 원인을 찾습니다.", "선택한 AI 도구에 붙여 넣습니다.", "로그는 서버로 보내지 않습니다."],
  difficulty: "beginner",
  stars: null,
  updatedAt: null,
  license: null,
  language: null,
  form: "cli",
  prerequisites: ["터미널 로그"],
  stack: ["로컬 로그"],
  install: ["설치 없음"],
  run: ["로그 붙여 넣기"],
  note: "로그는 브라우저 안에서만 다룹니다.",
  files: ["log.txt"],
};

const CONTEXT: GuideContext = {
  query: "오픈소스 시작하기",
  where: "pc",
  experience: "none",
  ops: "free-local",
};

/** What the visitor was working on when they opened this page from a guide. */
type HelpContext = { repo: string | null; goal: string };
const NO_CONTEXT: HelpContext = { repo: null, goal: "" };

function projectFor({ repo, goal }: HelpContext): ProjectCard {
  if (!repo && !goal) return FALLBACK_PROJECT;
  return {
    ...FALLBACK_PROJECT,
    kind: repo ? "repo" : "scratch",
    id: repo ?? FALLBACK_PROJECT.id,
    title: repo ?? "새로 만드는 프로젝트",
    url: repo ? publicRepoUrl(repo) : null,
    prerequisites: [],
    stack: [],
    files: [],
    note: repo ? "설치와 실행 방법은 이 저장소의 현재 README를 기준으로 해라." : "처음부터 새로 만드는 작은 프로젝트다.",
  };
}

/** Reads `?repo=` and `?q=` in the browser. The page itself stays prerendered. */
export function Error119WithContext({ patterns }: { patterns: ErrorPattern[] }) {
  const params = useSearchParams();
  const repo = params.get("repo");
  return (
    <Error119Page
      patterns={patterns}
      context={{ repo: repo && isSafeRepoName(repo) ? repo : null, goal: cleanGoal(params.get("q")) }}
    />
  );
}

/**
 * `patterns` comes from the server (Supabase rows, or the static 40 when the database is off).
 * The pasted log stays in this component: it is matched and turned into a prompt in the browser,
 * and never sent to the server.
 */
export function Error119Page({
  patterns: allPatterns,
  context = NO_CONTEXT,
}: {
  patterns: ErrorPattern[];
  context?: HelpContext;
}) {
  const tool = useSyncExternalStore(subscribeAiTool, getAiToolSnapshot, getAiToolServerSnapshot);
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState<ErrorCategory | "all">("all");
  const [errorText, setErrorText] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const match = matchErrorPattern(errorText, allPatterns);
  const prompt =
    errorText.trim().length >= 8 || match
      ? buildErrorPrompt({
          tool,
          project: projectFor(context),
          context: { ...CONTEXT, query: context.goal || (context.repo ? `${context.repo} 실행하기` : CONTEXT.query) },
          error: errorText.trim(),
          patterns: allPatterns,
        })
      : "";

  const patterns = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const inFamily = family === "all" ? allPatterns : allPatterns.filter((pattern) => pattern.category === family);
    if (!needle) return inFamily;
    return inFamily.filter((pattern) => {
      const haystack = [pattern.titleKo, pattern.plainCauseKo, ...pattern.matchKeywords, ...pattern.quickFixStepsKo]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [query, family, allPatterns]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-[28px] font-semibold tracking-tight">에러 119</h1>
      <p className="mt-2 max-w-3xl text-sm leading-7 text-body">
        초보자가 자주 보는 오류 <span className="tabular-nums">{allPatterns.length}</span>가지를 찾고, 로그를 붙이면
        원인과 바로 할 일을 보여 줍니다. 로그는 서버로 보내지 않습니다.
      </p>

      {context.repo || context.goal ? (
        <div
          data-testid="error-context"
          className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-2 text-sm"
        >
          <p className="min-w-0 break-words py-1 leading-6 text-body">
            {[context.repo, context.goal].filter(Boolean).join(" · ")}
            <span className="block text-xs text-muted">디버깅 프롬프트에 함께 넣어요.</span>
          </p>
          <Link href="/error-119" replace scroll={false} className="inline-flex min-h-11 shrink-0 items-center px-2 text-muted hover:text-ink">
            빼기
          </Link>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="AI 도구">
        {AI_TOOLS.map((id) => (
          <button
            key={id}
            type="button"
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm ${choiceClass(tool === id)}`}
            aria-pressed={tool === id}
            onClick={() => writeAiTool(id)}
          >
            <ChipCheck selected={tool === id} />
            {AI_TOOL_LABEL[id]}
          </button>
        ))}
      </div>

      <section className="mt-6 rounded-[10px] border border-line bg-card p-5">
        <h2 className="text-lg font-semibold">로그 붙여 넣기</h2>
        <label className="mt-4 block text-sm font-medium" htmlFor="error-lab-log">
          오류 로그
          <textarea
            id="error-lab-log"
            data-testid="error-input"
            className="mt-2 min-h-32 w-full rounded-lg border border-line bg-elevated px-4 py-3 text-base text-ink outline-none focus:border-line-strong"
            value={errorText}
            maxLength={8000}
            placeholder="예: python: command not found"
            onChange={(event) => setErrorText(event.target.value)}
          />
        </label>
        {match ? (
          <div className="mt-4 rounded-lg border border-line bg-elevated p-4" data-testid="error-match">
            <p className="text-sm font-medium">{match.titleKo}</p>
            <p className="mt-2 text-sm leading-6 text-body">{match.plainCauseKo}</p>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-body">
              {match.quickFixStepsKo.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        ) : errorText.trim().length >= 8 ? (
          <p className="mt-4 text-sm text-muted">알려진 패턴과 바로 맞지 않습니다. 아래 프롬프트로 AI에 물어볼 수 있습니다.</p>
        ) : null}
        {prompt ? (
          <pre
            data-testid="error-prompt"
            className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-elevated p-3 font-sans text-xs leading-5 text-body"
          >
            {prompt}
          </pre>
        ) : null}
        <div className="mt-4">
          <CopyButton text={prompt} label="디버깅 프롬프트 복사" primary disabled={!prompt} />
        </div>
      </section>

      <section className="mt-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="text-lg font-semibold">자주 보는 오류</h2>
          <label className="block sm:w-72" htmlFor="error-pattern-search">
            <span className="sr-only">오류 패턴 검색</span>
            <input
              id="error-pattern-search"
              className="min-h-11 w-full rounded-lg border border-line bg-elevated px-3 text-base text-ink outline-none focus:border-line-strong"
              value={query}
              placeholder="패턴 검색"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="오류 종류">
          {[{ id: "all" as const, label: "전체" }, ...ERROR_CATEGORIES].map((item) => {
            const selected = family === item.id;
            const count =
              item.id === "all"
                ? allPatterns.length
                : allPatterns.filter((pattern) => pattern.category === item.id).length;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`error-family-${item.id}`}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm ${choiceClass(selected)}`}
                aria-pressed={selected}
                onClick={() => setFamily(item.id)}
              >
                <ChipCheck selected={selected} />
                {item.label}
                <span className={`tabular-nums text-xs font-normal ${selected ? "text-body" : "text-ash"}`}>{count}</span>
              </button>
            );
          })}
        </div>
        {patterns.length === 0 ? (
          <p className="mt-4 text-sm text-muted">맞는 패턴이 없어요. 로그를 위에 붙여 넣어 보세요.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {patterns.map((pattern, index) => {
              const open = openId === pattern.id;
              return (
                <li
                  key={pattern.id}
                  className={`rounded-[10px] border bg-card ${open ? "border-line-strong" : "border-line"}`}
                >
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : pattern.id)}
                  >
                    <span className="text-sm font-medium">
                      <span className="tabular-nums text-muted">{index + 1}.</span> {pattern.titleKo}
                    </span>
                    <span className="text-xs text-muted">{open ? "접기" : "보기"}</span>
                  </button>
                  {open ? (
                    <div className="border-t border-line px-4 py-4">
                      <p className="text-sm leading-6 text-body">{pattern.plainCauseKo}</p>
                      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-body">
                        {pattern.quickFixStepsKo.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
