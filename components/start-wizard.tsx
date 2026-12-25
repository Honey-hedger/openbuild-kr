"use client";

import { ChipCheck, choiceClass } from "./choice";
import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CopyButton } from "@/components/copy-button";
import { useGoal } from "@/components/goal-links";
import { useWizardSteps } from "@/components/use-wizard-steps";
import { ChoiceButton, CopiedHint, Error119Cta, ExperiencePicker, ResumeNotice, WizardNav, WizardProgress } from "@/components/wizard";
import { TermNotes } from "@/components/term-notes";
import { StepList } from "@/components/step-list";
import { downloadText } from "@/lib/clipboard";
import { repoGoalHref } from "@/lib/flow";
import { buildGuide, envNoteKo, filesToCreate, type GuideStepId } from "@/lib/guide";
import { installSteps } from "@/lib/install-steps";
import { llmRequestHeaders } from "@/lib/llm-headers";
import { cardFromDetail } from "@/lib/repo-route";
import { SCRATCH_ENV_OPTIONS, starterKindForTool, type ScratchEnv } from "@/lib/scratch-plan";
import { buildStarterKit, isChatTool, starterHint, STARTER_KINDS, type StarterKind } from "@/lib/starter-kit";
import { clearWizard, readAiTool, readWizard, subscribeAiTool, writeAiTool, writeWizard, wizardStorageKey } from "@/lib/storage";
import { parseStartProgress } from "@/lib/wizard-progress";
import { AI_TOOLS, AI_TOOL_LABEL, type AiTool, type ExperienceChoice, type GuideContext, type ProjectCard, type RepoDetailResponse } from "@/lib/types";

const STEPS = [
  { id: 1, label: "AI 도구 선택" },
  { id: 2, label: "설치 · 환경 준비" },
  { id: 3, label: "스타터 규칙 복사" },
  { id: 4, label: "프롬프트 복사" },
] as const;

/** Step 4 hands out one prompt at a time, in the order a first-time user needs them. */
const STAGES: Array<{ id: GuideStepId; label: string; descriptionKo: string; copyLabel: string; nextKo: string }> = [
  {
    id: "prep",
    label: "1. 설치",
    descriptionKo: "아직 설치 전이라면 여기서 시작하세요. 준비물 확인과 설치를 도와줍니다.",
    copyLabel: "설치 프롬프트 복사",
    nextKo: "설치가 끝나면 ‘2. 첫 실행’을 누르세요.",
  },
  {
    id: "run",
    label: "2. 첫 실행",
    descriptionKo: "설치가 끝났다면, 처음 한 번 실행하는 것까지 안내합니다.",
    copyLabel: "첫 실행 프롬프트 복사",
    nextKo: "실행에 성공하면 ‘3. 내 목적에 맞게’를 누르세요.",
  },
  {
    id: "tune",
    label: "3. 내 목적에 맞게",
    descriptionKo: "한 번 실행에 성공했다면, 위 목적에 맞게 최소 변경으로 고칩니다.",
    copyLabel: "내 목적 프롬프트 복사",
    nextKo: "고친 뒤 한 번 더 실행해 보세요.",
  },
];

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
  const [experience, setExperience] = useState<ExperienceChoice>(() => restored?.experience ?? "none");
  const [hint, setHint] = useState<string | null>(null);
  const [goalDraft, setGoalDraft] = useState(() => restored?.goal || goalFromUrl);
  const [stage, setStage] = useState<GuideStepId>(() => restored?.stage ?? "prep");
  const [detail, setDetail] = useState<RepoDetailResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const detailHref = repoGoalHref(fullName, goalFromUrl);
  const tool = pickedTool ?? savedTool;
  const starter = starterOverride ?? (tool ? starterKindForTool(tool) : "generic");

  useEffect(() => {
    writeWizard("start", scope, { step, tool: pickedTool, env, starter: starterOverride, experience, goal: goalDraft, stage });
  }, [scope, step, pickedTool, env, starterOverride, experience, goalDraft, stage]);

  const steps = useWizardSteps({
    id: wizardStorageKey("start", scope),
    step,
    reachable: tool ? STEPS.length : 1,
    onStep(next) {
      setHint(null);
      setStep(next);
    },
  });

  function restart() {
    clearWizard("start", scope);
    setResumed(false);
    setHint(null);
    steps.restart();
    setExperience("none");
    setPickedTool(null);
    setEnv("pc");
    setStarterOverride(null);
    setGoalDraft(goalFromUrl);
    setStage("prep");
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

  const context: GuideContext = { query: goal, where: env, experience, ops: "free-local" };
  const guide = project && tool ? buildGuide(project, context, tool, { ownGoal: goalDraft.trim().length > 0 }) : [];
  const stageMeta = STAGES.find((item) => item.id === stage) ?? STAGES[0];
  const stagePrompt = guide.find((item) => item.id === stage)?.prompt ?? "";
  const newFiles = project ? filesToCreate(project) : [];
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
            <ExperiencePicker value={experience} onChange={setExperience} />
          </div>
        ) : null}

        {step === 2 ? (
          <div>
            <h2 className="text-lg font-semibold">설치 · 환경 준비</h2>
            <h3 className="mt-4 text-sm font-medium">어디서 쓰고 싶나요?</h3>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="실행 환경">
              {SCRATCH_ENV_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm ${choiceClass(env === item.id)}`}
                  aria-pressed={env === item.id}
                  onClick={() => setEnv(item.id)}
                >
                  <ChipCheck selected={env === item.id} />
                  {item.label}
                </button>
              ))}
            </div>
            {project && env !== "pc" ? (
              <p data-testid="env-note" className="mt-3 text-sm leading-6 text-muted">
                {envNoteKo(project, env)}
              </p>
            ) : null}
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
                <TermNotes texts={project.prerequisites} />
                <h3 className="mt-5 text-sm font-medium">설치 명령</h3>
                <StepList steps={installSteps(project.install, project)} />
                <h3 className="mt-5 text-sm font-medium">처음 실행</h3>
                <StepList steps={installSteps(project.run, project)} />
                {newFiles.length > 0 ? (
                  <p data-testid="new-file-note" className="mt-4 text-sm leading-6 text-body">
                    실행할 <code>{newFiles.join(", ")}</code> 파일은 아직 없는 게 정상이에요. 마지막 단계의 ‘2. 첫 실행’
                    프롬프트로 AI가 만들어 줍니다.
                  </p>
                ) : null}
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
              {isChatTool(tool) ? " 이 도구는 채팅에 먼저 붙여 넣으면 됩니다." : ""}
            </p>
            <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="규칙 파일 형식">
              {STARTER_KINDS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm ${choiceClass(starter === item.id)}`}
                  aria-pressed={starter === item.id}
                  onClick={() => setStarterOverride(item.id)}
                >
                  <ChipCheck selected={starter === item.id} />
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
                  setHint(starterHint(tool, starterMeta.filename, "copy"))
                }
              />
              <button
                type="button"
                className="ghost-btn inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line px-4 text-sm"
                onClick={() => {
                  downloadText(starterMeta.filename, starterText);
                  setHint(starterHint(tool, starterMeta.filename, "download"));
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
            <h2 className="text-lg font-semibold">AI에 붙여 넣을 프롬프트</h2>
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
            <h3 className="mt-5 text-sm font-medium">지금 할 일</h3>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="지금 할 일">
              {STAGES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`stage-${item.id}`}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm ${choiceClass(stage === item.id)}`}
                  aria-pressed={stage === item.id}
                  onClick={() => {
                    setStage(item.id);
                    setHint(null);
                  }}
                >
                  <ChipCheck selected={stage === item.id} />
                  {item.label}
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm leading-6 text-muted">
              {stage === "run" && newFiles.length > 0
                ? `실행할 ${newFiles.join(", ")} 파일을 AI가 만들어 주고, 처음 실행하는 것까지 안내합니다.`
                : stageMeta.descriptionKo}
            </p>
            <pre
              data-testid="first-prompt"
              className="mt-4 max-h-[26rem] overflow-auto whitespace-pre-wrap rounded-lg bg-elevated p-4 font-mono text-xs leading-5 text-body"
            >
              {stagePrompt}
            </pre>
            <div className="mt-4">
              <CopyButton
                key={stage}
                text={stagePrompt}
                label={stageMeta.copyLabel}
                primary
                onCopied={() =>
                  setHint(`복사했어요. 이제 ${tool ? AI_TOOL_LABEL[tool] : "고른 AI 도구"}에 붙여넣으세요. ${stageMeta.nextKo}`)
                }
              />
            </div>
            <CopiedHint text={hint} />
            <Error119Cta repo={fullName} goal={goalDraft} />
          </div>
        ) : null}
      </section>

      <WizardNav
        step={step}
        last={STEPS.length}
        canNext={canNext}
        nextHint={step === 1 ? "AI 도구를 골라 주세요" : "설치 정보를 읽는 중입니다"}
        onPrev={steps.prev}
        onNext={() => steps.next(STEPS.length)}
      />
    </main>
  );
}
