"use client";

import { formatDate, formatRelativeUpdated, formatStars, languageColor } from "@/lib/format";
import { DIFFICULTY_LABEL, type ProjectCard } from "@/lib/types";

export const difficultyClass = {
  beginner: "bg-good/10 text-good",
  intermediate: "bg-warn/10 text-warn",
  advanced: "bg-hard/10 text-hard",
} as const;

export function DifficultyBadge({ difficulty }: { difficulty: ProjectCard["difficulty"] }) {
  return (
    <span
      className={`inline-flex h-6 shrink-0 items-center rounded-md px-2 text-xs font-medium whitespace-nowrap ${difficultyClass[difficulty]}`}
    >
      {DIFFICULTY_LABEL[difficulty]}
    </span>
  );
}

/** owner/repo 형태면 소유자는 옅게, 저장소 이름은 진하게 보여 줍니다. */
export function RepoTitle({ title, kind }: { title: string; kind: ProjectCard["kind"] }) {
  const slash = kind === "repo" ? title.indexOf("/") : -1;
  if (slash <= 0) return <>{title}</>;
  return (
    <>
      <span className="font-normal text-muted">{title.slice(0, slash + 1)}</span>
      {title.slice(slash + 1)}
    </>
  );
}

export function ProjectCardView({
  project,
  emphasized,
  onDetail,
  onGuide,
}: {
  project: ProjectCard;
  emphasized?: boolean;
  onDetail: (project: ProjectCard) => void;
  onGuide: (project: ProjectCard) => void;
}) {
  const scratch = project.kind === "scratch";
  const headline = project.headlineKo ?? project.summaryKo[0];
  const updatedLabel =
    typeof window === "undefined"
      ? formatDate(project.updatedAt)
      : (formatRelativeUpdated(project.updatedAt, new Date()) ?? formatDate(project.updatedAt));

  return (
    <article
      data-testid={scratch ? "scratch-card" : "repo-card"}
      className={`flex h-full min-w-0 flex-col rounded-xl border bg-card p-5 shadow-[0_1px_0_rgba(17,19,24,0.03)] transition-colors ${
        scratch
          ? emphasized
            ? "border-dashed border-accent"
            : "border-dashed border-ink/25"
          : "border-line hover:border-ink/20"
      }`}
    >
      {/* ① 이름 + 난이도 */}
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate text-base leading-6 font-semibold tracking-tight" title={project.title}>
          <RepoTitle title={project.title} kind={project.kind} />
        </h3>
        <DifficultyBadge difficulty={project.difficulty} />
      </div>

      {/* ② 한국어 한 줄 소개 */}
      <p className="mt-2 line-clamp-2 text-sm leading-6 text-ink/80">{headline}</p>
      {project.summaryAi ? <p className="mt-1 text-xs leading-5 text-muted">AI 생성 요약</p> : null}

      {emphasized ? (
        <p className="mt-3 text-sm leading-6 font-medium text-accent">이 목적에는 새로 만드는 길이 더 가볍습니다.</p>
      ) : null}

      {scratch ? (
        <ul className="mt-3 space-y-1 text-sm leading-6 text-muted">
          {project.summaryKo.slice(1, 3).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}

      {/* ③ 메타 + 액션 */}
      <div className="mt-auto pt-4">
        {scratch ? (
          <p className="truncate text-xs leading-5 text-muted">{project.stack.join(", ")}</p>
        ) : (
          <dl className="flex items-center gap-x-3 overflow-hidden text-xs leading-5 whitespace-nowrap text-muted tabular-nums">
            {project.stars !== null ? (
              <div>
                <dt className="sr-only">스타</dt>
                <dd>
                  <span aria-hidden="true">★</span> {formatStars(project.stars)}
                </dd>
              </div>
            ) : null}
            {project.language ? (
              <div>
                <dt className="sr-only">언어</dt>
                <dd className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ background: languageColor(project.language) }}
                  />
                  {project.language}
                </dd>
              </div>
            ) : null}
            {project.setupMinutes ? (
              <div>
                <dt className="sr-only">준비 시간</dt>
                <dd>약 {project.setupMinutes}분</dd>
              </div>
            ) : null}
            {updatedLabel ? (
              <div>
                <dt className="sr-only">최근 업데이트</dt>
                <dd suppressHydrationWarning>{updatedLabel}</dd>
              </div>
            ) : null}
          </dl>
        )}

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {scratch ? (
            <button
              type="button"
              className="min-h-11 rounded-lg bg-ink px-4 text-sm font-medium text-white transition-colors hover:bg-ink/85 active:bg-ink/75 sm:col-span-2"
              onClick={() => onGuide(project)}
            >
              시작 가이드
            </button>
          ) : (
            <>
              <button
                type="button"
                data-testid="open-readme"
                className="min-h-11 rounded-lg border border-line bg-card px-3 text-sm whitespace-nowrap text-ink transition-colors hover:border-ink/30 active:bg-paper"
                onClick={() => onDetail(project)}
              >
                상세 · README 분석
              </button>
              <button
                type="button"
                className="order-first min-h-11 rounded-lg bg-ink px-3 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-ink/85 active:bg-ink/75 sm:order-none"
                onClick={() => onGuide(project)}
              >
                시작 가이드
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
