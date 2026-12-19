"use client";

import { formatDate, formatRelativeUpdated, formatStars, languageColor } from "@/lib/format";
import { DIFFICULTY_LABEL, type ProjectCard } from "@/lib/types";

const difficultyClass = {
  beginner: "bg-good/10 text-good",
  intermediate: "bg-warn/10 text-warn",
  advanced: "bg-hard/10 text-hard",
} as const;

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
  const highlights = (project.highlightsKo ?? project.summaryKo).slice(0, 3);
  const updatedLabel =
    typeof window === "undefined"
      ? formatDate(project.updatedAt)
      : (formatRelativeUpdated(project.updatedAt, new Date()) ?? formatDate(project.updatedAt));

  return (
    <article
      data-testid={scratch ? "scratch-card" : "repo-card"}
      className={`flex h-full min-w-0 flex-col rounded-2xl border bg-card p-5 shadow-[0_1px_0_rgba(17,19,24,0.03)] transition hover:-translate-y-0.5 hover:border-ink/20 ${
        scratch ? "border-dashed border-accent/50" : "border-line"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold tracking-tight">{project.title}</p>
          <p className="mt-1 text-sm leading-6 text-muted">{project.headlineKo ?? project.summaryKo[0]}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${difficultyClass[project.difficulty]}`}>
          {DIFFICULTY_LABEL[project.difficulty]}
        </span>
      </div>

      {!scratch ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
          {project.stars !== null ? (
            <span className="rounded-full border border-line px-2 py-0.5">★ {formatStars(project.stars)}</span>
          ) : null}
          {project.language ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: languageColor(project.language) }} />
              {project.language}
            </span>
          ) : null}
          {updatedLabel ? <span suppressHydrationWarning>{updatedLabel}</span> : null}
          {project.license ? <span className="rounded-full bg-paper px-2 py-0.5">{project.license}</span> : null}
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted">{project.stack.join(" · ")}</p>
      )}

      {emphasized ? <p className="mt-3 text-sm font-medium text-accent">이 목적에는 새로 만드는 길이 더 가볍습니다.</p> : null}
      {project.summaryAi ? <p className="mt-2 text-xs text-muted">AI 생성 요약</p> : null}

      <ul className="mt-4 space-y-1.5 text-sm leading-6">
        {highlights.map((line) => (
          <li key={line} className="flex gap-2">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink/40" />
            <span>{line}</span>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col gap-2 pt-5 sm:flex-row">
        {scratch ? (
          <button
            type="button"
            className="min-h-11 w-full shrink-0 rounded-xl bg-ink px-4 text-sm text-white sm:flex-1"
            onClick={() => onGuide(project)}
          >
            시작 가이드
          </button>
        ) : (
          <>
            <button
              type="button"
              data-testid="open-readme"
              className="min-h-11 w-full shrink-0 rounded-xl border border-line px-3 text-sm hover:border-ink/30 sm:flex-1"
              onClick={() => onDetail(project)}
            >
              상세 · README 분석
            </button>
            <button
              type="button"
              className="min-h-11 w-full shrink-0 rounded-xl bg-ink px-3 text-sm text-white sm:flex-1"
              onClick={() => onGuide(project)}
            >
              시작 가이드
            </button>
          </>
        )}
      </div>
    </article>
  );
}
