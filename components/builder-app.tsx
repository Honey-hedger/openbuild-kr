"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { ConnectModal } from "@/components/connect-modal";
import { ErrorLab } from "@/components/error-lab";
import { GuidePanel } from "@/components/guide-panel";
import { ProjectCardView } from "@/components/project-card";
import { RepoDrawer } from "@/components/repo-drawer";
import { EXAMPLES } from "@/lib/examples";
import { filterGallery, galleryCategoryOf } from "@/lib/gallery";
import { clearAllUserState, getLlmServerSnapshot, getLlmSnapshot, readLlm, subscribeLlm } from "@/lib/storage";
import {
  EXPERIENCE_LABEL,
  GALLERY_CATEGORIES,
  GALLERY_DIFFICULTIES,
  LLM_PROVIDER_LABEL,
  OPS_LABEL,
  SORT_OPTIONS,
  WHERE_LABEL,
  type Experience,
  type GalleryCategory,
  type GalleryDifficulty,
  type Ops,
  type ProjectCard,
  type RecommendResponse,
  type SortOption,
  type Where,
} from "@/lib/types";

const WHERE_PILLS: Where[] = ["web", "pc", "server"];
const EXPERIENCE_PILLS: Experience[] = ["none", "basic", "dev"];
const OPS_PILLS: Ops[] = ["free-local", "free-deploy"];

export function BuilderApp() {
  const [query, setQuery] = useState("");
  const [where, setWhere] = useState<Where>("pc");
  const [experience, setExperience] = useState<Experience>("none");
  const [ops, setOps] = useState<Ops>("free-local");
  const [category, setCategory] = useState<GalleryCategory>("all");
  const [difficulty, setDifficulty] = useState<GalleryDifficulty>("all");
  const [sort, setSort] = useState<SortOption>("popular");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendResponse | null>(null);
  const [detail, setDetail] = useState<ProjectCard | null>(null);
  const [guide, setGuide] = useState<ProjectCard | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [wiped, setWiped] = useState(false);
  const closeConnect = useCallback(() => setConnectOpen(false), []);
  const provider = useSyncExternalStore(subscribeLlm, getLlmSnapshot, getLlmServerSnapshot);

  const gallery = useMemo(
    () => filterGallery({ query, category, difficulty, sort, where, experience, ops }),
    [query, category, difficulty, sort, where, experience, ops],
  );

  const visibleCards = result
    ? [
        ...result.repos.filter((card) => {
          const categoryOk = category === "all" || galleryCategoryOf(card.categories ?? []) === category;
          const difficultyOk = difficulty === "all" || card.difficulty === difficulty;
          return categoryOk && difficultyOk;
        }),
        result.scratch,
      ]
    : gallery;

  async function findRepos(nextQuery = query) {
    const trimmed = nextQuery.trim();
    if (trimmed.length < 2) return;
    setQuery(trimmed);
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
        body: JSON.stringify({ query: trimmed, where, experience, ops }),
      });
      const payload = (await response.json()) as RecommendResponse & { error?: string };
      if (!response.ok) {
        setError(payload.error || "추천을 만들지 못했습니다.");
        return;
      }
      setResult(payload);
      document.getElementById("gallery")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch {
      setError("네트워크 오류로 추천을 가져오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  function resetAll() {
    setQuery("");
    setWhere("pc");
    setExperience("none");
    setOps("free-local");
    setCategory("all");
    setDifficulty("all");
    setSort("popular");
    setResult(null);
    setError(null);
    setDetail(null);
    setGuide(null);
  }

  const connectLabel = provider ? `${LLM_PROVIDER_LABEL[provider]} 연결됨` : "AI 연결";
  const contextQuery = query.trim() || "오픈소스 시작하기";

  return (
    <div className="min-h-full bg-paper text-ink">
      <a className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-card focus:px-3 focus:py-2" href="#main">
        본문으로
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <a href="#main" className="text-[17px] font-semibold tracking-tight">
            openbuild.kr
          </a>
          <nav className="hidden items-center gap-1 md:flex" aria-label="주요 구역">
            <a className="rounded-full px-3 py-2 text-sm text-muted hover:bg-paper hover:text-ink" href="#gallery">
              탐색 갤러리
            </a>
            <a className="rounded-full px-3 py-2 text-sm text-muted hover:bg-paper hover:text-ink" href="#recommend">
              AI 맞춤 추천
            </a>
            <a className="rounded-full px-3 py-2 text-sm text-muted hover:bg-paper hover:text-ink" href="#error-119">
              에러 119
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="min-h-10 rounded-full border border-line bg-card px-3 text-xs sm:text-sm"
              onClick={() => setConnectOpen(true)}
            >
              {connectLabel}
            </button>
            <button type="button" className="min-h-10 rounded-full border border-line px-3 text-xs sm:text-sm" onClick={resetAll}>
              초기화
            </button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-4 pb-3 tab-scroll md:hidden" aria-label="주요 구역">
          <a className="shrink-0 rounded-full border border-line px-3 py-2 text-sm" href="#gallery">
            탐색 갤러리
          </a>
          <a className="shrink-0 rounded-full border border-line px-3 py-2 text-sm" href="#recommend">
            AI 맞춤 추천
          </a>
          <a className="shrink-0 rounded-full border border-line px-3 py-2 text-sm" href="#error-119">
            에러 119
          </a>
        </nav>
      </header>

      <main id="main" className="mx-auto max-w-6xl overflow-x-hidden px-4 py-6 sm:py-8">
        <section id="recommend" className="scroll-mt-28">
          <p className="text-sm font-medium text-accent">로그인 없이, 바로 찾기</p>
          <h1 className="mt-2 max-w-3xl text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            어떤 도구를 찾거나 만들고 싶으신가요?
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-muted">
            한국어로 한 줄만 적으면 검증된 오픈소스와 실시간 GitHub 결과를 같이 고릅니다. 아래 갤러리는 입력 전부터
            둘러볼 수 있습니다.
          </p>
          <form
            className="mt-5"
            onSubmit={(event) => {
              event.preventDefault();
              void findRepos();
            }}
          >
            <label className="block" htmlFor="goal">
              <span className="sr-only">찾거나 만들고 싶은 것</span>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="goal"
                  data-testid="goal-input"
                  className="h-14 w-full rounded-2xl border border-line bg-card px-5 text-base outline-none focus:border-ink"
                  value={query}
                  maxLength={400}
                  placeholder="어떤 도구를 찾거나 만들고 싶으신가요?"
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setResult(null);
                  }}
                />
                <button
                  type="submit"
                  data-testid="find-repos"
                  className="h-14 shrink-0 rounded-2xl bg-ink px-6 text-sm text-white disabled:opacity-40"
                  disabled={query.trim().length < 2 || loading}
                >
                  {loading ? "찾는 중…" : "바로 찾기"}
                </button>
              </div>
            </label>
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <button
                key={example.label}
                type="button"
                className="min-h-11 rounded-full border border-line bg-card px-4 text-sm hover:border-ink/30"
                onClick={() => {
                  setQuery(example.query);
                  void findRepos(example.query);
                }}
              >
                {example.label}
              </button>
            ))}
          </div>

          <div className="mt-6 space-y-3">
            <FilterRow
              label="실행 환경"
              options={WHERE_PILLS.map((id) => ({ id, label: WHERE_LABEL[id] }))}
              value={where}
              onChange={setWhere}
            />
            <FilterRow
              label="코딩 경험"
              options={EXPERIENCE_PILLS.map((id) => ({ id, label: EXPERIENCE_LABEL[id] }))}
              value={experience}
              onChange={setExperience}
            />
            <FilterRow
              label="운영 방식"
              options={OPS_PILLS.map((id) => ({ id, label: OPS_LABEL[id] }))}
              value={ops}
              onChange={setOps}
            />
            <FilterRow
              label="정렬"
              options={SORT_OPTIONS.map((item) => ({ id: item.id, label: item.label }))}
              value={sort}
              onChange={setSort}
            />
          </div>
          {error ? (
            <p className="mt-4 text-sm text-hard" role="alert">
              {error}
            </p>
          ) : null}
          {result ? (
            <p className="mt-4 text-sm leading-6 text-muted" role="status">
              {result.notice}
            </p>
          ) : (
            <p className="mt-4 text-sm text-muted">입력하는 동안 아래 목록이 바로 다시 정렬됩니다.</p>
          )}
        </section>

        <section id="gallery" className="mt-8 scroll-mt-28">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">{result ? "추천 결과" : "탐색 갤러리"}</h2>
              <p className="mt-2 text-sm text-muted">
                {result ? "조건과 검색어에 맞춰 고른 저장소입니다." : `검증된 공개 저장소 ${gallery.length}개를 바로 볼 수 있습니다.`}
              </p>
            </div>
          </div>
          <div className="mt-5 flex gap-2 overflow-x-auto pb-1 tab-scroll" role="tablist" aria-label="카테고리">
            {GALLERY_CATEGORIES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={category === item.id}
                className={`h-10 shrink-0 rounded-full px-4 text-sm ${
                  category === item.id ? "bg-ink text-white" : "border border-line bg-card"
                }`}
                onClick={() => setCategory(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {GALLERY_DIFFICULTIES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`h-10 rounded-full px-4 text-sm ${
                  difficulty === item.id ? "border border-ink bg-ink text-white" : "border border-line bg-card"
                }`}
                aria-pressed={difficulty === item.id}
                onClick={() => setDifficulty(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visibleCards.map((project) => (
              <ProjectCardView
                key={project.id}
                project={project}
                emphasized={Boolean(result?.preferScratch && project.kind === "scratch")}
                onDetail={setDetail}
                onGuide={setGuide}
              />
            ))}
          </div>
        </section>

        <div className="mt-12">
          <ErrorLab context={{ query: contextQuery, where, experience, ops }} />
        </div>
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs leading-5 text-muted">
        <p>
          키는 기본으로 이 탭에만 남고, 탭을 닫으면 지워집니다. &quot;이 브라우저에 기억&quot;을 켠 경우에만 브라우저에
          남습니다. GitHub 검색과 README 조회는 서버에서 하고, 없거나 한도에 걸리면 기본 목록을 씁니다.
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
      <RepoDrawer
        project={detail}
        onClose={() => setDetail(null)}
        onGuide={(project) => {
          setDetail(null);
          setGuide(project);
        }}
      />
      {guide ? (
        <GuidePanel
          project={guide}
          context={{ query: contextQuery, where, experience, ops }}
          onClose={() => setGuide(null)}
        />
      ) : null}
    </div>
  );
}

function FilterRow<T extends string>({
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
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <p className="w-20 shrink-0 text-xs font-medium text-muted">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              className={`min-h-10 rounded-full border px-3 text-sm ${
                selected ? "border-ink bg-ink text-white" : "border-line bg-card hover:border-ink/30"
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
