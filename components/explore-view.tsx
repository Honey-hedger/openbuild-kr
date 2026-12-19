"use client";

import Link from "next/link";
import { ArrowRight, GitFork, Search, Sparkles } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CategoryIconTile, categoryOfCard } from "@/components/category-icon";
import { classifyQuery } from "@/lib/classify";
import { exploreHref, repoGoalHref, scratchHref } from "@/lib/flow";
import { formatStars } from "@/lib/format";
import { filterGallery, searchStore } from "@/lib/gallery";
import { llmRequestHeaders } from "@/lib/llm-headers";
import { splitRepoName } from "@/lib/repo-route";
import { buildScratchPlan, cleanGoal, inferScratchEnv, SCRATCH_ENV_OPTIONS } from "@/lib/scratch-plan";
import { DIFFICULTY_LABEL, type ProjectCard, type RecommendResponse, type Where } from "@/lib/types";

const DIFFICULTY_CLASS = {
  beginner: "text-[#59d499]",
  intermediate: "text-[#ffc533]",
  advanced: "text-[#ff6161]",
} as const;

function whereFor(goal: string): Where {
  // "pc" is only the fallback guess, so let the scorer stay neutral in that case.
  return inferScratchEnv(goal) === "pc" ? "recommend" : "web";
}

function localTopThree(goal: string): ProjectCard[] {
  if (goal.length < 2) return [];
  const classified = classifyQuery(goal);
  const textHits = searchStore({ query: goal, category: "all", difficulty: "all", sort: "popular" });
  if (!classified.matched) return textHits.slice(0, 3);
  return filterGallery({
    query: goal,
    category: "all",
    difficulty: "all",
    sort: "popular",
    where: whereFor(goal),
    experience: "recommend",
    ops: "recommend",
  }).slice(0, 3);
}

export function ExploreView() {
  const params = useSearchParams();
  const goal = cleanGoal(params.get("q"));
  return <ExploreBody key={goal} goal={goal} />;
}

function ExploreBody({ goal }: { goal: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState(goal);
  const [result, setResult] = useState<RecommendResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasGoal = goal.length >= 2;
  const local = useMemo(() => localTopThree(goal), [goal]);
  const plan = useMemo(() => (hasGoal ? buildScratchPlan(goal, inferScratchEnv(goal), "free-local") : null), [goal, hasGoal]);
  const loading = hasGoal && !result && !error;
  const repos = result ? result.repos.slice(0, 3) : local;
  const preferScratch = result ? result.preferScratch : hasGoal && local.length === 0;

  useEffect(() => {
    if (!hasGoal) return;
    let cancelled = false;
    async function run() {
      try {
        const response = await fetch("/api/recommend", {
          method: "POST",
          headers: llmRequestHeaders(),
          body: JSON.stringify({ query: goal, where: whereFor(goal), experience: "recommend", ops: "recommend" }),
        });
        const payload = (await response.json()) as RecommendResponse & { error?: string };
        if (cancelled) return;
        if (!response.ok) {
          setError(payload.error || "실시간 추천을 만들지 못했습니다.");
          return;
        }
        setResult(payload);
      } catch {
        if (!cancelled) setError("네트워크 오류로 실시간 추천을 가져오지 못했습니다.");
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [goal, hasGoal]);

  const envLabel = plan ? SCRATCH_ENV_OPTIONS.find((item) => item.id === plan.env)?.label : null;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <form
        action="/explore"
        method="get"
        className="max-w-3xl"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim().length < 2) return;
          router.push(exploreHref(draft));
        }}
      >
        <label htmlFor="explore-goal" className="text-xs font-medium text-muted">
          만들고 싶은 것
        </label>
        <div className="mt-2 flex min-h-12 items-center gap-3 rounded-[10px] border border-line bg-elevated pl-4 pr-1.5 focus-within:border-line-strong">
          <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <input
            id="explore-goal"
            name="q"
            data-testid="explore-goal"
            className="h-12 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ash"
            value={draft}
            maxLength={400}
            autoComplete="off"
            enterKeyHint="search"
            placeholder="예: 강의 녹음을 텍스트로 정리하기"
            onChange={(event) => setDraft(event.target.value)}
          />
          <button
            type="submit"
            className="ghost-btn inline-flex min-h-11 shrink-0 items-center rounded-lg border border-line px-3 text-sm text-ink disabled:opacity-40"
            disabled={draft.trim().length < 2 || draft.trim() === goal}
          >
            다시 찾기
          </button>
        </div>
      </form>

      {!hasGoal ? (
        <section className="mt-10 max-w-3xl">
          <h1 className="text-[28px] font-semibold tracking-tight">무엇을 만들지 먼저 적어 주세요</h1>
          <p className="mt-2 text-sm leading-7 text-body">
            두 글자 이상 적으면, 가져다 쓸 오픈소스와 새로 만드는 길을 한 화면에서 비교해 드려요.
          </p>
        </section>
      ) : (
        <>
          <h1 className="mt-8 text-[28px] font-semibold tracking-tight">어떻게 시작할까요?</h1>
          <p className="mt-2 text-sm leading-7 text-body">두 갈래 중 하나를 고르면 다음 단계로 이어집니다.</p>

          <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <section
              aria-labelledby="branch-repo"
              data-testid="branch-repo"
              className="rounded-[10px] border border-line bg-surface p-4 sm:p-5"
            >
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[rgba(255,255,255,0.08)] text-[#d3d3d4]">
                  <GitFork className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 id="branch-repo" className="text-lg font-semibold leading-snug">
                    검증된 오픈소스 가져다 쓰기
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-muted">이미 돌아가는 저장소를 받아 내 목적에 맞게 고칩니다.</p>
                </div>
              </div>

              <p className="mt-4 min-h-5 text-xs leading-5 text-muted" role="status">
                {loading
                  ? "기본 목록에서 먼저 골랐어요. GitHub 최신 후보를 확인하는 중…"
                  : error
                    ? `${error} 기본 목록 결과를 보여 드려요.`
                    : result?.notice}
              </p>

              {repos.length > 0 ? (
                <ol className="mt-3 space-y-2">
                  {repos.map((project, index) => (
                    <li key={project.id}>
                      <ExploreRepoCard project={project} rank={index + 1} goal={goal} />
                    </li>
                  ))}
                </ol>
              ) : loading ? (
                <div className="mt-3 space-y-2" aria-hidden="true">
                  {[0, 1, 2].map((item) => (
                    <div key={item} className="h-[118px] rounded-[10px] border border-line bg-card" />
                  ))}
                </div>
              ) : (
                <div className="mt-3 rounded-[10px] border border-line bg-card p-4">
                  <p className="text-sm text-body">딱 맞는 저장소를 찾지 못했어요.</p>
                  <Link
                    href="/store"
                    className="ghost-btn mt-3 inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm"
                  >
                    스토어에서 직접 둘러보기
                  </Link>
                </div>
              )}
            </section>

            {plan ? (
              <section
                aria-labelledby="branch-scratch"
                data-testid="branch-scratch"
                className="flex flex-col rounded-[10px] border border-line bg-surface p-4 sm:p-5"
              >
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[rgba(255,255,255,0.08)] text-[#d3d3d4]">
                    <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 id="branch-scratch" className="text-lg font-semibold leading-snug">
                      AI로 처음부터 새로 만들기
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-muted">쓰던 AI 도구로 작은 MVP를 0부터 만듭니다.</p>
                  </div>
                </div>

                <dl className="mt-5 space-y-4 text-sm">
                  <div>
                    <dt className="text-xs text-muted">추천 스택 ({envLabel} 기준)</dt>
                    <dd className="mt-1 text-base font-semibold text-ink" data-testid="scratch-stack">
                      {plan.stackLabel}
                    </dd>
                    <dd className="mt-2 flex flex-wrap gap-1.5">
                      {plan.stack.map((item) => (
                        <span key={item} className="rounded-md border border-line-soft px-2 py-0.5 text-xs text-body">
                          {item}
                        </span>
                      ))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">MVP 구성</dt>
                    <dd>
                      <ul className="mt-1 space-y-1.5 leading-6 text-body">
                        {plan.mvp.map((line) => (
                          <li key={line} className="flex gap-2">
                            <span className="mt-[11px] h-1 w-1 shrink-0 rounded-full bg-muted" aria-hidden="true" />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    <span className={DIFFICULTY_CLASS[plan.difficulty]}>{DIFFICULTY_LABEL[plan.difficulty]}</span>
                    <span className="tabular-nums">첫 실행까지 ~{plan.setupMinutes}분</span>
                    <span>환경은 다음 화면에서 바꿀 수 있어요</span>
                  </div>
                </dl>

                {preferScratch ? (
                  <p className="mt-4 text-sm leading-6 text-body">이 목적에는 새로 만드는 길이 더 가벼울 수 있어요.</p>
                ) : null}

                <Link
                  href={scratchHref(goal)}
                  data-testid="choose-scratch"
                  className="ghost-btn mt-5 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-elevated px-4 text-sm font-medium text-ink sm:mt-auto"
                >
                  새로 만들기로 시작
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </section>
            ) : null}
          </div>

          <p className="mt-6 text-sm text-muted">
            전체 목록을 직접 둘러보고 싶다면{" "}
            <Link href="/store" className="inline-flex min-h-11 items-center text-body underline underline-offset-4">
              스토어
            </Link>
            로 가세요.
          </p>
        </>
      )}
    </main>
  );
}

function ExploreRepoCard({ project, rank, goal }: { project: ProjectCard; rank: number; goal: string }) {
  const href = repoGoalHref(project.id, goal);
  const parts = splitRepoName(project.id);
  const reason = project.useCaseKo ?? project.summaryKo[1] ?? project.headlineKo ?? project.summaryKo[0];
  if (!href) return null;
  return (
    <Link
      href={href}
      data-testid="explore-repo-card"
      className="store-card flex min-w-0 gap-3 rounded-[10px] border border-line bg-card p-4"
    >
      <div className="flex shrink-0 flex-col items-center gap-2">
        <CategoryIconTile category={categoryOfCard(project)} size="sm" />
        <span className="tabular-nums text-xs text-ash">{rank}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-baseline gap-1.5">
          <span className="truncate text-[15px] font-semibold tracking-tight text-ink">{parts?.name ?? project.title}</span>
          <span className="truncate text-xs text-muted">{parts?.owner}</span>
        </p>
        <p className="mt-1 line-clamp-2 text-sm leading-6 text-body">{reason}</p>
        {project.summaryAi ? <p className="mt-1 text-xs text-muted">AI 생성 요약</p> : null}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className={DIFFICULTY_CLASS[project.difficulty]}>{DIFFICULTY_LABEL[project.difficulty]}</span>
          {project.setupMinutes ? <span className="tabular-nums">설치 ~{project.setupMinutes}분</span> : null}
          {project.stars !== null ? <span className="tabular-nums">★ {formatStars(project.stars)}</span> : null}
        </div>
      </div>
      <ArrowRight className="mt-1 h-4 w-4 shrink-0 self-center text-ash" aria-hidden="true" />
    </Link>
  );
}
