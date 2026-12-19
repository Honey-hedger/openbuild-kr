"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { copyText } from "@/lib/clipboard";
import { ERROR_PATTERNS, matchErrorPattern } from "@/lib/error-patterns";
import { buildErrorPrompt } from "@/lib/guide";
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

export function ErrorLab({ context }: { context: GuideContext }) {
  const tool = useSyncExternalStore(subscribeAiTool, getAiToolSnapshot, getAiToolServerSnapshot);
  const [errorText, setErrorText] = useState("");
  const [copied, setCopied] = useState(false);
  const match = matchErrorPattern(errorText);
  const prompt =
    errorText.trim().length >= 8 || match
      ? buildErrorPrompt({ tool, project: FALLBACK_PROJECT, context, error: errorText.trim() })
      : "";

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <section
      id="error-119"
      aria-labelledby="error-119-title"
      className="scroll-mt-20 rounded-xl border border-line bg-card p-5 sm:p-6"
    >
      <h2 id="error-119-title" className="text-2xl leading-[1.35] font-semibold tracking-tight">
        에러 119
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
        초보자가 자주 보는 오류 <span className="tabular-nums">{ERROR_PATTERNS.length}</span>가지를 먼저 맞춰 보고, 선택한 AI 도구용 디버깅 프롬프트를
        만듭니다. 로그는 서버로 보내지 않습니다.
      </p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="AI 도구">
        {AI_TOOLS.map((id) => (
          <button
            key={id}
            type="button"
            className={`min-h-11 rounded-full border px-4 text-sm whitespace-nowrap transition-colors ${
              tool === id ? "border-ink bg-ink text-white" : "border-line hover:border-ink/30 active:bg-paper"
            }`}
            aria-pressed={tool === id}
            onClick={() => writeAiTool(id)}
          >
            {AI_TOOL_LABEL[id]}
          </button>
        ))}
      </div>
      <label className="mt-4 block text-sm font-medium" htmlFor="error-lab-log">
        오류 로그
        <textarea
          id="error-lab-log"
          className="mt-2 min-h-32 w-full rounded-lg border border-line bg-paper px-4 py-3 font-mono text-base leading-6 font-normal outline-none focus:border-accent focus:bg-card focus:ring-3 focus:ring-accent/15"
          value={errorText}
          maxLength={8000}
          placeholder="예: python: command not found"
          onChange={(event) => setErrorText(event.target.value)}
        />
      </label>
      {match ? (
        <div className="mt-4 rounded-lg border border-line p-4">
          <p className="text-sm font-semibold">{match.titleKo}</p>
          <p className="mt-2 text-sm leading-6">{match.plainCauseKo}</p>
        </div>
      ) : null}
      {prompt ? (
        <pre className="mt-3 max-h-56 overflow-auto overscroll-contain rounded-lg bg-paper p-3 font-sans text-xs leading-5 whitespace-pre-wrap">
          {prompt}
        </pre>
      ) : null}
      <button
        type="button"
        className="mt-4 min-h-11 w-full rounded-lg bg-ink px-4 text-sm font-medium text-white transition-colors hover:bg-ink/85 active:bg-ink/75 disabled:bg-ink/25 sm:w-auto"
        disabled={!prompt}
        onClick={() => {
          void copyText(prompt).then(setCopied);
        }}
      >
        {copied ? "복사됨" : "디버깅 프롬프트 복사"}
      </button>
    </section>
  );
}
