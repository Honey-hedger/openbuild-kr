"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { ConnectModal } from "@/components/connect-modal";
import { GuideStep } from "@/components/guide-step";
import { LandingStep } from "@/components/landing-step";
import { NarrowStep } from "@/components/narrow-step";
import { ResultsStep } from "@/components/results-step";
import { clearAllUserState, getLlmServerSnapshot, getLlmSnapshot, readLlm, subscribeLlm } from "@/lib/storage";
import {
  LLM_PROVIDER_LABEL,
  type Experience,
  type Ops,
  type ProjectCard,
  type RecommendResponse,
  type Where,
} from "@/lib/types";

type Phase = "input" | "narrow" | "results" | "guide";

const PHASES: Array<{ id: Phase; label: string }> = [
  { id: "input", label: "입력" },
  { id: "narrow", label: "조건" },
  { id: "results", label: "고르기" },
  { id: "guide", label: "가이드" },
];

export function BuilderApp() {
  const [phase, setPhase] = useState<Phase>("input");
  const [query, setQuery] = useState("");
  const [where, setWhere] = useState<Where>("recommend");
  const [experience, setExperience] = useState<Experience>("recommend");
  const [ops, setOps] = useState<Ops>("recommend");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendResponse | null>(null);
  const [selection, setSelection] = useState<ProjectCard | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [wiped, setWiped] = useState(false);
  const closeConnect = useCallback(() => setConnectOpen(false), []);
  const provider = useSyncExternalStore(subscribeLlm, getLlmSnapshot, getLlmServerSnapshot);

  async function findRepos() {
    setLoading(true);
    setError(null);
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      const stored = readLlm();
      if (stored) {
        headers["x-llm-provider"] = stored.provider;
        headers["x-llm-api-key"] = stored.apiKey;
      }
      const response = await fetch("/api/recommend", {
        method: "POST",
        headers,
        body: JSON.stringify({ query: query.trim(), where, experience, ops }),
      });
      const payload = (await response.json()) as RecommendResponse & { error?: string };
      if (!response.ok) {
        setError(payload.error || "추천을 만들지 못했습니다.");
        return;
      }
      setResult(payload);
      setSelection(null);
      setPhase("results");
    } catch {
      setError("네트워크 오류로 추천을 가져오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  function openPhase(next: Phase) {
    if (next === "narrow" && query.trim().length < 2) return;
    if ((next === "results" || next === "guide") && !result) return;
    if (next === "guide" && !selection) return;
    setPhase(next);
  }

  const connectLabel = provider ? `${LLM_PROVIDER_LABEL[provider]} 연결됨` : "내 AI 연결";

  return (
    <div className="min-h-full bg-paper text-ink">
      <a className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-card focus:px-3 focus:py-2" href="#main">
        본문으로
      </a>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-semibold tracking-tight">openbuild</span>
              <span className="rounded-full bg-ink px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-paper">kr</span>
            </div>
            <p className="text-xs text-muted">한국어로 고르는 오픈소스</p>
          </div>
          <button
            type="button"
            className="min-h-11 rounded-full border border-line bg-card px-4 text-sm"
            onClick={() => setConnectOpen(true)}
          >
            {connectLabel}
          </button>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <ol className="mb-8 flex flex-wrap gap-2" aria-label="진행 단계">
          {PHASES.map((item, index) => {
            const current = phase === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={`min-h-10 rounded-full px-3 text-sm ${current ? "bg-ink text-paper" : "text-muted"}`}
                  aria-current={current ? "step" : undefined}
                  onClick={() => openPhase(item.id)}
                >
                  {index + 1}. {item.label}
                </button>
              </li>
            );
          })}
        </ol>
        {phase === "input" ? <LandingStep query={query} onQuery={setQuery} onNext={() => setPhase("narrow")} /> : null}
        {phase === "narrow" ? (
          <NarrowStep
            where={where}
            experience={experience}
            ops={ops}
            loading={loading}
            error={error}
            onWhere={setWhere}
            onExperience={setExperience}
            onOps={setOps}
            onBack={() => setPhase("input")}
            onNext={findRepos}
          />
        ) : null}
        {phase === "results" && result ? (
          <ResultsStep
            result={result}
            onBack={() => setPhase("narrow")}
            onPick={(project) => {
              setSelection(project);
              setPhase("guide");
            }}
          />
        ) : null}
        {phase === "guide" && selection ? (
          <GuideStep
            project={selection}
            context={{ query: query.trim(), where, experience, ops }}
            onBack={() => setPhase("results")}
          />
        ) : null}
      </main>
      <footer className="mx-auto max-w-5xl px-4 pb-10 text-xs leading-5 text-muted">
        <p>
          키는 기본으로 이 탭에만 남고, 탭을 닫으면 지워집니다. &quot;이 브라우저에 기억&quot;을 켠 경우에만
          브라우저에 남습니다. GitHub 검색은 서버에서 하고, 없거나 한도에 걸리면 기본 목록을 씁니다.
        </p>
        <button
          type="button"
          data-testid="wipe-user-data"
          className="mt-3 min-h-11 rounded-full border border-line bg-card px-4 text-sm text-ink"
          onClick={() => {
            clearAllUserState();
            setWiped(true);
          }}
        >
          내 키·기록 전부 지우기
        </button>
        {wiped ? (
          <p className="mt-2" role="status">
            이 브라우저의 키와 기록을 모두 지웠습니다.
          </p>
        ) : null}
      </footer>
      <ConnectModal open={connectOpen} savedProvider={provider} onClose={closeConnect} />
    </div>
  );
}
