"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { aiToolTemplate } from "@/lib/ai-tool-templates";
import { copyText, downloadText } from "@/lib/clipboard";
import { matchErrorPattern } from "@/lib/error-patterns";
import { buildErrorPrompt, buildGuide, type GuideStepId } from "@/lib/guide";
import { buildStarterKit, STARTER_KINDS, type StarterKind } from "@/lib/starter-kit";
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

export function GuidePanel({
  project,
  context,
  onClose,
}: {
  project: ProjectCard;
  context: GuideContext;
  onClose: () => void;
}) {
  const tool = useSyncExternalStore(subscribeAiTool, getAiToolSnapshot, getAiToolServerSnapshot);
  const readChecksSnapshot = useCallback(
    () => getChecksSnapshot(project.id, context.query),
    [project.id, context.query],
  );
  const checks = useSyncExternalStore(subscribeChecks, readChecksSnapshot, getChecksServerSnapshot);
  const [errorText, setErrorText] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [starter, setStarter] = useState<StarterKind>("claude");
  const [tab, setTab] = useState<"guide" | "starter" | "error">("guide");
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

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
  const starterText = buildStarterKit(project, starter);
  const starterMeta = STARTER_KINDS.find((item) => item.id === starter) ?? STARTER_KINDS[0];

  async function copy(id: string, text: string) {
    const ok = await copyText(text);
    setCopied(ok ? id : null);
  }

  function toggle(id: GuideStepId) {
    writeChecks(project.id, context.query, { ...checks, [id]: !checks[id] });
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="presentation">
      <button className="absolute inset-0 bg-ink/30" type="button" aria-label="닫기" onClick={onClose} />
      <section
        role="dialog"
        aria-modal="true"
        aria-label="시작 가이드"
        data-testid="guide"
        className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-line bg-card shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="text-xs text-muted">{project.kind === "scratch" ? "새로 만들기" : project.title}</p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight">시작 가이드</h2>
          </div>
          <button ref={closeRef} type="button" className="rounded-full border border-line px-3 py-1 text-sm" onClick={onClose}>
            닫기
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto border-b border-line px-5 py-3 tab-scroll">
          {(
            [
              ["guide", "3단계 프롬프트"],
              ["starter", "스타터 규칙"],
              ["error", "에러 119"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`h-10 shrink-0 rounded-full px-4 text-sm ${tab === id ? "bg-ink text-white" : "border border-line"}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {tab === "guide" ? (
            <div className="space-y-5">
              <p className="text-sm leading-6 text-muted">
                쓸 도구를 고르면 그 도구에 붙여 넣을 프롬프트가 바뀝니다. 다섯 도구는 같은 역할입니다.
              </p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="AI 도구">
                {AI_TOOLS.map((id) => {
                  const selected = tool === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`min-h-11 rounded-full border px-4 text-sm ${
                        selected ? "border-ink bg-ink text-white" : "border-line bg-card"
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
              <ol className="space-y-4">
                {steps.map((step, index) => {
                  const checked = checks[step.id];
                  return (
                    <li key={step.id} className="rounded-2xl border border-line p-4">
                      <p className="text-xs font-semibold text-accent">{index + 1}</p>
                      <h3 className="mt-1 text-base font-semibold">{step.title}</h3>
                      <pre className="mt-3 overflow-x-auto whitespace-pre-wrap font-sans text-sm leading-6">{step.body}</pre>
                      <details className="mt-3">
                        <summary className="cursor-pointer text-sm text-muted">프롬프트 미리보기</summary>
                        <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-paper p-3 font-sans text-xs leading-5">
                          {step.prompt}
                        </pre>
                      </details>
                      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                        <button
                          type="button"
                          className="h-11 rounded-xl bg-ink px-4 text-sm text-white"
                          onClick={() => void copy(step.id, step.prompt)}
                        >
                          {copied === step.id ? "복사됨" : "프롬프트 복사"}
                        </button>
                        <button
                          type="button"
                          className="h-11 rounded-xl border border-line px-4 text-sm"
                          aria-pressed={checked}
                          onClick={() => toggle(step.id)}
                        >
                          {checked ? "완료됨" : "완료 체크"}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}

          {tab === "starter" ? (
            <div className="space-y-4">
              <p className="text-sm leading-6 text-muted">
                선택한 저장소의 스택과 설치 힌트, 초보 안전 규칙을 담았습니다. 도구 추천 표시는 없습니다.
              </p>
              <div className="flex flex-wrap gap-2">
                {STARTER_KINDS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`h-11 rounded-full border px-4 text-sm ${
                      starter === item.id ? "border-ink bg-ink text-white" : "border-line"
                    }`}
                    onClick={() => setStarter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <pre
                data-testid="starter-kit"
                className="max-h-[28rem] overflow-auto whitespace-pre-wrap rounded-2xl bg-paper p-4 font-sans text-xs leading-5"
              >
                {starterText}
              </pre>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  className="h-11 rounded-xl bg-ink px-4 text-sm text-white"
                  onClick={() => void copy("starter", starterText)}
                >
                  {copied === "starter" ? "복사됨" : "스타터 규칙 복사"}
                </button>
                <button
                  type="button"
                  className="h-11 rounded-xl border border-line px-4 text-sm"
                  onClick={() => downloadText(starterMeta.filename, starterText)}
                >
                  다운로드
                </button>
              </div>
            </div>
          ) : null}

          {tab === "error" ? (
            <div>
              <h3 className="text-base font-semibold">에러 119</h3>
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
                className="mt-4 h-11 rounded-xl bg-ink px-4 text-sm text-white disabled:opacity-40"
                disabled={!errorPrompt}
                onClick={() => void copy("error", errorPrompt)}
              >
                {copied === "error" ? "복사됨" : "디버깅 프롬프트 복사"}
              </button>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
