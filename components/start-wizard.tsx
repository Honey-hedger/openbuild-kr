"use client";

import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CopyButton } from "@/components/copy-button";
import { useGoal } from "@/components/goal-links";
import { ChoiceButton, CopiedHint, Error119Cta, ResumeNotice, WizardNav, WizardProgress } from "@/components/wizard";
import { downloadText } from "@/lib/clipboard";
import { repoGoalHref } from "@/lib/flow";
import { buildGuide } from "@/lib/guide";
import { llmRequestHeaders } from "@/lib/llm-headers";
import { cardFromDetail } from "@/lib/repo-route";
import { SCRATCH_ENV_OPTIONS, envToWhere, starterKindForTool, type ScratchEnv } from "@/lib/scratch-plan";
import { buildStarterKit, STARTER_KINDS, type StarterKind } from "@/lib/starter-kit";
import { clearWizard, readAiTool, readWizard, subscribeAiTool, writeAiTool, writeWizard } from "@/lib/storage";
import { parseStartProgress } from "@/lib/wizard-progress";
import { AI_TOOLS, AI_TOOL_LABEL, type AiTool, type GuideContext, type ProjectCard, type RepoDetailResponse } from "@/lib/types";

const STEPS = [
  { id: 1, label: "AI 도구 선택" },
  { id: 2, label: "설치 · 환경 준비" },
  { id: 3, label: "스타터 규칙 복사" },
  { id: 4, label: "첫 프롬프트 복사" },
] as const;

function getSavedTool(): AiTool | null {
  return readAiTool();
}

function getSavedToolServer(): AiTool | null {
  return null;
}

export function StartWizard({ fullName, catalog }: { fullName: string; catalog: ProjectCard | null }) {
  const goalFromUrl = useGoal();
  return <StartBody key={goalFromUrl} fullName={fullName} catalog={catalog} goalFromUrl={goalFromUrl} />;
}

function StartBody({
  fullName,
  catalog,
  goalFromUrl,
}: {
  fullName: string;
  catalog: ProjectCard | null;
  goalFromUrl: string;
}) {
  const savedTool = useSyncExternalStore(subscribeAiTool, getSavedTool, getSavedToolServer);
  // Progress is kept per repo and per goal. This body renders only in the browser (inside the useGoal Suspense).
  const scope = `${fullName}\n${goalFromUrl}`;
  const [restored] = useState(() => parseStartProgress(readWizard("start", scope), readAiTool()));
  const [resumed, setResumed] = useState(() => (restored?.step ?? 1) > 1);
  const [step, setStep] = useState(() => restored?.step ?? 1);
  const [pickedTool, setPickedTool] = useState<AiTool | null>(() => restored?.tool ?? null);
  const [env, setEnv] = useState<ScratchEnv>(() => restored?.env ?? "pc");
  const [starterOverride, setStarterOverride] = useState<StarterKind | null>(() => restored?.starter ?? null);
  const [hint, setHint] = useState<string | null>(null);
  const [goalDraft, setGoalDraft] = useState(() => restored?.goal || goalFromUrl);
  const [detail, setDetail] = useState<RepoDetailResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const detailHref = repoGoalHref(fullName, goalFromUrl);
  const tool = pickedTool ?? savedTool;
  const starter = starterOverride ?? (tool ? starterKindForTool(tool) : "generic");

  useEffect(() => {
    writeWizard("start", scope, { step, tool: pickedTool, env, starter: starterOverride, goal: goalDraft });
  }, [scope, step, pickedTool, env, starterOverride, goalDraft]);

  function restart() {
    clearWizard("start", scope);
    setResumed(false);
    setHint(null);
    setStep(1);
    setPickedTool(null);
    setEnv("pc");
    setStarterOverride(null);
    setGoalDraft(goalFromUrl);
  }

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

  const project = useMemo(() => (detail ? cardFromDetail(detail, catalog) : catalog), [catalog, detail]);
  const goal = goalDraft.trim() || project?.headlineKo || fullName;

  const context: GuideContext = { query: goal, where: envToWhere(env), experience: "none", ops: "free-local" };
  const guide = project && tool ? buildGuide(project, context, tool) : [];
  const tunePrompt = guide.find((item) => item.id === "tune")?.prompt ?? "";
  const prepPrompt = guide.find((item) => item.id === "prep")?.prompt ?? "";
  const starterText = project ? buildStarterKit(project, starter) : "";
  const starterMeta = STARTER_KINDS.find((item) => item.id === starter) ?? STARTER_KINDS[0];

  function chooseTool(next: AiTool) {
    setPickedTool(next);
    writeAiTool(next);
    setStarterOverride(null);
  }

  const canNext = step === 1 ? tool !== null : Boolean(project);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      {detailHref ? (
        <Link href={detailHref} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {fullName}
        </Link>
      ) : null}
      <h1 className="mt-1 text-[28px] font-semibold tracking-tight">단계별 시작 가이드</h1>
      <p className="mt-2 text-sm leading-7 text-body">한 번에 한 단계만 진행합니다.</p>

      <WizardProgress steps={STEPS} current={step} />
      {resumed ? <ResumeNotice onRestart={restart} /> : null}

      <section className="mt-5 rounded-[10px] border border-line bg-card p-5 sm:p-6">
        {step === 1 ? (
          <div>
            <h2 className="text-lg font-semibold">어떤 AI 도구를 쓰나요?</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              이미 쓰는 도구를 고르세요. 다섯 도구는 같은 역할이고, 추천 표시는 없습니다.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label="AI 도구">
              {AI_TOOLS.map((id) => (
                <ChoiceButton
                  key={id}
                  testId={`tool-${id}`}
                  selected={tool === id}
                  label={AI_TOOL_LABEL[id]}
                  onClick={() => chooseTool(id)}
                />
              ))}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div>
            <h2 className="text-lg font-semibold">설치 · 환경 준비</h2>
            <h3 className="mt-4 text-sm font-medium">어디서 실행하나요?</h3>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="실행 환경">
              {SCRATCH_ENV_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm ${
                    env === item.id ? "border border-line-strong bg-elevated text-ink" : "border border-line text-muted"
                  }`}
                  aria-pressed={env === item.id}
                  onClick={() => setEnv(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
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
                <h3 className="mt-6 text-sm font-medium">준비물</h3>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {(project.prerequisites.length > 0 ? project.prerequisites : ["README 확인"]).map((item) => (
                    <li key={item} className="rounded-full border border-line px-3 py-1 text-xs">
                      {item}
                    </li>
                  ))}
                </ul>
                <h3 className="mt-5 text-sm font-medium">설치 명령</h3>
                <ul className="mt-2 space-y-2">
                  {project.install.map((command) => (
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
            ) : loadError ? null : (
              <p className="mt-4 text-sm text-muted">설치 정보를 읽는 중입니다.</p>
            )}
          </div>
        ) : null}

        {step === 3 ? (
          <div>
            <h2 className="text-lg font-semibold">스타터 규칙 복사</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              {tool ? `${AI_TOOL_LABEL[tool]}에 맞춰 ${starterMeta.filename}을 골라 두었어요. ` : ""}다른 형식으로 바꿀 수
              있습니다.
            </p>
            <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="규칙 파일 형식">
              {STARTER_KINDS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm ${
                    starter === item.id ? "border border-line-strong bg-elevated text-ink" : "border border-line text-muted"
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
              className="mt-4 max-h-[26rem] overflow-auto whitespace-pre-wrap rounded-lg bg-elevated p-4 font-mono text-xs leading-5 text-body"
            >
              {starterText}
            </pre>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <CopyButton
                text={starterText}
                label={`${starterMeta.filename} 복사`}
                onCopied={() =>
                  setHint(
                    `복사했어요. 이제 프로젝트 폴더에 ${starterMeta.filename} 파일로 붙여넣으세요.`,
                  )
                }
              />
              <button
                type="button"
                className="ghost-btn inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line px-4 text-sm"
                onClick={() => {
                  downloadText(starterMeta.filename, starterText);
                  setHint(`내려받았어요. ${starterMeta.filename} 파일을 프로젝트 폴더 맨 위로 옮겨 두세요.`);
                }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {starterMeta.filename} 다운로드
              </button>
            </div>
            <CopiedHint text={hint} />
          </div>
        ) : null}

        {step === 4 ? (
          <div>
            <h2 className="text-lg font-semibold">내 목적에 맞게 고치는 첫 프롬프트</h2>
            <label htmlFor="start-goal" className="mt-4 block text-sm font-medium">
              내 목적
            </label>
            <input
              id="start-goal"
              data-testid="start-goal"
              className="mt-2 min-h-11 w-full rounded-lg border border-line bg-elevated px-3 text-base text-ink outline-none focus:border-line-strong"
              value={goalDraft}
              maxLength={400}
              placeholder={project?.headlineKo ?? "이 저장소로 하고 싶은 일"}
              onChange={(event) => setGoalDraft(event.target.value)}
            />
            <p className="mt-3 text-sm leading-6 text-muted">
              {tool
                ? `${AI_TOOL_LABEL[tool]}에 붙여 넣으면, 돌아가는 저장소를 위 목적에 맞게 최소 변경으로 고칩니다.`
                : "도구를 먼저 고르세요."}
            </p>
            <pre
              data-testid="first-prompt"
              className="mt-4 max-h-[26rem] overflow-auto whitespace-pre-wrap rounded-lg bg-elevated p-4 font-mono text-xs leading-5 text-body"
            >
              {tunePrompt}
            </pre>
            <div className="mt-4">
              <CopyButton
                text={tunePrompt}
                label="첫 프롬프트 복사"
                primary
                onCopied={() => setHint(`복사했어요. 이제 ${tool ? AI_TOOL_LABEL[tool] : "고른 AI 도구"}에 붙여넣으세요.`)}
              />
            </div>
            <CopiedHint text={hint} />
            {prepPrompt ? (
              <details className="mt-5 rounded-lg border border-line">
                <summary className="flex min-h-11 items-center px-4 text-sm text-body">
                  아직 설치·첫 실행 전이라면: 설치 프롬프트
                </summary>
                <div className="border-t border-line p-4">
                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-elevated p-3 font-mono text-xs leading-5 text-body">
                    {prepPrompt}
                  </pre>
                  <div className="mt-3">
                    <CopyButton text={prepPrompt} label="설치 프롬프트 복사" />
                  </div>
                </div>
              </details>
            ) : null}
            <Error119Cta />
          </div>
        ) : null}
      </section>

      <WizardNav
        step={step}
        last={STEPS.length}
        canNext={canNext}
        nextHint={step === 1 ? "AI 도구를 골라 주세요" : "설치 정보를 읽는 중입니다"}
        onPrev={() => {
          setHint(null);
          setStep((value) => Math.max(1, value - 1));
        }}
        onNext={() => {
          setHint(null);
          setStep((value) => Math.min(STEPS.length, value + 1));
        }}
      />
    </main>
  );
}
