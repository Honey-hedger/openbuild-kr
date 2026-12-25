"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, GitFork, Search, Sparkles } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CategoryIconTile, categoryOfCard } from "@/components/category-icon";
import { classifyQuery } from "@/lib/classify";
import { exploreHref, exploreReposHref, repoGoalHref, scratchHref } from "@/lib/flow";
import { formatStars } from "@/lib/format";
import { filterGallery, searchStore } from "@/lib/gallery";
import { llmRequestHeaders } from "@/lib/llm-headers";
import { splitRepoName } from "@/lib/repo-route";
import { cleanGoal, inferScratchEnv } from "@/lib/scratch-plan";
import { USAGE_LABEL, usageOf } from "@/lib/usage";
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

function localMatches(goal: string): ProjectCard[] {
  if (goal.length < 2) return [];
  return searchStore({ query: goal, category: "all", difficulty: "all", sort: "popular" });
}

function localTopThree(goal: string): ProjectCard[] {
  if (goal.length < 2) return [];
  if (!classifyQuery(goal).matched) return localMatches(goal).slice(0, 3);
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

/** Editable goal line shared by both step-2 screens. Submitting returns to the two-choice screen. */
function GoalBar({ goal }: { goal: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState(goal);
  const ready = draft.trim().length >= 2 && draft.trim() !== goal;
  return (
    <form
      action="/explore"
      method="get"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim().length < 2) return;
        router.push(exploreHref(draft));
      }}
    >
      <label htmlFor="explore-goal" className="sr-only">
        만들고 싶은 것
      </label>
      <div className="flex min-h-12 items-center gap-3 rounded-[10px] border border-line bg-elevated pl-4 pr-1.5 focus-within:border-line-strong">
        <Search className="h-4 w-4 shrink-0 text-ash" aria-hidden="true" />
        <input
          id="explore-goal"
          name="q"
          data-testid="explore-goal"
          className="h-12 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ash"
          value={draft}
          maxLength={400}
          autoComplete="off"
          enterKeyHint="search"
          placeholder="만들고 싶은 것을 적어 주세요"
          onChange={(event) => setDraft(event.target.value)}
        />
        {ready ? (
          <button
            type="submit"
            className="ghost-btn inline-flex min-h-11 shrink-0 items-center rounded-lg border border-line px-3 text-sm text-ink"
          >
            다시 찾기
          </button>
        ) : null}
      </div>
    </form>
  );
}

function EmptyGoal() {
  return (
    <section className="mt-10">
      <h1 className="text-[24px] font-semibold tracking-tight sm:text-[28px]">무엇을 만들지 먼저 적어 주세요</h1>
      <p className="mt-2 text-sm leading-7 text-muted">두 글자 이상 적으면 시작하는 길을 골라 드려요.</p>
    </section>
  );
}

/* ---------- /explore?q= : two choices only ---------- */

export function ExploreChoice() {
  const params = useSearchParams();
  const goal = cleanGoal(params.get("q"));
  return <ExploreChoiceBody key={goal} goal={goal} />;
}

function ExploreChoiceBody({ goal }: { goal: string }) {
  const hasGoal = goal.length >= 2;
  const related = useMemo(() => localMatches(goal).length, [goal]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
      <GoalBar goal={goal} />
      {!hasGoal ? (
        <EmptyGoal />
      ) : (
        <>
          <h1 className="mt-10 text-[24px] font-semibold tracking-tight sm:text-[28px]">어떻게 만들까요?</h1>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <ChoiceCard
              testId="choose-repos"
              href={exploreReposHref(goal)}
              icon={<GitFork className="h-[18px] w-[18px]" aria-hidden="true" />}
              title="이미 있는 오픈소스 써서 만들기"
              criterion="비슷한 도구가 이미 있어요. 빠르게 세팅합니다."
              meta={related > 0 ? `관련 오픈소스 ${related}개` : null}
            />
            <ChoiceCard
              testId="choose-scratch"
              href={scratchHref(goal)}
              icon={<Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />}
              title="AI로 처음부터 새로 만들기"
              criterion="내 조건에 맞게 처음부터 설계합니다."
              meta={null}
            />
          </div>
        </>
      )}
    </main>
  );
}

function ChoiceCard({
  testId,
  href,
  icon,
  title,
  criterion,
  meta,
}: {
  testId: string;
  href: string;
  icon: React.ReactNode;
  title: string;
  criterion: string;
  meta: string | null;
}) {
  return (
    <Link
      href={href}
      data-testid={testId}
      className="store-card flex min-h-40 flex-col rounded-[10px] border border-line bg-card p-5"
    >
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[rgba(255,255,255,0.08)] text-[#d3d3d4]">
        {icon}
      </span>
      <span className="mt-4 text-[17px] font-semibold leading-snug tracking-tight text-ink">{title}</span>
      <span className="mt-1.5 text-sm leading-6 text-muted">{criterion}</span>
      <span className="mt-auto flex items-center justify-between gap-3 pt-5 text-xs text-ash">
        <span className="tabular-nums">{meta}</span>
        <ArrowRight className="h-4 w-4 text-muted" aria-hidden="true" />
      </span>
    </Link>
  );
}

/* ---------- /explore/repos?q= : open-source Top 3 ---------- */

export function ExploreRepos() {
  const params = useSearchParams();
  const goal = cleanGoal(params.get("q"));
  return <ExploreReposBody key={goal} goal={goal} />;
}

function ExploreReposBody({ goal }: { goal: string }) {
  const [result, setResult] = useState<RecommendResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasGoal = goal.length >= 2;
  const local = useMemo(() => localTopThree(goal), [goal]);
  const loading = hasGoal && !result && !error;
  const repos = result ? result.repos.slice(0, 3) : local;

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

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
      <Link
        href={exploreHref(goal)}
        data-testid="back-to-choice"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        두 갈래로
      </Link>
      <div className="mt-2">
        <GoalBar goal={goal} />
      </div>
      {!hasGoal ? (
        <EmptyGoal />
      ) : (
        <>
          <h1 className="mt-8 text-[24px] font-semibold tracking-tight sm:text-[28px]">이 오픈소스로 시작해 보세요</h1>
          <p className="mt-2 min-h-5 text-xs leading-5 text-muted" role="status">
            {loading
              ? "기본 목록에서 먼저 골랐어요. 최신 후보를 확인하는 중…"
              : error
                ? `${error} 기본 목록으로 보여 드려요.`
                : result?.notice}
          </p>
          {repos.length > 0 ? (
            <ol className="mt-4 space-y-2">
              {repos.map((project, index) => (
                <li key={project.id}>
                  <RepoRow project={project} rank={index + 1} goal={goal} />
                </li>
              ))}
            </ol>
          ) : loading ? (
            <div className="mt-4 space-y-2" aria-hidden="true">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-[110px] rounded-[10px] border border-line bg-card" />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-[10px] border border-line bg-card p-5">
              <p className="text-sm text-body">딱 맞는 오픈소스를 찾지 못했어요.</p>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <Link
                  href={scratchHref(goal)}
                  className="ghost-btn inline-flex min-h-11 items-center justify-center rounded-lg border border-line px-4 text-sm"
                >
                  AI로 처음부터 만들기
                </Link>
                <Link
                  href="/store"
                  className="ghost-btn inline-flex min-h-11 items-center justify-center rounded-lg border border-line px-4 text-sm"
                >
                  스토어 둘러보기
                </Link>
              </div>
            </div>
          )}
          {repos.length > 0 && result?.preferScratch ? (
            <div className="mt-3">
              <ChoiceCard
                testId="scratch-alternative"
                href={scratchHref(goal)}
                icon={<Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />}
                title="AI로 처음부터 새로 만들기"
                criterion="위 도구가 맞지 않으면, 내 조건에 맞게 처음부터 설계합니다."
                meta={null}
              />
            </div>
          ) : null}
        </>
      )}
    </main>
  );
}

function RepoRow({ project, rank, goal }: { project: ProjectCard; rank: number; goal: string }) {
  const href = repoGoalHref(project.id, goal);
  const parts = splitRepoName(project.id);
  const usage = usageOf(project);
  const reason = project.useCaseKo ?? project.summaryKo[1] ?? project.headlineKo ?? project.summaryKo[0];
  if (!href) return null;
  return (
    <Link
      href={href}
      data-testid="explore-repo-card"
      className="store-card flex min-w-0 items-center gap-3 rounded-[10px] border border-line bg-card p-4"
    >
      <div className="flex shrink-0 flex-col items-center gap-1.5 self-start">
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
          {usage ? <span>{USAGE_LABEL[usage]}</span> : null}
          {project.setupMinutes ? <span className="tabular-nums">설치 ~{project.setupMinutes}분</span> : null}
          {project.stars !== null ? <span className="tabular-nums">★ {formatStars(project.stars)}</span> : null}
        </div>
      </div>
      <ArrowRight className="h-4 w-4 shrink-0 text-ash" aria-hidden="true" />
    </Link>
  );
}
