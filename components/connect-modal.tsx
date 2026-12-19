"use client";

import { ChipCheck, choiceClass } from "./choice";
import { useId, useRef, useState } from "react";
import { useModal } from "@/components/use-modal";
import { clearAllUserState, readLlm, writeLlm } from "@/lib/storage";
import { LLM_PROVIDERS, LLM_PROVIDER_LABEL, type LlmProvider } from "@/lib/types";

export function ConnectModal({
  open,
  savedProvider,
  onClose,
}: {
  open: boolean;
  savedProvider: LlmProvider | null;
  onClose: () => void;
}) {
  if (!open) return null;
  return <ConnectDialog savedProvider={savedProvider} onClose={onClose} />;
}

function ConnectDialog({
  savedProvider,
  onClose,
}: {
  savedProvider: LlmProvider | null;
  onClose: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [provider, setProvider] = useState<LlmProvider | null>(savedProvider);
  const [apiKey, setApiKey] = useState("");
  const [remember, setRemember] = useState(() => readLlm()?.persistent === true);
  const [message, setMessage] = useState<{ tone: "error" | "done"; text: string } | null>(null);
  useModal(panelRef, closeRef, onClose);

  function save() {
    if (!provider) {
      setMessage({ tone: "error", text: "키를 받은 곳을 먼저 골라 주세요." });
      return;
    }
    const key = apiKey.trim();
    if (key.length < 10 || /[\r\n]/.test(key)) {
      setMessage({ tone: "error", text: "키가 올바르지 않아 보여요. 발급받은 화면에서 키 전체를 다시 복사해 붙여 넣어 주세요." });
      return;
    }
    writeLlm({ provider, apiKey: key }, remember);
    onClose();
  }

  function clear() {
    clearAllUserState();
    setApiKey("");
    setProvider(null);
    setRemember(false);
    setMessage({ tone: "done", text: "이 브라우저에 남은 키와 기록을 모두 지웠어요." });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="presentation">
      <button
        className="anim-backdrop absolute inset-0 cursor-default bg-black/60"
        type="button"
        aria-label="닫기"
        tabIndex={-1}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="anim-sheet safe-bottom relative z-10 max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-[10px] border border-line bg-card px-5 pt-3 sm:rounded-[10px] sm:p-5"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-xl leading-7 font-semibold tracking-tight">
            내 AI 연결 <span className="text-sm font-normal text-muted">(선택)</span>
          </h2>
          <button
            ref={closeRef}
            type="button"
            className="ghost-btn inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-sm"
            onClick={onClose}
          >
            닫기
          </button>
        </div>
        <p id={descriptionId} className="mt-2 text-sm leading-6 text-muted">
          API 키가 없어도 기본 검색으로 그대로 사용할 수 있어요. 이미 쓰는 AI 키를 넣으면 한국어 입력을 더 정확하게
          찾아 줍니다. 기본값은 이 탭을 닫으면 자동으로 지워지며, 서버에는 저장하지 않습니다.
        </p>
        <fieldset className="mt-4">
          <legend className="text-sm font-medium">키를 받은 곳</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {LLM_PROVIDERS.map((id) => {
              const selected = provider === id;
              return (
                <label
                  key={id}
                  className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap ${choiceClass(selected)}`}
                >
                  <input
                    className="sr-only"
                    type="radio"
                    name="llm-provider"
                    value={id}
                    checked={selected}
                    onChange={() => setProvider(id)}
                  />
                  <ChipCheck selected={selected} />
                  {LLM_PROVIDER_LABEL[id]}
                </label>
              );
            })}
          </div>
        </fieldset>
        <label className="mt-4 block text-sm font-medium" htmlFor="llm-key">
          내 API 키
          <input
            id="llm-key"
            className="mt-2 h-12 w-full rounded-lg border border-line bg-elevated px-4 text-base text-ink outline-none focus:border-line-strong"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            placeholder={savedProvider ? "바꾸려면 새 키를 붙여 넣으세요" : "발급받은 키를 붙여 넣으세요"}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
        <label className="mt-4 flex cursor-pointer items-start gap-3 py-1 text-sm">
          <input
            data-testid="remember-browser"
            className="mt-0.5 h-5 w-5 shrink-0 accent-select"
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          <span>
            <span className="font-medium">이 브라우저에 기억</span>
            <span className="mt-0.5 block leading-6 text-muted">
              다음에 다시 열 때도 이 브라우저에 남겨 둡니다. 공용 PC에서는 끄고 쓰세요.
            </span>
          </span>
        </label>
        {savedProvider ? (
          <p className="mt-3 text-sm text-muted">
            지금 {LLM_PROVIDER_LABEL[savedProvider]} 키가 연결되어 있어요.{" "}
            {remember ? "이 브라우저에 남아 있어요." : "이 탭을 닫으면 지워져요."}
          </p>
        ) : null}
        {message ? (
          <p
            className={`mt-3 text-sm leading-6 ${message.tone === "error" ? "text-[#ff6161]" : "text-muted"}`}
            role={message.tone === "error" ? "alert" : "status"}
          >
            {message.text}
          </p>
        ) : null}
        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
          <button
            type="button"
            className="cta-btn min-h-11 rounded-lg bg-cta px-4 text-sm font-medium text-cta-ink"
            onClick={save}
          >
            {remember ? "이 브라우저에 저장" : "이 탭에만 저장"}
          </button>
          <button
            type="button"
            data-testid="wipe-user-data"
            className="ghost-btn min-h-11 rounded-lg border border-line px-4 text-sm"
            onClick={clear}
          >
            내 키·기록 전부 지우기
          </button>
        </div>
      </div>
    </div>
  );
}
