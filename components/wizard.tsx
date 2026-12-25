import Link from "next/link";
import { ChipCheck, ChoiceMark, choiceClass } from "./choice";
import { ArrowRight, Check, LifeBuoy, RotateCcw } from "lucide-react";
import { errorHelpHref } from "@/lib/flow";
import { EXPERIENCE_CHOICES, type ExperienceChoice } from "@/lib/types";

export function WizardProgress({
  steps,
  current,
}: {
  steps: ReadonlyArray<{ id: number; label: string }>;
  current: number;
}) {
  const active = steps.find((item) => item.id === current);
  const percent = Math.round((current / steps.length) * 100);
  return (
    <div className="mt-4 sm:mt-6" data-testid="wizard-progress">
      <p className="flex items-baseline justify-between gap-3 text-sm" aria-live="polite">
        <span className="text-body">{active?.label}</span>
        <span className="tabular-nums text-muted">
          <span className="text-ink">{current}</span> / {steps.length}
        </span>
      </p>
      <div
        className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-label="진행 단계"
        aria-valuemin={1}
        aria-valuemax={steps.length}
        aria-valuenow={current}
        aria-valuetext={`${steps.length}단계 중 ${current}단계, ${active?.label ?? ""}`}
      >
        <div className="progress-fill h-full rounded-full bg-ink" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** One-line next action shown after a copy or download in a wizard step. */
export function CopiedHint({ text }: { text: string | null }) {
  return (
    <p className="mt-3 flex min-h-5 items-center gap-1.5 text-sm text-body" role="status" data-testid="copied-hint">
      {text ? (
        <>
          <Check className="h-4 w-4 shrink-0 text-[#59d499]" aria-hidden="true" />
          {text}
        </>
      ) : null}
    </p>
  );
}

export function WizardNav({
  step,
  last,
  canNext,
  nextHint,
  onPrev,
  onNext,
}: {
  step: number;
  last: number;
  canNext: boolean;
  nextHint?: string;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div className="mt-4 flex items-center justify-between gap-3">
      <button
        type="button"
        className="ghost-btn inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm disabled:opacity-40"
        disabled={step === 1}
        onClick={onPrev}
      >
        이전
      </button>
      {step < last ? (
        <div className="flex items-center gap-3">
          {!canNext && nextHint ? <span className="hidden text-xs text-muted sm:inline">{nextHint}</span> : null}
          <button
            type="button"
            data-testid="wizard-next"
            className="cta-btn inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-cta px-5 text-sm font-medium text-cta-ink disabled:opacity-40"
            disabled={!canNext}
            onClick={onNext}
          >
            다음
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <span className="text-sm text-muted">마지막 단계입니다.</span>
      )}
    </div>
  );
}

/** Second question on the AI tool step. It only changes how the prompts talk to you. */
export function ExperiencePicker({
  value,
  onChange,
}: {
  value: ExperienceChoice;
  onChange: (value: ExperienceChoice) => void;
}) {
  return (
    <>
      <h3 className="mt-6 text-sm font-medium">코딩은 해 봤나요?</h3>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="코딩 경험">
        {EXPERIENCE_CHOICES.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`experience-${item.id}`}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm ${choiceClass(value === item.id)}`}
            aria-pressed={value === item.id}
            onClick={() => onChange(item.id)}
          >
            <ChipCheck selected={value === item.id} />
            {item.label}
          </button>
        ))}
      </div>
    </>
  );
}

export function Error119Cta({ repo, goal }: { repo?: string; goal?: string }) {
  return (
    <Link
      href={errorHelpHref({ repo, goal })}
      data-testid="error-119-cta"
      className="ghost-btn mt-6 flex min-h-14 items-center gap-3 rounded-[10px] border border-line bg-elevated px-4 py-3"
    >
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[rgba(255,97,97,0.14)] text-[#ff6161]">
        <LifeBuoy className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-muted">실행하다 에러가 나셨나요?</span>
        <span className="block text-sm font-medium text-ink">에러 119로 바로 해결</span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
    </Link>
  );
}

export function ChoiceButton({
  selected,
  onClick,
  label,
  hint,
  testId,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
  hint?: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-3.5 py-2 text-left sm:items-start sm:py-3 ${choiceClass(selected)}`}
      aria-pressed={selected}
      onClick={onClick}
    >
      <ChoiceMark selected={selected} className="sm:mt-0.5" />
      <span className="flex min-w-0 flex-1 items-center justify-between gap-3 sm:flex-col sm:items-start sm:justify-start sm:gap-0">
        <span className="shrink-0 text-sm">{label}</span>
        {hint ? (
          <span className={`min-w-0 text-right text-xs font-normal sm:mt-0.5 sm:text-left ${selected ? "text-body" : "text-muted"}`}>{hint}</span>
        ) : null}
      </span>
    </button>
  );
}

/** Shown only when a wizard reopened with saved progress from this browser. */
export function ResumeNotice({ onRestart }: { onRestart: () => void }) {
  return (
    <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted" role="status" data-testid="resume-notice">
      <span>지난번에 고른 내용을 이어서 보여 드려요.</span>
      <button
        type="button"
        data-testid="wizard-restart"
        className="nav-link inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs text-muted"
        onClick={onRestart}
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        처음부터
      </button>
    </div>
  );
}
