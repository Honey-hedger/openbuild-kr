import { ExternalLink } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import type { InstallStep } from "@/lib/install-steps";

const ROW =
  "flex flex-col gap-2 rounded-lg border border-line bg-elevated p-3 sm:flex-row sm:items-center sm:justify-between";

function CommandLine({ text }: { text: string }) {
  return <code className="min-w-0 overflow-x-auto text-xs leading-5 text-body">{text}</code>;
}

/** Install and first-run rows. Commands get a copy button; sentences do not. */
export function StepList({ steps }: { steps: InstallStep[] }) {
  return (
    <ul className="mt-2 space-y-2">
      {steps.map((step) => {
        if (step.kind === "activate") {
          return (
            <li key="activate" data-testid="venv-activate" className="rounded-lg border border-line bg-elevated p-3">
              <p className="text-xs leading-5 text-muted">
                가상환경 켜기: 내 컴퓨터에 맞는 한 줄만 실행하세요. 앞에 (.venv)가 보이면 켜진 거예요.
              </p>
              {[
                { os: "윈도우", text: step.windows },
                { os: "맥·리눅스", text: step.mac },
              ].map((item) => (
                <div key={item.os} className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="flex min-w-0 items-baseline gap-3">
                    <span className="w-16 shrink-0 text-xs text-muted">{item.os}</span>
                    <CommandLine text={item.text} />
                  </span>
                  <CopyButton text={item.text} />
                </div>
              ))}
            </li>
          );
        }
        if (step.kind === "text") {
          return (
            <li key={step.text} className={ROW}>
              <span className="min-w-0 text-sm leading-6 text-body">{step.text}</span>
              {step.href ? (
                <a
                  href={step.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ghost-btn inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-line px-4 text-sm"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  받는 곳 열기
                </a>
              ) : null}
            </li>
          );
        }
        return (
          <li key={step.text} className={ROW}>
            <CommandLine text={step.text} />
            <CopyButton text={step.text} />
          </li>
        );
      })}
    </ul>
  );
}
