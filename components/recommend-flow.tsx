"use client";

import Link from "next/link";
import { useState } from "react";
import { StoreCard } from "@/components/store-card";
import { EXAMPLES } from "@/lib/examples";
import { llmRequestHeaders } from "@/lib/llm-headers";
import { repoHref, startHref } from "@/lib/repo-route";
import {
  EXPERIENCE_LABEL,
  OPS_LABEL,
  WHERE_LABEL,
  type Experience,
  type Ops,
  type ProjectCard,
  type RecommendResponse,
  type Where,
} from "@/lib/types";

const WHERE_PILLS: Where[] = ["web", "pc", "server"];
const EXPERIENCE_PILLS: Experience[] = ["none", "basic", "dev"];
const OPS_PILLS: Ops[] = ["free-local", "free-deploy"];

export function RecommendFlow() {
  const [step, setStep] = useState<1 | 2>(1);
  const [query, setQuery] = useState("");
  const [where, setWhere] = useState<Where>("pc");
  const [experience, setExperience] = useState<Experience>("none");
  const [ops, setOps] = useState<Ops>("free-local");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendResponse | null>(null);

  async function findRepos() {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/recommend", {
        method: "POST",
        headers: llmRequestHeaders(),
        body: JSON.stringify({ query: trimmed, where, experience, ops }),
      });
      const payload = (await response.json()) as RecommendResponse & { error?: string };
      if (!response.ok) {
        setError(payload.error || "추천을 만들지 못했습니다.");
        return;
      }
      setResult(payload);
      setStep(2);
    } catch {
      setError("네트워크 오류로 추천을 가져오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-[28px] font-semibold tracking-tight">AI 맞춤 추천</h1>
      <p className="mt-2 max-w-2xl text-sm leading-7 text-body">
        만들고 싶은 것을 한국어로 적으면 공개 저장소를 고릅니다. 키가 없어도 기본 목록으로 동작합니다.
      </p>

      {step === 1 ? (
        <section className="mt-6 max-w-3xl rounded-[10px] border border-line bg-card p-5">
          <h2 className="text-lg font-semibold">1. 상황 입력</h2>
          <label className="mt-4 block text-sm font-medium" htmlFor="recommend-query">
            무엇을 만들고 싶나요?
            <textarea
              id="recommend-query"
              data-testid="goal-input"
              className="mt-2 min-h-32 w-full rounded-lg border border-line bg-elevated px-4 py-3 text-base text-ink outline-none focus:border-line-strong"
              value={query}
              maxLength={400}
              placeholder="예: PDF에서 표를 뽑아 엑셀로 저장하고 싶어요"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <button
                key={example.label}
                type="button"
                className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm text-body"
                onClick={() => setQuery(example.query)}
              >
                {example.label}
              </button>
            ))}
          </div>
          <PillRow
            label="환경"
            options={WHERE_PILLS.map((id) => ({ id, label: WHERE_LABEL[id] }))}
            value={where}
            onChange={setWhere}
          />
          <PillRow
            label="경험"
            options={EXPERIENCE_PILLS.map((id) => ({ id, label: EXPERIENCE_LABEL[id] }))}
            value={experience}
            onChange={setExperience}
          />
          <PillRow
            label="비용"
            options={OPS_PILLS.map((id) => ({ id, label: OPS_LABEL[id] }))}
            value={ops}
            onChange={setOps}
          />
          {error ? (
            <p className="mt-4 text-sm text-[#ff6161]" role="alert">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            data-testid="find-repos"
            className="cta-btn mt-5 inline-flex min-h-11 items-center rounded-lg bg-cta px-5 text-sm font-medium text-cta-ink disabled:opacity-40"
            disabled={query.trim().length < 2 || loading}
            onClick={() => void findRepos()}
          >
            {loading ? "찾는 중…" : "맞춤 오픈소스 찾기"}
          </button>
        </section>
      ) : (
        <section className="mt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">2. 추천 결과</h2>
              {result ? (
                <p className="mt-2 text-sm leading-6 text-muted" role="status">
                  {result.notice}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              className="ghost-btn inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm"
              onClick={() => {
                setStep(1);
                setResult(null);
              }}
            >
              다시 질문하기
            </button>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {result?.repos.map((project, index) => (
              <RecommendResultCard key={project.id} project={project} rank={index + 1} />
            ))}
          </div>
          {result?.scratch ? (
            <article className="mt-4 rounded-[10px] border border-line bg-card p-5">
              <h3 className="text-base font-semibold">{result.scratch.title}</h3>
              <p className="mt-2 text-sm leading-6 text-body">{result.scratch.headlineKo ?? result.scratch.summaryKo[0]}</p>
              {result.preferScratch ? (
                <p className="mt-2 text-sm text-muted">이 목적에는 새로 만드는 길이 더 가볍습니다.</p>
              ) : null}
            </article>
          ) : null}
        </section>
      )}
    </main>
  );
}

function RecommendResultCard({ project, rank }: { project: ProjectCard; rank: number }) {
  const detail = repoHref(project.id);
  const start = startHref(project.id);
  return (
    <div className="flex h-full flex-col gap-3">
      <p className="text-xs text-muted">
        <span className="tabular-nums">{rank}</span>번째
      </p>
      <StoreCard project={project} fitKo={project.summaryKo[1]} />
      <div className="flex flex-col gap-2 sm:flex-row">
        {detail ? (
          <Link
            href={detail}
            className="ghost-btn inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-line px-4 text-sm"
          >
            상세 보기
          </Link>
        ) : null}
        {start ? (
          <Link
            href={start}
            className="ghost-btn inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-line px-4 text-sm"
          >
            시작 가이드
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function PillRow<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="mt-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm ${
                selected ? "border border-line-strong bg-elevated text-ink" : "border border-line text-muted"
              }`}
              aria-pressed={selected}
              onClick={() => onChange(option.id)}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
