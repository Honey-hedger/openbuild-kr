"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

const REASON_MIN = 5;
const REASON_MAX = 300;

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "done"; message: string }
  | { kind: "error"; message: string };

function retryMinutes(header: string | null): number | null {
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? Math.max(1, Math.ceil(seconds / 60)) : null;
}

/**
 * Visitor repo suggestion for /store. Sends only the GitHub address and the reason to
 * POST /api/submissions (same origin, JSON). Nothing is published automatically: a person reviews
 * every suggestion first.
 */
export function RepoSubmitForm() {
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [repoUrl, setRepoUrl] = useState("");
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const reasonLength = reason.trim().length;
  const sending = status.kind === "sending";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const url = repoUrl.trim();
    if (!url) {
      setStatus({ kind: "error", message: "GitHub 주소를 넣어 주세요." });
      return;
    }
    if (reasonLength < REASON_MIN || reasonLength > REASON_MAX) {
      setStatus({ kind: "error", message: `추천 이유는 ${REASON_MIN}자 이상 ${REASON_MAX}자 이하로 적어 주세요.` });
      return;
    }
    setStatus({ kind: "sending" });
    try {
      const response = await fetch("/api/submissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ repoUrl: url, reason: reason.trim() }),
      });
      const payload = (await response.json().catch(() => ({}))) as { ok?: boolean; duplicate?: boolean; error?: string };
      if (response.ok && payload.ok) {
        setStatus({
          kind: "done",
          message: payload.duplicate
            ? "이미 검토를 기다리는 저장소예요. 검토가 끝나면 스토어에 올라가요."
            : "제보를 받았어요. 사람이 검토한 뒤 스토어에 올라가요. 바로 공개되지는 않아요.",
        });
        setRepoUrl("");
        setReason("");
        return;
      }
      if (response.status === 429) {
        const minutes = retryMinutes(response.headers.get("retry-after"));
        setStatus({
          kind: "error",
          message: minutes
            ? `제보가 잠깐 많았어요. ${minutes}분쯤 뒤에 다시 보내 주세요.`
            : "제보가 잠깐 많았어요. 잠시 후 다시 보내 주세요.",
        });
        return;
      }
      if (response.status === 503) {
        setStatus({ kind: "error", message: "지금은 제보를 받을 수 없어요. 나중에 다시 시도해 주세요." });
        return;
      }
      setStatus({ kind: "error", message: payload.error || "제보를 보내지 못했어요. 잠시 후 다시 시도해 주세요." });
    } catch {
      setStatus({ kind: "error", message: "네트워크 오류로 제보를 보내지 못했어요. 연결을 확인하고 다시 시도해 주세요." });
    }
  }

  return (
    <section className="mt-10 rounded-[10px] border border-line bg-card" aria-labelledby={`${ids}-title`}>
      <h2 id={`${ids}-title`} className="text-base font-semibold">
        <button
          type="button"
          className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left"
          aria-expanded={open}
          aria-controls={`${ids}-panel`}
          data-testid="submit-toggle"
          onClick={() => setOpen((value) => !value)}
        >
          <span>
            찾는 저장소가 없나요?
            <span className="mt-0.5 block text-sm font-normal text-muted">좋은 공개 저장소를 알려 주시면 검토해서 올려요.</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-muted ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
      </h2>
      <div id={`${ids}-panel`} hidden={!open} className="border-t border-line px-4 pb-4 pt-4">
        <form onSubmit={submit} noValidate data-testid="submit-form">
          <label className="block text-sm font-medium" htmlFor={`${ids}-url`}>
            GitHub 주소
          </label>
          <input
            id={`${ids}-url`}
            data-testid="submit-url"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-elevated px-3 text-base text-ink outline-none placeholder:text-ash focus:border-line-strong"
            value={repoUrl}
            maxLength={200}
            placeholder="https://github.com/소유자/저장소"
            aria-describedby={`${ids}-url-hint`}
            onChange={(event) => setRepoUrl(event.target.value)}
          />
          <p id={`${ids}-url-hint`} className="mt-1 text-xs text-muted">
            공개 저장소의 첫 화면 주소만 받아요.
          </p>

          <div className="mt-4 flex items-baseline justify-between gap-3">
            <label className="block text-sm font-medium" htmlFor={`${ids}-reason`}>
              추천 이유
            </label>
            <span className="text-xs tabular-nums text-muted" aria-hidden="true">
              {reasonLength}/{REASON_MAX}
            </span>
          </div>
          <textarea
            id={`${ids}-reason`}
            data-testid="submit-reason"
            className="mt-2 min-h-24 w-full rounded-lg border border-line bg-elevated px-3 py-2 text-base text-ink outline-none placeholder:text-ash focus:border-line-strong"
            value={reason}
            maxLength={REASON_MAX}
            placeholder="예: 설치 없이 브라우저에서 PDF를 합칠 수 있어요."
            aria-describedby={`${ids}-reason-hint`}
            onChange={(event) => setReason(event.target.value)}
          />
          <p id={`${ids}-reason-hint`} className="mt-1 text-xs text-muted">
            {REASON_MIN}–{REASON_MAX}자. 이름, 연락처 같은 개인정보는 적지 마세요.
          </p>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="submit"
              data-testid="submit-send"
              className="cta-btn inline-flex min-h-11 items-center justify-center rounded-lg bg-cta px-5 text-sm font-medium text-cta-ink disabled:opacity-40"
              disabled={sending}
            >
              {sending ? "보내는 중…" : "제보 보내기"}
            </button>
            <p className="text-xs text-muted">검토 후에만 스토어에 올라가요.</p>
          </div>
          <p
            role="status"
            aria-live="polite"
            data-testid="submit-status"
            className={`mt-3 text-sm leading-6 ${status.kind === "error" ? "text-[#ff6161]" : "text-body"}`}
          >
            {status.kind === "done" || status.kind === "error" ? status.message : ""}
          </p>
        </form>
      </div>
    </section>
  );
}
