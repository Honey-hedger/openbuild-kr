"use client";

import { ChevronDown, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { CategoryIconTile, categoryOfCard } from "@/components/category-icon";
import { BookmarkButton } from "@/components/bookmark-button";
import { CopyButton } from "@/components/copy-button";
import { TermNotes } from "@/components/term-notes";
import { RepoInterest } from "@/components/repo-interest";
import { OriginCrumb, StartGuideLink } from "@/components/goal-links";
import { formatDate, formatStars } from "@/lib/format";
import { llmRequestHeaders } from "@/lib/llm-headers";
import { githubHref } from "@/lib/repo-route";
import { GALLERY_CATEGORIES } from "@/lib/types";
import type { ProjectCard, RepoDetailResponse } from "@/lib/types";

export function RepoDetailView({
  fullName,
  catalog,
}: {
  fullName: string;
  catalog: ProjectCard | null;
}) {
  const [detail, setDetail] = useState<RepoDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const github = githubHref(fullName);
  const category = catalog ? categoryOfCard(catalog) : "all";
  const categoryLabel = GALLERY_CATEGORIES.find((item) => item.id === category)?.label ?? "스토어";
  const parts = fullName.split("/");
  const owner = parts[0] ?? "";
  const name = parts[1] ?? fullName;

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/repo-detail", {
        method: "POST",
        headers: llmRequestHeaders(),
        body: JSON.stringify({ fullName }),
      });
      const payload = (await response.json()) as RepoDetailResponse & { error?: string };
      if (!response.ok) {
        setDetail(null);
        setError(payload.error || "README를 가져오지 못했습니다.");
        return;
      }
      setDetail(payload);
      setError(null);
    } catch {
      setDetail(null);
      setError("네트워크 오류로 README를 가져오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [fullName]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const response = await fetch("/api/repo-detail", {
          method: "POST",
          headers: llmRequestHeaders(),
          body: JSON.stringify({ fullName }),
        });
        const payload = (await response.json()) as RepoDetailResponse & { error?: string };
        if (cancelled) return;
        if (!response.ok) {
          setDetail(null);
          setError(payload.error || "README를 가져오지 못했습니다.");
          return;
        }
        setDetail(payload);
        setError(null);
      } catch {
        if (!cancelled) {
          setDetail(null);
          setError("네트워크 오류로 README를 가져오지 못했습니다.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [fullName]);

  const stars = detail?.stars ?? catalog?.stars ?? null;
  const license = detail?.license ?? catalog?.license ?? null;
  const branch = detail?.defaultBranch ?? null;
  const headline = catalog?.headlineKo ?? detail?.headlineKo ?? detail?.description ?? fullName;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <nav className="text-sm text-muted" aria-label="경로">
        <OriginCrumb />
        <span className="px-2 text-muted">/</span>
        <span>{categoryLabel}</span>
        <span className="px-2 text-muted">/</span>
        <span className="text-body">
          {owner}/{name}
        </span>
      </nav>

      <header className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <CategoryIconTile category={category} />
          <div className="min-w-0">
            <h1 className="truncate text-[28px] font-semibold tracking-tight">{name}</h1>
            <p className="mt-1 text-sm text-muted">{owner}/</p>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-body">{headline}</p>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              {stars !== null ? <span className="tabular-nums">★ {formatStars(stars)}</span> : null}
              {license ? <span>{license}</span> : null}
              {branch ? <span>기본 브랜치 {branch}</span> : null}
              <RepoInterest fullName={fullName} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 sm:flex-nowrap">
          <BookmarkButton fullName={fullName} label={name} bordered />
          {github ? (
            <a
              className="ghost-btn inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-line px-4 text-sm sm:flex-none"
              href={github}
              target="_blank"
              rel="noreferrer"
            >
              GitHub
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          ) : null}
          <StartGuideLink
            fullName={fullName}
            className="cta-btn inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-cta px-4 text-sm font-medium text-cta-ink sm:w-auto"
          >
            단계별 시작 가이드 →
          </StartGuideLink>
        </div>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-6">
          {catalog ? (
            <section className="rounded-[10px] border border-line bg-card p-5">
              <h2 className="text-lg font-semibold">한눈에 보기</h2>
              <dl className="mt-4 space-y-4 text-sm leading-7">
                {catalog.useCaseKo ? (
                  <div>
                    <dt className="text-muted">쓰임</dt>
                    <dd className="mt-1 text-body">{catalog.useCaseKo}</dd>
                  </div>
                ) : null}
                {catalog.prosKo && catalog.prosKo !== catalog.useCaseKo ? (
                  <div>
                    <dt className="text-muted">좋은 점</dt>
                    <dd className="mt-1 text-body">{catalog.prosKo}</dd>
                  </div>
                ) : null}
                {catalog.watchoutKo ? (
                  <div>
                    <dt className="text-muted">주의</dt>
                    <dd className="mt-1 text-body">{catalog.watchoutKo}</dd>
                  </div>
                ) : null}
                {catalog.prerequisites.length > 0 ? (
                  <div>
                    <dt className="text-muted">준비물</dt>
                    <dd className="mt-2 flex flex-wrap gap-2">
                      {catalog.prerequisites.map((item) => (
                        <span key={item} className="rounded-full border border-line px-3 py-1 text-xs text-body">
                          {item}
                        </span>
                      ))}
                    </dd>
                    <dd>
                      <TermNotes texts={catalog.prerequisites} />
                    </dd>
                  </div>
                ) : null}
              </dl>
            </section>
          ) : null}

          <section className="rounded-[10px] border border-line bg-card p-5">
            <h2 className="text-lg font-semibold">실시간 GitHub README 분석</h2>
            {loading ? (
              <div className="mt-4 space-y-3" aria-hidden="true">
                <div className="h-4 w-2/3 rounded bg-elevated" />
                <div className="h-4 w-full rounded bg-elevated" />
                <div className="h-24 w-full rounded bg-elevated" />
              </div>
            ) : null}
            {error ? (
              <div className="mt-4">
                <p className="text-sm text-[#ff6161]" role="alert">
                  {error}
                </p>
                <button
                  type="button"
                  className="ghost-btn mt-3 inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm"
                  onClick={() => {
                    setLoading(true);
                    setError(null);
                    void load();
                  }}
                >
                  다시 시도
                </button>
              </div>
            ) : null}
            {detail ? (
              <div className="mt-4 space-y-5">
                {detail.parsed.requirements.length > 0 ? (
                  <div>
                    <h3 className="text-sm font-medium">감지된 준비물</h3>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {detail.parsed.requirements.map((item) => (
                        <li key={item} className="rounded-full border border-line px-3 py-1 text-xs">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {detail.parsed.commands.length > 0 ? (
                  <div>
                    <h3 className="text-sm font-medium">감지된 설치 명령</h3>
                    <ul className="mt-2 space-y-2">
                      {detail.parsed.commands.map((command) => (
                        <li
                          key={command}
                          className="flex flex-col gap-2 rounded-lg border border-line bg-elevated p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <code className="min-w-0 overflow-x-auto text-xs leading-5 text-body">{command}</code>
                          <CopyButton text={command} label="복사" />
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <div>
                  <h3 className="text-sm font-medium">README 발췌</h3>
                  {detail.parsed.excerpt && !/[가-힣]/.test(detail.parsed.excerpt) ? (
                    <>
                      <p className="mt-2 text-sm leading-6 text-muted">
                        이 저장소의 설명서(README)는 한국어가 아니에요. 아래 요약 프롬프트를 쓰던 AI에 붙여 넣으면 한국어로 볼 수
                        있어요.
                      </p>
                      <details className="group mt-2 rounded-lg border border-line" data-testid="readme-original">
                        <summary className="flex min-h-11 cursor-pointer items-center justify-between px-4 text-sm text-body">
        원문 보기
        <ChevronDown className="h-4 w-4 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
                        <p className="whitespace-pre-wrap break-words border-t border-line px-4 py-3 text-sm leading-7 text-muted">
                          {detail.parsed.excerpt}
                        </p>
                      </details>
                    </>
                  ) : (
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-muted">
                      {detail.parsed.excerpt || "README 본문을 가져오지 못했습니다. GitHub 링크에서 확인하세요."}
                    </p>
                  )}
                </div>
                {detail.aiSummary ? (
                  <div className="rounded-lg border border-line p-4">
                    <h3 className="text-sm font-semibold">내 AI 한국어 요약</h3>
                    <p className="mt-1 text-xs text-muted">AI 생성 요약</p>
                    <ul className="mt-2 space-y-1 text-sm leading-6 text-body">
                      {detail.aiSummary.featuresKo.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                    <p className="mt-3 text-sm leading-6 text-body">{detail.aiSummary.difficultyReasonKo}</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-body">
                      {detail.aiSummary.checklistKo.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div>
                    <h3 className="text-sm font-semibold">내 AI에 이 README 요약시키기</h3>
                    <p className="mt-2 text-sm leading-6 text-muted">
                      키가 없어도 아래 프롬프트를 복사해 쓰던 AI에 붙여 넣을 수 있습니다.
                    </p>
                    <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-elevated p-3 font-sans text-xs leading-5 text-body">
                      {detail.summaryPrompt}
                    </pre>
                    <div className="mt-3">
                      <CopyButton text={detail.summaryPrompt} label="요약 프롬프트 복사" />
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </section>
        </div>

        <aside className="h-fit rounded-[10px] border border-line bg-card p-5">
          <h2 className="text-sm font-semibold">빠른 정보</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-xs text-muted">스타</dt>
              <dd className="mt-1 tabular-nums">{stars !== null ? formatStars(stars) : "확인 중"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">라이선스</dt>
              <dd className="mt-1">{license ?? "확인 필요"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">언어</dt>
              <dd className="mt-1">{detail?.language ?? catalog?.language ?? "확인 중"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">최근 업데이트</dt>
              <dd className="mt-1">{formatDate(detail?.pushedAt ?? catalog?.updatedAt ?? null) ?? "날짜 없음"}</dd>
            </div>
            {catalog?.setupMinutes ? (
              <div>
                <dt className="text-xs text-muted">준비 시간</dt>
                <dd className="mt-1 tabular-nums">~{catalog.setupMinutes}분</dd>
              </div>
            ) : null}
          </dl>
          <StartGuideLink
            fullName={fullName}
            className="ghost-btn mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-line-strong bg-elevated px-4 text-sm font-medium text-ink"
          >
            단계별 시작 가이드 →
          </StartGuideLink>
        </aside>
      </div>
    </main>
  );
}
