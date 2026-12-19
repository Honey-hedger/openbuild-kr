import Link from "next/link";
import { ArrowRight, LifeBuoy } from "lucide-react";

export function WizardProgress({
  steps,
  current,
}: {
  steps: ReadonlyArray<{ id: number; label: string }>;
  current: number;
}) {
  const active = steps.find((item) => item.id === current);
  return (
    <div className="mt-6">
      <p className="text-sm text-muted sm:hidden" aria-live="polite">
        <span className="tabular-nums text-ink">{current}</span>
        <span className="tabular-nums"> / {steps.length}</span>
        <span className="ml-2 text-body">{active?.label}</span>
      </p>
      <div className="mt-2 flex gap-1 sm:hidden" aria-hidden="true">
        {steps.map((item) => (
          <span
            key={item.id}
            className={`h-1 flex-1 rounded-full ${item.id <= current ? "bg-ink" : "bg-line"}`}
          />
        ))}
      </div>
      <ol className="hidden grid-cols-4 gap-2 sm:grid" aria-label="진행 단계">
        {steps.map((item) => {
          const isActive = item.id === current;
          const done = item.id < current;
          return (
            <li
              key={item.id}
              aria-current={isActive ? "step" : undefined}
              className={`rounded-lg border px-3 py-3 text-sm ${
                isActive
                  ? "border-line-strong bg-elevated text-ink"
                  : done
                    ? "border-line text-body"
                    : "border-line text-ash"
              }`}
            >
              <span className="tabular-nums text-xs">{item.id}</span>
              <span className="mt-1 block">{item.label}</span>
              {done ? <span className="sr-only">완료</span> : null}
            </li>
          );
        })}
      </ol>
    </div>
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
    <div className="mt-5 flex items-center justify-between gap-3">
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

export function Error119Cta() {
  return (
    <Link
      href="/error-119"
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
      className={`ghost-btn flex min-h-11 w-full flex-col items-start rounded-lg border px-4 py-3 text-left ${
        selected ? "border-line-strong bg-elevated text-ink" : "border-line text-body"
      }`}
      aria-pressed={selected}
      onClick={onClick}
    >
      <span className="text-sm font-medium">{label}</span>
      {hint ? <span className="mt-0.5 text-xs text-muted">{hint}</span> : null}
    </button>
  );
}
