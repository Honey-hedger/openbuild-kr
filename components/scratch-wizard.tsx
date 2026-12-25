"use client";

import { ChipCheck, choiceClass } from "./choice";
import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CopyButton } from "@/components/copy-button";
import { useWizardSteps } from "@/components/use-wizard-steps";
import { ChoiceButton, CopiedHint, Error119Cta, ExperiencePicker, ResumeNotice, WizardNav, WizardProgress } from "@/components/wizard";
import { downloadText } from "@/lib/clipboard";
import { exploreHref } from "@/lib/flow";
import {
  buildScratchPlan,
  buildScratchPrompt,
  buildScratchStarter,
  cleanGoal,
  inferScratchEnv,
  SCRATCH_COST_OPTIONS,
  SCRATCH_ENV_OPTIONS,
  starterKindForTool,
  type ScratchCost,
  type ScratchEnv,
} from "@/lib/scratch-plan";
import { isChatTool, starterHint, STARTER_KINDS, type StarterKind } from "@/lib/starter-kit";
import { clearWizard, readAiTool, readWizard, subscribeAiTool, writeAiTool, writeWizard, wizardStorageKey } from "@/lib/storage";
import { parseScratchProgress } from "@/lib/wizard-progress";
import { AI_TOOLS, AI_TOOL_LABEL, type AiTool, type ExperienceChoice } from "@/lib/types";

const STEPS = [
  { id: 1, label: "실행 환경" },
  { id: 2, label: "비용과 배포" },
  { id: 3, label: "AI 도구 선택" },
  { id: 4, label: "스타터 규칙" },
  { id: 5, label: "첫 설계 프롬프트" },
] as const;

function getSavedTool(): AiTool | null {
  return readAiTool();
}

function getSavedToolServer(): AiTool | null {
  return null;
}

export function ScratchWizard() {
  const params = useSearchParams();
  const goal = cleanGoal(params.get("q"));
  return <ScratchBody key={goal} goal={goal} />;
}

function ScratchBody({ goal }: { goal: string }) {
  const savedTool = useSyncExternalStore(subscribeAiTool, getSavedTool, getSavedToolServer);
  // This body renders only in the browser (useSearchParams bails out of prerendering), so reading storage here is safe.
  const [restored] = useState(() =>
    goal.length >= 2 ? parseScratchProgress(readWizard("scratch", goal), readAiTool()) : null,
  );
  const [resumed, setResumed] = useState(() => (restored?.step ?? 1) > 1);
  const [step, setStep] = useState(() => restored?.step ?? 1);
  const [env, setEnv] = useState<ScratchEnv>(() => restored?.env ?? inferScratchEnv(goal));
  const [cost, setCost] = useState<ScratchCost | null>(() => restored?.cost ?? null);
  const [pickedTool, setPickedTool] = useState<AiTool | null>(() => restored?.tool ?? null);
  const [starterOverride, setStarterOverride] = useState<StarterKind | null>(() => restored?.starter ?? null);
  const [experience, setExperience] = useState<ExperienceChoice>(() => restored?.experience ?? "none");
  const [hint, setHint] = useState<string | null>(null);
  const tool = pickedTool ?? savedTool;
  const starter = starterOverride ?? (tool ? starterKindForTool(tool) : "generic");
  const starterMeta = STARTER_KINDS.find((item) => item.id === starter) ?? STARTER_KINDS[0];

  const plan = useMemo(() => buildScratchPlan(goal, env, cost ?? "free-local"), [goal, env, cost]);
  const starterText = useMemo(() => buildScratchStarter(plan, starter), [plan, starter]);
  const prompt = useMemo(() => (tool ? buildScratchPrompt(plan, tool, experience) : ""), [plan, tool, experience]);

  useEffect(() => {
    if (goal.length < 2) return;
    writeWizard("scratch", goal, { step, env, cost, tool: pickedTool, starter: starterOverride, experience });
  }, [goal, step, env, cost, pickedTool, starterOverride, experience]);

  const steps = useWizardSteps({
    id: wizardStorageKey("scratch", goal),
    step,
    reachable: cost === null ? 2 : tool ? STEPS.length : 3,
    onStep(next) {
      setHint(null);
      setStep(next);
    },
  });

  function restart() {
    clearWizard("scratch", goal);
    setResumed(false);
    setHint(null);
    steps.restart();
    setExperience("none");
    setEnv(inferScratchEnv(goal));
    setCost(null);
    setPickedTool(null);
    setStarterOverride(null);
  }

  if (goal.length < 2) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-[28px] font-semibold tracking-tight">무엇을 만들지 먼저 알려 주세요</h1>
        <p className="mt-2 text-sm leading-7 text-body">첫 화면에서 만들고 싶은 것을 적으면 이 가이드로 이어집니다.</p>
        <Link
          href="/"
          className="cta-btn mt-6 inline-flex min-h-11 items-center rounded-lg bg-cta px-5 text-sm font-medium text-cta-ink"
        >
          처음으로
        </Link>
      </main>
    );
  }

  function chooseTool(next: AiTool) {
    setPickedTool(next);
    writeAiTool(next);
    setStarterOverride(null);
  }

  const canNext = step === 2 ? cost !== null : step === 3 ? tool !== null : true;
  const nextHint = step === 2 ? "비용과 배포를 골라 주세요" : step === 3 ? "AI 도구를 골라 주세요" : undefined;

  return (
    <main className="mx-auto max-w-3xl px-4 pb-10 pt-4 sm:py-8">
      <Link
        href={exploreHref(goal)}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        갈래 선택으로
      </Link>
      <h1 className="text-[24px] font-semibold tracking-tight sm:mt-1 sm:text-[28px]">AI로 새로 만들기</h1>
      <p className="mt-1 line-clamp-1 text-sm leading-6 text-muted sm:mt-2 sm:line-clamp-2" data-testid="scratch-goal">
        {goal}
      </p>

      <WizardProgress steps={STEPS} current={step} />
      {resumed ? <ResumeNotice onRestart={restart} /> : null}

      <section className="mt-4 rounded-[10px] border border-line bg-card p-4 sm:mt-5 sm:p-6">
        {step === 1 ? (
          <div>
            <h2 className="text-lg font-semibold">어디서 돌릴까요?</h2>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3" role="group" aria-label="실행 환경">
              {SCRATCH_ENV_OPTIONS.map((item) => (
                <ChoiceButton
                  key={item.id}
                  testId={`env-${item.id}`}
                  selected={env === item.id}
                  label={item.label}
                  hint={item.hint}
                  onClick={() => setEnv(item.id)}
                />
              ))}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div>
            <h2 className="text-lg font-semibold">비용과 배포는요?</h2>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3" role="group" aria-label="비용과 배포">
              {SCRATCH_COST_OPTIONS.map((item) => (
                <ChoiceButton
                  key={item.id}
                  testId={`cost-${item.id}`}
                  selected={cost === item.id}
                  label={item.label}
                  hint={item.hint}
                  onClick={() => setCost(item.id)}
                />
              ))}
            </div>
            <div className="mt-3 rounded-lg border border-line-soft bg-elevated px-4 py-3" aria-live="polite">
              <p className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-semibold">
                <span className="text-xs font-normal text-muted">추천 스택</span>
                <span data-testid="scratch-plan-stack">{plan.stackLabel}</span>
              </p>
              {cost ? <p className="mt-1 text-xs leading-5 text-muted">{plan.deployKo}</p> : null}
            </div>
          </div>
        ) : null}

        {step === 3 ? (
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

        {step === 4 ? (
          <div>
            <h2 className="text-lg font-semibold">스타터 규칙 파일</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              MVP 폴더 구조와 보안 기본 원칙이 들어 있습니다.
              {tool ? ` ${AI_TOOL_LABEL[tool]}에 맞춰 ${starterMeta.filename}을 골라 두었어요.` : ""} 다른 형식으로 바꿀 수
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
              data-testid="scratch-starter"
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

        {step === 5 ? (
          <div>
            <h2 className="text-lg font-semibold">첫 설계 프롬프트</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              {tool ? `${AI_TOOL_LABEL[tool]}에 그대로 붙여 넣으면 설계부터 첫 실행까지 코드를 만들기 시작합니다.` : "도구를 먼저 고르세요."}
            </p>
            <pre
              data-testid="scratch-prompt"
              className="mt-4 max-h-[26rem] overflow-auto whitespace-pre-wrap rounded-lg bg-elevated p-4 font-mono text-xs leading-5 text-body"
            >
              {prompt}
            </pre>
            <div className="mt-4">
              <CopyButton
                text={prompt}
                label="첫 프롬프트 복사"
                primary
                onCopied={() => setHint(`복사했어요. 이제 ${tool ? AI_TOOL_LABEL[tool] : "고른 AI 도구"}에 붙여넣으세요.`)}
              />
            </div>
            <CopiedHint text={hint} />
            <Error119Cta goal={goal} />
          </div>
        ) : null}
      </section>

      <WizardNav
        step={step}
        last={STEPS.length}
        canNext={canNext}
        nextHint={nextHint}
        onPrev={steps.prev}
        onNext={() => steps.next(STEPS.length)}
      />
    </main>
  );
}
