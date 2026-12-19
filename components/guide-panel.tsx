"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useModal } from "@/components/use-modal";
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
import { AI_TOOLS, AI_TOOL_LABEL, type AiTool, type GuideContext, type ProjectCard } from "@/lib/types";

/** 스타터 규칙 기본값은 고른 도구를 따릅니다. 특정 도구를 먼저 밀지 않습니다. */
function starterFor(tool: AiTool): StarterKind {
  if (tool === "cursor") return "cursor";
  if (tool === "claude-code") return "claude";
  return "generic";
}

const TABS = [
  ["guide", "3단계 프롬프트"],
  ["starter", "스타터 규칙"],
  ["error", "에러 119"],
] as const;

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
  const [starter, setStarter] = useState<StarterKind>(() => starterFor(tool));
  const [tab, setTab] = useState<"guide" | "starter" | "error">("guide");
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const titleId = useId();
  const tabsId = useId();
  useModal(panelRef, closeRef, onClose);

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
      <button
        className="anim-backdrop absolute inset-0 cursor-default bg-ink/30"
        type="button"
        aria-label="닫기"
        tabIndex={-1}
        onClick={onClose}
      />
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="guide"
        className="anim-drawer relative z-10 flex h-full w-full max-w-2xl flex-col bg-card sm:border-l sm:border-line"
      >
        <div className="flex items-start justify-between gap-3 py-3 pr-3 pl-5 pt-[max(0.75rem,env(safe-area-inset-top,0px))]">
          <div className="min-w-0 pt-2">
            <h2 id={titleId} className="text-lg leading-7 font-semibold tracking-tight">
              시작 가이드
            </h2>
            <p className="mt-0.5 truncate text-sm text-muted" title={project.title}>
              {project.kind === "scratch" ? `새로 만들기: ${project.title}` : project.title}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="min-h-11 shrink-0 rounded-lg px-3 text-sm text-muted transition-colors hover:bg-paper hover:text-ink active:bg-paper"
            onClick={onClose}
          >
            닫기
          </button>
        </div>
        <div className="tab-scroll flex gap-1 overflow-x-auto border-b border-line px-3" role="tablist" aria-label="가이드 구역">
          {TABS.map(([id, label]) => {
            const selected = tab === id;
            return (
              <button
                key={id}
                id={`${tabsId}-${id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${tabsId}-panel`}
                className={`-mb-px min-h-11 shrink-0 border-b-2 px-3 text-sm whitespace-nowrap transition-colors ${
                  selected ? "border-ink font-medium text-ink" : "border-transparent text-muted hover:text-ink"
                }`}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div
          id={`${tabsId}-panel`}
          role="tabpanel"
          aria-labelledby={`${tabsId}-${tab}`}
          className="safe-bottom min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-5"
        >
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
                      className={`min-h-11 rounded-full border px-4 text-sm whitespace-nowrap transition-colors ${
                        selected ? "border-ink bg-ink text-white" : "border-line bg-card hover:border-ink/30 active:bg-paper"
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
                {steps.map((step) => {
                  const checked = checks[step.id];
                  return (
                    <li key={step.id} className="rounded-xl border border-line p-4">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="text-base leading-6 font-semibold tabular-nums">{step.title}</h3>
                        {checked ? <span className="shrink-0 text-xs font-medium text-good">완료</span> : null}
                      </div>
                      <pre className="mt-2 overflow-x-auto font-sans text-sm leading-6 whitespace-pre-wrap text-ink/80">{step.body}</pre>
                      <details className="mt-3">
                        <summary className="inline-flex min-h-11 items-center text-sm text-muted hover:text-ink">프롬프트 미리보기</summary>
                        <pre className="mt-1 max-h-64 overflow-auto overscroll-contain rounded-lg bg-paper p-3 font-sans text-xs leading-5 whitespace-pre-wrap">
                          {step.prompt}
                        </pre>
                      </details>
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:flex">
                        <button
                          type="button"
                          className="min-h-11 rounded-lg bg-ink px-4 text-sm font-medium text-white transition-colors hover:bg-ink/85 active:bg-ink/75"
                          onClick={() => void copy(step.id, step.prompt)}
                        >
                          {copied === step.id ? "복사됨" : "프롬프트 복사"}
                        </button>
                        <button
                          type="button"
                          className={`min-h-11 rounded-lg border px-4 text-sm transition-colors active:bg-paper ${
                            checked ? "border-good/40 text-good" : "border-line hover:border-ink/30"
                          }`}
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
              <div className="flex flex-wrap gap-2" role="group" aria-label="스타터 규칙 형식">
                {STARTER_KINDS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={starter === item.id}
                    className={`min-h-11 rounded-full border px-4 text-sm whitespace-nowrap transition-colors ${
                      starter === item.id ? "border-ink bg-ink text-white" : "border-line hover:border-ink/30 active:bg-paper"
                    }`}
                    onClick={() => setStarter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <pre
                data-testid="starter-kit"
                className="max-h-[28rem] overflow-auto overscroll-contain rounded-lg bg-paper p-4 font-sans text-xs leading-5 whitespace-pre-wrap"
              >
                {starterText}
              </pre>
              <div className="grid grid-cols-1 gap-2 sm:flex">
                <button
                  type="button"
                  className="min-h-11 rounded-lg bg-ink px-4 text-sm font-medium text-white transition-colors hover:bg-ink/85 active:bg-ink/75"
                  onClick={() => void copy("starter", starterText)}
                >
                  {copied === "starter" ? "복사됨" : "스타터 규칙 복사"}
                </button>
                <button
                  type="button"
                  className="min-h-11 rounded-lg border border-line px-4 text-sm transition-colors hover:border-ink/30 active:bg-paper"
                  onClick={() => downloadText(starterMeta.filename, starterText)}
                >
                  다운로드
                </button>
              </div>
            </div>
          ) : null}

          {tab === "error" ? (
            <div>
              <p className="text-sm leading-6 text-muted">
                터미널이나 빌드 로그를 붙이면, 선택한 도구와 이 프로젝트에 맞춘 디버깅 프롬프트가 만들어집니다. 로그는
                서버로 보내지 않습니다.
              </p>
              <label className="mt-4 block text-sm font-medium" htmlFor="error-log">
                오류 로그
                <textarea
                  id="error-log"
                  data-testid="error-input"
                  className="mt-2 min-h-36 w-full rounded-lg border border-line bg-paper px-4 py-3 font-mono text-base leading-6 font-normal outline-none focus:border-accent focus:bg-card focus:ring-3 focus:ring-accent/15"
                  value={errorText}
                  maxLength={8000}
                  placeholder="에러 메시지를 그대로 붙여 넣으세요"
                  onChange={(event) => setErrorText(event.target.value)}
                />
              </label>
              {errorMatch ? (
                <div className="mt-4 rounded-lg border border-line p-4" data-testid="error-match">
                  <p className="text-sm font-semibold">{errorMatch.titleKo}</p>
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
                  className="mt-3 max-h-64 overflow-auto overscroll-contain rounded-lg bg-paper p-3 font-sans text-xs leading-5 whitespace-pre-wrap"
                >
                  {errorPrompt}
                </pre>
              ) : (
                <p className="mt-3 text-sm text-muted">8자 이상 붙여 넣으면 프롬프트가 나타납니다.</p>
              )}
              <button
                type="button"
                className="mt-4 min-h-11 w-full rounded-lg bg-ink px-4 text-sm font-medium text-white transition-colors hover:bg-ink/85 active:bg-ink/75 disabled:bg-ink/25 sm:w-auto"
                disabled={!errorPrompt}
                onClick={() => void copy("error", errorPrompt)}
              >
                {copied === "error" ? "복사됨" : "디버깅 프롬프트 복사"}
              </button>
            </div>
          ) : null}
          <div className="h-5" aria-hidden="true" />
        </div>
      </section>
    </div>
  );
}
