"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { aiToolTemplate } from "@/lib/ai-tool-templates";
import { matchErrorPattern } from "@/lib/error-patterns";
import { buildErrorPrompt, buildGuide, type GuideStepId } from "@/lib/guide";
import {
  getAiToolServerSnapshot,
  getAiToolSnapshot,
  getChecksServerSnapshot,
  getChecksSnapshot,
  subscribeAiTool,
  subscribeChecks,
  writeAiTool,
  writeChecks,
} from "@/lib/storage";
import { AI_TOOLS, AI_TOOL_LABEL, type GuideContext, type ProjectCard } from "@/lib/types";

function osLabel(): string {
  if (typeof navigator === "undefined") return "내 컴퓨터";
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return "Windows";
  if (/Mac OS X|Macintosh/i.test(ua)) return "macOS";
  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPad/i.test(ua)) return "iOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "내 컴퓨터";
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

export function GuideStep({
  project,
  context,
  onBack,
}: {
  project: ProjectCard;
  context: GuideContext;
  onBack: () => void;
}) {
  const tool = useSyncExternalStore(subscribeAiTool, getAiToolSnapshot, getAiToolServerSnapshot);
  const readChecksSnapshot = useCallback(
    () => getChecksSnapshot(project.id, context.query),
    [project.id, context.query],
  );
  const checks = useSyncExternalStore(subscribeChecks, readChecksSnapshot, getChecksServerSnapshot);
  const [errorText, setErrorText] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const steps = buildGuide(project, context, tool);
  const template = aiToolTemplate(tool);
  const trimmedError = errorText.trim();
  const errorMatch = matchErrorPattern(errorText);
  const errorPrompt =
    trimmedError.length >= 8 || errorMatch
      ? buildErrorPrompt({ tool, project, context, error: trimmedError, osLabel: osLabel() })
      : "";

  async function copy(id: string, text: string) {
    const ok = await copyText(text);
    setCopied(ok ? id : null);
  }

  function toggle(id: GuideStepId) {
    writeChecks(project.id, context.query, { ...checks, [id]: !checks[id] });
  }

  const doneCount = Number(checks.prep) + Number(checks.run) + Number(checks.tune);

  return (
    <div className="space-y-8" data-testid="guide">
      <div>
        <p className="text-sm text-muted">{project.kind === "scratch" ? "새로 만들기" : project.title}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">세 단계로 진행합니다</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
          쓸 도구를 고르면 그 도구에 붙여 넣을 프롬프트가 바뀝니다. 단계와 체크는 그대로입니다.
        </p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="AI 도구">
        {AI_TOOLS.map((id) => {
          const selected = tool === id;
          return (
            <button
              key={id}
              type="button"
              className={`min-h-11 rounded-full border px-4 text-sm ${
                selected ? "border-ink bg-ink text-paper" : "border-line bg-card"
              }`}
              aria-pressed={selected}
              onClick={() => writeAiTool(id)}
            >
              {AI_TOOL_LABEL[id]}
            </button>
          );
        })}
      </div>
      <p className="text-sm text-muted" data-testid="ai-tool-tagline">
        {template.taglineKo}
      </p>
      <p className="text-xs text-muted">{template.bestForKo}</p>
      <ol className="space-y-4">
        {steps.map((step, index) => {
          const checked = checks[step.id];
          return (
            <li key={step.id} className="rounded-3xl border border-line bg-card p-5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 text-sm font-semibold text-accent">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold">{step.title}</h2>
                  <pre className="mt-3 overflow-x-auto whitespace-pre-wrap font-sans text-sm leading-6 text-ink">
                    {step.body}
                  </pre>
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm text-muted">프롬프트 미리보기</summary>
                    <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-2xl bg-paper p-3 font-sans text-xs leading-5">
                      {step.prompt}
                    </pre>
                  </details>
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      className="h-11 rounded-full bg-ink px-4 text-sm text-paper"
                      onClick={() => copy(step.id, step.prompt)}
                    >
                      {copied === step.id ? "복사됨" : "프롬프트 복사"}
                    </button>
                    <button
                      type="button"
                      className="h-11 rounded-full border border-line px-4 text-sm"
                      aria-pressed={checked}
                      onClick={() => toggle(step.id)}
                    >
                      {checked ? "완료됨" : "완료 체크"}
                    </button>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {doneCount === 3 ? (
        <p className="text-sm text-good" role="status">
          세 단계를 모두 체크했습니다. 막히면 아래 에러 119에 로그를 붙이세요.
        </p>
      ) : null}
      <section className="rounded-3xl border border-line bg-card p-5" aria-labelledby="error-119">
        <h2 id="error-119" className="text-lg font-semibold">
          에러 119
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          터미널이나 빌드 로그를 붙이면, 선택한 도구와 이 프로젝트에 맞춘 디버깅 프롬프트가 만들어집니다. 로그는
          서버로 보내지 않습니다.
        </p>
        <label className="mt-4 block text-sm font-medium" htmlFor="error-log">
          오류 로그
          <textarea
            id="error-log"
            data-testid="error-input"
            className="mt-2 min-h-36 w-full rounded-2xl border border-line bg-paper px-4 py-3 text-base outline-none focus:border-ink"
            value={errorText}
            maxLength={8000}
            placeholder="에러 메시지를 그대로 붙여 넣으세요"
            onChange={(event) => setErrorText(event.target.value)}
          />
        </label>
        {errorMatch ? (
          <div className="mt-4 rounded-2xl bg-paper p-4" data-testid="error-match">
            <p className="text-sm font-medium">{errorMatch.titleKo}</p>
            <p className="mt-2 text-sm leading-6">{errorMatch.plainCauseKo}</p>
            {errorMatch.os !== "all" ? (
              <p className="mt-2 text-xs text-muted">
                이 사례는 {errorMatch.os === "windows" ? "Windows" : "macOS"}에서 자주 보여요.
              </p>
            ) : null}
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6">
              {errorMatch.quickFixStepsKo.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        ) : null}
        {errorPrompt ? (
          <pre
            data-testid="error-prompt"
            className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-2xl bg-paper p-3 font-sans text-xs leading-5"
          >
            {errorPrompt}
          </pre>
        ) : (
          <p className="mt-3 text-sm text-muted">8자 이상 붙여 넣으면 프롬프트가 나타납니다.</p>
        )}
        <button
          type="button"
          className="mt-4 h-11 rounded-full bg-ink px-4 text-sm text-paper disabled:opacity-40"
          disabled={!errorPrompt}
          onClick={() => copy("error", errorPrompt)}
        >
          {copied === "error" ? "복사됨" : "디버깅 프롬프트 복사"}
        </button>
      </section>
      <button type="button" className="h-12 rounded-full border border-line px-5 text-sm" onClick={onBack}>
        다른 저장소 보기
      </button>
    </div>
  );
}
