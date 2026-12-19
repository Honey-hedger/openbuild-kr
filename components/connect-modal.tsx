"use client";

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
  const [provider, setProvider] = useState<LlmProvider | null>(savedProvider);
  const [apiKey, setApiKey] = useState("");
  const [remember, setRemember] = useState(() => readLlm()?.persistent === true);
  const [message, setMessage] = useState<{ tone: "error" | "done"; text: string } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useModal(panelRef, closeRef, onClose);

  function save() {
    if (!provider) {
      setMessage({ tone: "error", text: "쓸 제공자를 고르세요." });
      return;
    }
    const key = apiKey.trim();
    if (key.length < 10 || /[\r\n]/.test(key)) {
      setMessage({ tone: "error", text: "키를 확인해 주세요. 줄바꿈 없이 10자 이상이어야 합니다." });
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
    setMessage({ tone: "done", text: "이 브라우저의 키와 기록을 모두 지웠습니다." });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="presentation"
    >
      <button
        className="anim-backdrop absolute inset-0 cursor-default bg-ink/40"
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
        className="anim-sheet safe-bottom relative z-10 max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-card px-5 pt-3 sm:rounded-2xl sm:pb-5"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-xl leading-7 font-semibold tracking-tight">
            내 AI 연결
          </h2>
          <button
            ref={closeRef}
            type="button"
            className="-mr-3 min-h-11 rounded-lg px-3 text-sm text-muted transition-colors hover:bg-paper hover:text-ink active:bg-paper"
            onClick={onClose}
          >
            닫기
          </button>
        </div>
        <p id={descriptionId} className="mt-2 text-sm leading-6 text-muted">
          키는 기본으로 이 탭의 sessionStorage에만 있습니다. 탭을 닫으면 사라집니다. 서버에 기록하지 않고,
          저장소를 찾을 때만 요청 헤더로 보냅니다. OpenRouter, Groq, Gemini, xAI 중 이미 쓰는 곳의 키를 넣으면
          검색어를 다듬는 데 씁니다. 비워 두어도 기본 목록으로 동작합니다.
        </p>
        <fieldset className="mt-4">
          <legend className="text-sm font-medium">제공자</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {LLM_PROVIDERS.map((id) => {
              const selected = provider === id;
              return (
                <label
                  key={id}
                  className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-sm whitespace-nowrap transition-colors select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
                    selected ? "border-ink bg-ink text-white" : "border-line bg-card hover:border-ink/30 active:bg-paper"
                  }`}
                >
                  <input
                    className="sr-only"
                    type="radio"
                    name="llm-provider"
                    value={id}
                    checked={selected}
                    onChange={() => setProvider(id)}
                  />
                  {LLM_PROVIDER_LABEL[id]}
                </label>
              );
            })}
          </div>
        </fieldset>
        <label className="mt-4 block text-sm font-medium" htmlFor="llm-key">
          API 키
          <input
            id="llm-key"
            className="mt-2 h-12 w-full rounded-lg border border-line bg-card px-4 text-base font-normal text-ink outline-none focus:border-accent focus:ring-3 focus:ring-accent/15"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            placeholder={savedProvider ? "바꾸려면 새 키를 붙여 넣으세요" : "선택한 제공자의 키"}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
        <label className="mt-4 flex cursor-pointer items-start gap-3 py-1 text-sm">
          <input
            data-testid="remember-browser"
            className="mt-0.5 h-5 w-5 shrink-0 accent-ink"
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          <span>
            <span className="font-medium">이 브라우저에 기억</span>
            <span className="mt-0.5 block leading-6 text-muted">
              켜면 키를 localStorage에 남깁니다. 공용 PC에서는 끄고 쓰세요.
            </span>
          </span>
        </label>
        {savedProvider ? (
          <p className="mt-3 text-sm text-muted">
            {remember ? "이 브라우저에" : "이 탭에"} {LLM_PROVIDER_LABEL[savedProvider]} 키가 있습니다.
          </p>
        ) : null}
        {message ? (
          <p
            className={`mt-3 text-sm leading-6 ${message.tone === "error" ? "text-hard" : "text-muted"}`}
            role={message.tone === "error" ? "alert" : "status"}
          >
            {message.text}
          </p>
        ) : null}
        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
          <button
            type="button"
            className="min-h-11 rounded-lg bg-ink px-4 text-sm font-medium text-white transition-colors hover:bg-ink/85 active:bg-ink/75"
            onClick={save}
          >
            {remember ? "이 브라우저에 저장" : "이 탭에만 저장"}
          </button>
          <button
            type="button"
            data-testid="wipe-user-data"
            className="min-h-11 rounded-lg border border-line px-4 text-sm transition-colors hover:border-hard/40 hover:text-hard active:bg-paper"
            onClick={clear}
          >
            내 키·기록 전부 지우기
          </button>
        </div>
      </div>
    </div>
  );
}
