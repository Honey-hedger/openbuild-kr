"use client";

import { useEffect, useId, useRef, useState } from "react";
import { clearLlm, writeLlm } from "@/lib/storage";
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
    writeLlm({ provider, apiKey: key });
    onClose();
  }

  function clear() {
    clearLlm();
    setApiKey("");
    setProvider(null);
    setMessage("이 브라우저에 저장된 키를 지웠습니다.");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center" role="presentation">
      <button className="absolute inset-0 bg-ink/40" type="button" aria-label="닫기" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-line bg-card p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-xl font-semibold tracking-tight">
            내 AI 연결
          </h2>
          <button
            ref={closeRef}
            type="button"
            className="rounded-full border border-line px-3 py-1 text-sm"
            onClick={onClose}
          >
            닫기
          </button>
        </div>
        <p id={descriptionId} className="mt-3 text-sm leading-6 text-muted">
          키는 이 브라우저의 localStorage에만 저장됩니다. 서버에 기록하지 않고, 저장소를 찾을 때만 요청 헤더로
          보냅니다. OpenRouter, Groq, Gemini, xAI 중 이미 쓰는 곳의 키를 넣으면 검색어를 다듬는 데 씁니다. 비워
          두어도 기본 목록으로 동작합니다.
        </p>
        <fieldset className="mt-4">
          <legend className="text-sm font-medium">제공자</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {LLM_PROVIDERS.map((id) => {
              const selected = provider === id;
              return (
                <label
                  key={id}
                  className={`flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border px-3 text-sm ${
                    selected ? "border-ink bg-ink text-paper" : "border-line bg-paper"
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
            className="mt-2 w-full rounded-2xl border border-line bg-paper px-4 py-3 text-base text-ink outline-none focus:border-ink"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            placeholder={savedProvider ? "바꾸려면 새 키를 붙여 넣으세요" : "선택한 제공자의 키"}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
        {savedProvider ? (
          <p className="mt-3 text-sm text-muted">이 브라우저에 {LLM_PROVIDER_LABEL[savedProvider]} 키가 있습니다.</p>
        ) : null}
        {message ? (
          <p className="mt-3 text-sm text-accent" role="status">
            {message}
          </p>
        ) : null}
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            className="h-11 w-full shrink-0 rounded-full bg-ink px-4 text-sm text-paper sm:w-auto sm:flex-1"
            onClick={save}
          >
            이 브라우저에 저장
          </button>
          <button
            type="button"
            className="h-11 w-full shrink-0 rounded-full border border-line px-4 text-sm sm:w-auto"
            onClick={clear}
          >
            키 지우기
          </button>
        </div>
      </div>
    </div>
  );
}
