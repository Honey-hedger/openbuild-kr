"use client";

import { useEffect, useId, useRef, useState } from "react";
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
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  function save() {
    if (!provider) {
      setMessage("쓸 제공자를 고르세요.");
      return;
    }
    const key = apiKey.trim();
    if (key.length < 10 || /[\r\n]/.test(key)) {
      setMessage("키를 확인해 주세요. 줄바꿈 없이 10자 이상이어야 합니다.");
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
    setMessage("이 브라우저의 키와 기록을 모두 지웠습니다.");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center" role="presentation">
      <button className="absolute inset-0 bg-black/60" type="button" aria-label="닫기" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[10px] border border-line bg-card p-5"
        style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom, 0px))" }}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-xl font-semibold tracking-tight">
            내 AI 연결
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
        <p id={descriptionId} className="mt-3 text-sm leading-6 text-muted">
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
                  className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-sm ${
                    selected ? "border-line-strong bg-elevated text-ink" : "border-line bg-surface text-body"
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
            className="mt-2 w-full rounded-lg border border-line bg-elevated px-4 py-3 text-base text-ink outline-none focus:border-line-strong"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            placeholder={savedProvider ? "바꾸려면 새 키를 붙여 넣으세요" : "선택한 제공자의 키"}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
        <label className="mt-4 flex items-start gap-3 text-sm">
          <input
            data-testid="remember-browser"
            className="mt-1"
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          <span>
            <span className="font-medium">이 브라우저에 기억</span>
            <span className="mt-1 block text-muted">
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
          <p className="mt-3 text-sm text-body" role="status">
            {message}
          </p>
        ) : null}
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            className="cta-btn h-11 w-full shrink-0 rounded-lg bg-cta px-4 text-sm font-medium text-cta-ink sm:w-auto sm:flex-1"
            onClick={save}
          >
            {remember ? "이 브라우저에 저장" : "이 탭에만 저장"}
          </button>
          <button
            type="button"
            data-testid="wipe-user-data"
            className="ghost-btn h-11 w-full shrink-0 rounded-lg border border-line px-4 text-sm sm:w-auto"
            onClick={clear}
          >
            내 키·기록 전부 지우기
          </button>
        </div>
      </div>
    </div>
  );
}
