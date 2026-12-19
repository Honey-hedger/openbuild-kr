"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { ConnectModal } from "@/components/connect-modal";
import { ErrorLab } from "@/components/error-lab";
import { GuidePanel } from "@/components/guide-panel";
import { ProjectCardView } from "@/components/project-card";
import { RepoDrawer } from "@/components/repo-drawer";
import { EXAMPLES } from "@/lib/examples";
import { filterGallery, GALLERY_CARDS, galleryCategoryOf } from "@/lib/gallery";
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
const SECTION_LINKS = [
  { href: "#gallery", label: "탐색 갤러리" },
  { href: "#recommend", label: "AI 맞춤 추천" },
  { href: "#error-119", label: "에러 119" },
] as const;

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
  const closeDetail = useCallback(() => setDetail(null), []);
  const closeGuide = useCallback(() => setGuide(null), []);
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
      document
        .getElementById("gallery")
        ?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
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
  const repoCount = visibleCards.filter((card) => card.kind === "repo").length;
  const filtersActive = category !== "all" || difficulty !== "all";

  function resetGalleryFilters() {
    setCategory("all");
    setDifficulty("all");
  }

  function focusSearch() {
    const input = document.getElementById("goal");
    if (!(input instanceof HTMLInputElement)) return;
    input.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
    input.focus({ preventScroll: true });
  }

  return (
    <div className="min-h-full bg-paper text-ink">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2 focus:text-sm"
        href="#main"
      >
        본문으로
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-card pt-[env(safe-area-inset-top,0px)]">
        <div className="safe-x mx-auto flex h-16 max-w-6xl items-center justify-between gap-3">
          <a href="#main" className="-mx-1 inline-flex min-h-11 items-center px-1 text-[17px] font-semibold tracking-tight">
            openbuild.kr
          </a>
          <nav className="hidden items-center gap-1 md:flex" aria-label="주요 구역">
            {SECTION_LINKS.map((link) => (
              <a
                key={link.href}
                className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm text-muted transition-colors hover:bg-paper hover:text-ink"
                href={link.href}
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-card px-3 text-sm whitespace-nowrap transition-colors hover:border-ink/30 active:bg-paper"
              onClick={() => setConnectOpen(true)}
            >
              {provider ? <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-good" /> : null}
              {connectLabel}
            </button>
            <button
              type="button"
              className="min-h-11 rounded-lg px-3 text-sm whitespace-nowrap text-muted transition-colors hover:bg-paper hover:text-ink active:bg-paper"
              onClick={resetAll}
            >
              초기화
            </button>
          </div>
        </div>
      </header>
      <nav className="safe-x tab-scroll flex gap-1 overflow-x-auto border-b border-line bg-card md:hidden" aria-label="주요 구역">
        {SECTION_LINKS.map((link) => (
          <a
            key={link.href}
            className="inline-flex min-h-11 shrink-0 items-center px-3 text-sm whitespace-nowrap text-muted active:text-ink"
            href={link.href}
          >
            {link.label}
          </a>
        ))}
      </nav>

      <main id="main" className="safe-x mx-auto max-w-6xl overflow-x-clip pt-8 pb-10 sm:pt-12">
        <section id="recommend" className="scroll-mt-20" aria-labelledby="recommend-title">
          <h1
            id="recommend-title"
            className="max-w-3xl text-[28px] leading-[1.3] font-semibold tracking-tight sm:text-[40px] sm:leading-[1.25]"
          >
            어떤 도구를 찾거나 만들고 싶으신가요?
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-7 text-muted sm:text-base">
            로그인 없이 한국어로 한 줄만 적으면 검증된 오픈소스와 실시간 GitHub 결과를 같이 고릅니다. 아래 갤러리는
            입력 전부터 둘러볼 수 있습니다.
          </p>
          <form
            className="mt-6"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              void findRepos();
            }}
          >
            <label className="sr-only" htmlFor="goal">
              찾거나 만들고 싶은 것
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="goal"
                data-testid="goal-input"
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                className="h-14 w-full min-w-0 rounded-xl border border-line bg-card px-4 text-base outline-none placeholder:text-muted/70 focus:border-accent focus:ring-3 focus:ring-accent/15 sm:px-5"
                value={query}
                maxLength={400}
                placeholder="예: PDF 표를 뽑아 엑셀로 저장하고 싶어요"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setResult(null);
                }}
              />
              <button
                type="submit"
                data-testid="find-repos"
                className="h-14 shrink-0 rounded-xl bg-ink px-7 text-[15px] font-medium text-white transition-colors hover:bg-ink/85 active:bg-ink/75 disabled:bg-ink/25"
                disabled={query.trim().length < 2 || loading}
              >
                {loading ? "찾는 중…" : "바로 찾기"}
              </button>
            </div>
          </form>
          <div className="-mx-4 mt-3 sm:mx-0">
            <div className="tab-scroll flex gap-2 overflow-x-auto px-4 sm:flex-wrap sm:px-0" role="group" aria-label="예시 검색어">
              {EXAMPLES.map((example) => (
                <button
                  key={example.label}
                  type="button"
                  className="min-h-11 shrink-0 rounded-full border border-line bg-card px-4 text-sm whitespace-nowrap transition-colors hover:border-ink/30 active:bg-paper"
                  onClick={() => {
                    setQuery(example.query);
                    void findRepos(example.query);
                  }}
                >
                  {example.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 divide-y divide-line rounded-xl border border-line bg-card">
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
          </div>
          {error ? (
            <p className="mt-4 text-sm leading-6 text-hard" role="alert">
              {error}
            </p>
          ) : null}
          {result ? (
            <p className="mt-4 text-sm leading-6 text-muted" role="status">
              {result.notice}
            </p>
          ) : (
            <p className="mt-4 text-sm leading-6 text-muted">입력하는 동안 아래 목록이 바로 다시 정렬됩니다.</p>
          )}
        </section>

        <section id="gallery" className="mt-12 scroll-mt-20" aria-labelledby="gallery-title">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="gallery-title" className="text-2xl leading-[1.35] font-semibold tracking-tight">
              {result ? "추천 결과" : "탐색 갤러리"}
            </h2>
            <p className="text-sm text-muted tabular-nums" aria-live="polite">
              {result
                ? `저장소 ${repoCount}개와 새로 만들기 1개`
                : filtersActive
                  ? `전체 ${GALLERY_CARDS.length}개 중 ${gallery.length}개`
                  : `검증된 공개 저장소 ${gallery.length}개`}
            </p>
          </div>

          <div className="mt-4 border-b border-line">
            <div className="-mx-4 sm:mx-0">
              <div className="tab-scroll flex gap-1 overflow-x-auto px-4 sm:px-0" role="tablist" aria-label="카테고리">
                {GALLERY_CATEGORIES.map((item) => {
                  const selected = category === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      className={`-mb-px min-h-11 shrink-0 border-b-2 px-3 text-sm whitespace-nowrap transition-colors ${
                        selected
                          ? "border-ink font-medium text-ink"
                          : "border-transparent text-muted hover:text-ink"
                      }`}
                      onClick={() => setCategory(item.id)}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-0.5 sm:gap-1" role="group" aria-label="난이도">
              {GALLERY_DIFFICULTIES.map((item) => {
                const selected = difficulty === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`min-h-11 min-w-11 shrink-0 rounded-full px-3 text-sm whitespace-nowrap transition-colors sm:px-4 ${
                      selected ? "bg-ink text-white" : "text-muted hover:bg-card hover:text-ink active:bg-card"
                    }`}
                    aria-pressed={selected}
                    onClick={() => setDifficulty(item.id)}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            {result ? null : (
              <label className="flex shrink-0 items-center gap-2 text-sm text-muted">
                <span className="sr-only sm:not-sr-only">정렬</span>
                <select
                  aria-label="정렬"
                  className="min-h-11 rounded-lg border border-line bg-card pr-2 pl-3 text-ink"
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortOption)}
                >
                  {SORT_OPTIONS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {result && repoCount === 0 ? (
            <p className="mt-4 text-sm leading-6 text-muted">
              이 카테고리·난이도에 맞는 추천 저장소가 없어 새로 만드는 길만 보여 드립니다.
            </p>
          ) : null}

          {visibleCards.length === 0 ? (
            <div className="mt-5 rounded-xl border border-line bg-card px-5 py-10 text-center sm:py-14" data-testid="gallery-empty">
              <p className="text-base font-semibold">조건에 맞는 저장소가 없어요</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                카테고리나 난이도를 넓혀 보거나, 만들고 싶은 것을 적어 새로 만드는 길을 받아 보세요.
              </p>
              <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
                <button
                  type="button"
                  className="min-h-11 rounded-lg bg-ink px-5 text-sm font-medium text-white transition-colors hover:bg-ink/85 active:bg-ink/75"
                  onClick={resetGalleryFilters}
                >
                  필터 초기화
                </button>
                <button
                  type="button"
                  className="min-h-11 rounded-lg border border-line bg-card px-5 text-sm transition-colors hover:border-ink/30 active:bg-paper"
                  onClick={() => {
                    if (query.trim().length >= 2) void findRepos();
                    else focusSearch();
                  }}
                >
                  {query.trim().length >= 2 ? "새로 만들기 길 보기" : "검색어 입력하기"}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
          )}
        </section>

        <div className="mt-16">
          <ErrorLab context={{ query: contextQuery, where, experience, ops }} />
        </div>
      </main>

      <footer className="safe-x safe-bottom border-t border-line">
        <div className="mx-auto max-w-6xl pt-6 pb-4">
          <p className="max-w-2xl text-xs leading-5 text-muted">
            키는 기본으로 이 탭에만 남고, 탭을 닫으면 지워집니다. &quot;이 브라우저에 기억&quot;을 켠 경우에만 브라우저에
            남습니다. GitHub 검색과 README 조회는 서버에서 하고, 없거나 한도에 걸리면 기본 목록을 씁니다.
          </p>
          <button
            type="button"
            data-testid="wipe-user-data"
            className="mt-3 min-h-11 rounded-lg border border-line bg-card px-4 text-sm text-ink transition-colors hover:border-hard/40 hover:text-hard active:bg-paper"
            onClick={() => {
              clearAllUserState();
              setWiped(true);
            }}
          >
            내 키·기록 전부 지우기
          </button>
          {wiped ? (
            <p className="mt-2 text-xs text-muted" role="status">
              이 브라우저의 키와 기록을 모두 지웠습니다.
            </p>
          ) : null}
        </div>
      </footer>

      <ConnectModal open={connectOpen} savedProvider={provider} onClose={closeConnect} />
      <RepoDrawer
        project={detail}
        onClose={closeDetail}
        onGuide={(project) => {
          setDetail(null);
          setGuide(project);
        }}
      />
      {guide ? (
        <GuidePanel
          project={guide}
          context={{ query: contextQuery, where, experience, ops }}
          onClose={closeGuide}
        />
      ) : null}
    </div>
  );
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
    <div className="flex items-center gap-3 py-1.5 pl-4">
      <p className="w-16 shrink-0 text-[13px] font-medium text-muted">{label}</p>
      <div className="tab-scroll flex min-w-0 flex-1 gap-1 overflow-x-auto pr-4" role="group" aria-label={label}>
        {options.map((option) => {
          const selected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              className={`min-h-11 shrink-0 rounded-full px-4 text-sm whitespace-nowrap transition-colors ${
                selected ? "bg-ink text-white" : "text-ink hover:bg-paper active:bg-paper"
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
