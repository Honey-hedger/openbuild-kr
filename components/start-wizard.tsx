"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CopyButton } from "@/components/copy-button";
import { downloadText } from "@/lib/clipboard";
import { buildGuide } from "@/lib/guide";
import { llmRequestHeaders } from "@/lib/llm-headers";
import { cardFromDetail, repoHref } from "@/lib/repo-route";
import { buildStarterKit, STARTER_KINDS, type StarterKind } from "@/lib/starter-kit";
import { readAiTool, subscribeAiTool, writeAiTool } from "@/lib/storage";
import { AI_TOOLS, AI_TOOL_LABEL, type AiTool, type GuideContext, type ProjectCard, type RepoDetailResponse, type Where } from "@/lib/types";

const STEPS = [
  { id: 1, label: "AI 도구 선택" },
  { id: 2, label: "설치 · 환경 준비" },
  { id: 3, label: "스타터 규칙" },
  { id: 4, label: "첫 프롬프트" },
] as const;

const ENVIRONMENTS: Array<{ id: "pc" | "web" | "mobile"; label: string; where: Where }> = [
  { id: "pc", label: "PC", where: "pc" },
  { id: "web", label: "웹", where: "web" },
  { id: "mobile", label: "모바일", where: "web" },
];

function starterForTool(tool: AiTool): StarterKind {
  if (tool === "cursor") return "cursor";
  if (tool === "claude-code") return "claude";
  return "generic";
}

function getSavedAiToolSnapshot(): AiTool | null {
  return readAiTool();
}

function getSavedAiToolServerSnapshot(): AiTool | null {
  return null;
}

export function StartWizard({
  fullName,
  catalog,
}: {
  fullName: string;
  catalog: ProjectCard | null;
}) {
  const savedTool = useSyncExternalStore(subscribeAiTool, getSavedAiToolSnapshot, getSavedAiToolServerSnapshot);
  const [step, setStep] = useState(1);
  const [pickedTool, setPickedTool] = useState<AiTool | null>(null);
  const [environment, setEnvironment] = useState<"pc" | "web" | "mobile" | null>(null);
  const [starterOverride, setStarterOverride] = useState<StarterKind | null>(null);
  const [detail, setDetail] = useState<RepoDetailResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const detailHref = repoHref(fullName);
  const tool = pickedTool ?? savedTool;
  const starter = starterOverride ?? (tool ? starterForTool(tool) : "generic");

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const response = await fetch("/api/repo-detail", {
          method: "POST",
          headers: llmRequestHeaders(),
          body: JSON.stringify({ fullName }),
        });
        const payload = (await response.json()) as RepoDetailResponse & { error?: string };
        if (cancelled) return;
        if (!response.ok) {
          setLoadError(payload.error || "설치 정보를 가져오지 못했습니다.");
          return;
        }
        setDetail(payload);
        setLoadError(null);
      } catch {
        if (!cancelled) setLoadError("네트워크 오류로 설치 정보를 가져오지 못했습니다.");
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [fullName, reloadKey]);

  const project = useMemo(() => {
    if (detail) return cardFromDetail(detail, catalog);
    return catalog;
  }, [catalog, detail]);

  const context: GuideContext = {
    query: project?.headlineKo ?? fullName,
    where: ENVIRONMENTS.find((item) => item.id === environment)?.where ?? "pc",
    experience: "none",
    ops: "free-local",
  };

  const installLines = project?.install ?? [];
  const starterText = project ? buildStarterKit(project, starter) : "";
  const starterMeta = STARTER_KINDS.find((item) => item.id === starter) ?? STARTER_KINDS[0];
  const firstPrompt = project && tool ? (buildGuide(project, context, tool)[0]?.prompt ?? "") : "";

  function chooseTool(next: AiTool) {
    setPickedTool(next);
    writeAiTool(next);
    setStarterOverride(null);
  }

  const canNext =
    step === 1 ? Boolean(tool && environment) : step === 2 ? Boolean(project) : step === 3 ? Boolean(project) : false;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <p className="text-sm text-muted">
        {detailHref ? (
          <Link href={detailHref} className="inline-flex min-h-11 items-center hover:text-ink">
            {fullName}
          </Link>
        ) : (
          fullName
        )}
      </p>
      <h1 className="mt-2 text-[28px] font-semibold tracking-tight">단계별 시작 가이드</h1>
      <p className="mt-2 text-sm leading-7 text-body">한 번에 한 단계만 진행합니다. 다섯 AI 도구는 같은 역할입니다.</p>

      <ol className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEPS.map((item) => {
          const active = step === item.id;
          const done = step > item.id;
          return (
            <li
              key={item.id}
              className={`rounded-lg border px-3 py-3 text-sm ${
                active ? "border-line-strong bg-elevated text-ink" : "border-line text-muted"
              }`}
            >
              <span className="tabular-nums text-xs">{item.id}</span>
              <span className="mt-1 block">{item.label}</span>
              {done ? <span className="sr-only">완료</span> : null}
            </li>
          );
        })}
      </ol>

      <section className="mt-6 rounded-[10px] border border-line bg-card p-5">
        {step === 1 ? (
          <div>
            <h2 className="text-lg font-semibold">1. AI 도구 선택</h2>
            <p className="mt-2 text-sm leading-6 text-muted">이미 쓰는 도구를 고르세요. 추천 표시는 없습니다.</p>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {AI_TOOLS.map((id) => {
                const selected = tool === id;
                return (
                  <button
                    key={id}
                    type="button"
                    className={`min-h-11 rounded-lg border px-4 py-3 text-left text-sm ${
                      selected ? "border-ink bg-elevated text-ink" : "border-line text-body"
                    }`}
                    aria-pressed={selected}
                    onClick={() => chooseTool(id)}
                  >
                    {AI_TOOL_LABEL[id]}
                  </button>
                );
              })}
            </div>
            <h3 className="mt-6 text-sm font-medium">실행 환경</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {ENVIRONMENTS.map((item) => {
                const selected = environment === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm ${
                      selected ? "border border-line-strong bg-elevated text-ink" : "border border-line text-muted"
                    }`}
                    aria-pressed={selected}
                    onClick={() => setEnvironment(item.id)}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div>
            <h2 className="text-lg font-semibold">2. 설치 · 환경 준비</h2>
            {loadError && !catalog ? (
              <div className="mt-4">
                <p className="text-sm text-[#ff6161]" role="alert">
                  {loadError}
                </p>
                <button
                  type="button"
                  className="ghost-btn mt-3 inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm"
                  onClick={() => setReloadKey((value) => value + 1)}
                >
                  다시 시도
                </button>
              </div>
            ) : null}
            {project ? (
              <>
                <h3 className="mt-4 text-sm font-medium">준비물</h3>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {(project.prerequisites.length > 0 ? project.prerequisites : ["README 확인"]).map((item) => (
                    <li key={item} className="rounded-full border border-line px-3 py-1 text-xs">
                      {item}
                    </li>
                  ))}
                </ul>
                <h3 className="mt-5 text-sm font-medium">설치 명령</h3>
                <ul className="mt-2 space-y-2">
                  {installLines.map((command) => (
                    <li
                      key={command}
                      className="flex flex-col gap-2 rounded-lg border border-line bg-elevated p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <code className="min-w-0 overflow-x-auto text-xs leading-5 text-body">{command}</code>
                      <CopyButton text={command} />
                    </li>
                  ))}
                </ul>
                {project.note ? <p className="mt-4 text-sm leading-6 text-muted">{project.note}</p> : null}
              </>
            ) : (
              <p className="mt-4 text-sm text-muted">설치 정보를 읽는 중입니다.</p>
            )}
          </div>
        ) : null}

        {step === 3 ? (
          <div>
            <h2 className="text-lg font-semibold">3. 스타터 규칙</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              고른 도구에 맞는 규칙 파일을 기본으로 보여 줍니다. 다른 형식으로 바꿀 수 있습니다.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {STARTER_KINDS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm ${
                    starter === item.id ? "border border-ink bg-elevated text-ink" : "border border-line text-muted"
                  }`}
                  aria-pressed={starter === item.id}
                  onClick={() => setStarterOverride(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <pre
              data-testid="starter-kit"
              className="mt-4 max-h-[28rem] overflow-auto whitespace-pre-wrap rounded-lg bg-elevated p-4 font-sans text-xs leading-5 text-body"
            >
              {starterText}
            </pre>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <CopyButton text={starterText} label="스타터 규칙 복사" />
              <button
                type="button"
                className="ghost-btn inline-flex min-h-11 items-center justify-center rounded-lg border border-line px-4 text-sm"
                onClick={() => downloadText(starterMeta.filename, starterText)}
              >
                {starterMeta.filename} 다운로드
              </button>
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div>
            <h2 className="text-lg font-semibold">4. 첫 프롬프트</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              {tool ? `${AI_TOOL_LABEL[tool]}에 붙여 넣을 첫 요청입니다.` : "도구를 먼저 고르세요."}
            </p>
            <pre className="mt-4 max-h-[28rem] overflow-auto whitespace-pre-wrap rounded-lg bg-elevated p-4 font-sans text-xs leading-5 text-body">
              {firstPrompt}
            </pre>
            <div className="mt-4">
              <CopyButton text={firstPrompt} label="첫 프롬프트 복사" primary />
            </div>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row">
              <Link
                href="/error-119"
                className="ghost-btn inline-flex min-h-11 items-center justify-center rounded-lg border border-line px-4 text-sm"
              >
                에러가 나면 에러 119로 →
              </Link>
              <Link
                href="/"
                className="ghost-btn inline-flex min-h-11 items-center justify-center rounded-lg border border-line px-4 text-sm"
              >
                스토어로 돌아가기
              </Link>
            </div>
          </div>
        ) : null}
      </section>

      <div className="mt-5 flex items-center justify-between gap-3">
        <button
          type="button"
          className="ghost-btn inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm disabled:opacity-40"
          disabled={step === 1}
          onClick={() => setStep((value) => Math.max(1, value - 1))}
        >
          이전
        </button>
        {step < 4 ? (
          <button
            type="button"
            className="cta-btn inline-flex min-h-11 items-center rounded-lg bg-cta px-4 text-sm font-medium text-cta-ink disabled:opacity-40"
            disabled={!canNext}
            onClick={() => setStep((value) => Math.min(4, value + 1))}
          >
            다음
          </button>
        ) : (
          <span className="text-sm text-muted">마지막 단계입니다.</span>
        )}
      </div>
    </main>
  );
}
