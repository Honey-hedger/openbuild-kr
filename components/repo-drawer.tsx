"use client";

import { useEffect, useId, useRef, useState } from "react";
import { DifficultyBadge, RepoTitle } from "@/components/project-card";
import { useModal } from "@/components/use-modal";
import { copyText } from "@/lib/clipboard";
import { formatDate, formatStars } from "@/lib/format";
import { readLlm } from "@/lib/storage";
import type { ProjectCard, RepoDetailResponse } from "@/lib/types";

export function RepoDrawer({
  project,
  onClose,
  onGuide,
}: {
  project: ProjectCard | null;
  onClose: () => void;
  onGuide: (project: ProjectCard) => void;
}) {
  if (!project || project.kind === "scratch") return null;
  return <RepoDrawerBody project={project} onClose={onClose} onGuide={onGuide} />;
}

function RepoDrawerBody({
  project,
  onClose,
  onGuide,
}: {
  project: ProjectCard;
  onClose: () => void;
  onGuide: (project: ProjectCard) => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [detail, setDetail] = useState<RepoDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const panelRef = useRef<HTMLElement>(null);
  useModal(panelRef, closeRef, onClose);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const headers: Record<string, string> = { "content-type": "application/json" };
        const stored = readLlm();
        if (stored) {
          headers["x-llm-provider"] = stored.provider;
          headers["x-llm-api-key"] = stored.apiKey;
        }
        const response = await fetch("/api/repo-detail", {
          method: "POST",
          headers,
          body: JSON.stringify({ fullName: project.id }),
        });
        const payload = (await response.json()) as RepoDetailResponse & { error?: string };
        if (cancelled) return;
        if (!response.ok) {
          setError(payload.error || "README를 가져오지 못했습니다.");
          return;
        }
        setDetail(payload);
      } catch {
        if (!cancelled) setError("네트워크 오류로 README를 가져오지 못했습니다.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [project.id, attempt]);

  async function copyPrompt() {
    if (!detail?.summaryPrompt) return;
    const ok = await copyText(detail.summaryPrompt);
    setCopied(ok);
  }

  const highlights = project.highlightsKo ?? project.summaryKo;

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="presentation">
      <button
        className="anim-backdrop absolute inset-0 cursor-default bg-ink/30"
        type="button"
        aria-label="닫기"
        tabIndex={-1}
        onClick={onClose}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="repo-drawer"
        className="anim-drawer relative z-10 flex h-full w-full max-w-xl flex-col bg-card sm:border-l sm:border-line"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line py-3 pr-3 pl-5 pt-[max(0.75rem,env(safe-area-inset-top,0px))]">
          <div className="min-w-0 pt-2">
            <h2 id={titleId} className="truncate text-lg leading-7 font-semibold tracking-tight" title={project.title}>
              <RepoTitle title={project.title} kind={project.kind} />
            </h2>
            <div className="mt-1 flex items-center gap-2 text-xs text-muted">
              <DifficultyBadge difficulty={project.difficulty} />
              {project.setupMinutes ? <span className="tabular-nums">준비 약 {project.setupMinutes}분</span> : null}
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="min-h-11 shrink-0 rounded-lg px-3 text-sm text-muted transition-colors hover:bg-paper hover:text-ink active:bg-paper"
            onClick={onClose}
          >
            닫기
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
          <p className="text-[15px] leading-7">{project.headlineKo ?? project.summaryKo[0]}</p>
          {project.useCaseKo ? <p className="mt-2 text-sm leading-6 text-muted">{project.useCaseKo}</p> : null}
          {highlights.length > 0 ? (
            <section className="mt-5" aria-labelledby={`${titleId}-highlights`}>
              <h3 id={`${titleId}-highlights`} className="text-sm font-semibold">
                한눈에 보기
              </h3>
              <ul className="mt-2 space-y-1.5 text-sm leading-6">
                {highlights.slice(0, 3).map((line) => (
                  <li key={line} className="flex gap-2">
                    <span aria-hidden="true" className="mt-[11px] h-1 w-1 shrink-0 rounded-full bg-ink/40" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {loading ? (
            <div className="mt-6 space-y-3" aria-busy="true">
              <p className="text-sm text-muted" role="status">
                공개 README를 읽는 중입니다.
              </p>
              <div className="grid grid-cols-2 gap-3" aria-hidden="true">
                {[0, 1, 2, 3].map((item) => (
                  <div key={item} className="h-[60px] rounded-lg bg-paper" />
                ))}
              </div>
            </div>
          ) : null}
          {error ? (
            <div className="mt-6 rounded-lg border border-line p-4">
              <p className="text-sm leading-6 text-hard" role="alert">
                {error}
              </p>
              <p className="mt-1 text-sm leading-6 text-muted">
                잠시 뒤 다시 시도하거나 GitHub에서 README를 직접 확인하세요.
              </p>
              <button
                type="button"
                className="mt-3 min-h-11 rounded-lg border border-line px-4 text-sm transition-colors hover:border-ink/30 active:bg-paper"
                onClick={() => setAttempt((value) => value + 1)}
              >
                다시 시도
              </button>
            </div>
          ) : null}
          {detail ? (
            <div className="mt-6 space-y-6">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-paper p-3">
                  <dt className="text-xs text-muted">스타</dt>
                  <dd className="mt-1 font-medium tabular-nums">{formatStars(detail.stars)}</dd>
                </div>
                <div className="rounded-lg bg-paper p-3">
                  <dt className="text-xs text-muted">열린 이슈</dt>
                  <dd className="mt-1 font-medium tabular-nums">{detail.openIssues.toLocaleString("ko-KR")}</dd>
                </div>
                <div className="min-w-0 rounded-lg bg-paper p-3">
                  <dt className="text-xs text-muted">라이선스</dt>
                  <dd className="mt-1 truncate font-medium">{detail.license ?? "확인 필요"}</dd>
                </div>
                <div className="min-w-0 rounded-lg bg-paper p-3">
                  <dt className="text-xs text-muted">기본 브랜치</dt>
                  <dd className="mt-1 truncate font-medium">{detail.defaultBranch}</dd>
                </div>
              </dl>
              <p className="flex flex-wrap gap-x-3 text-xs text-muted">
                <span className="tabular-nums">최근 푸시 {formatDate(detail.pushedAt) ?? "날짜 없음"}</span>
                {detail.language ? <span>{detail.language}</span> : null}
              </p>
              {detail.parsed.requirements.length > 0 ? (
                <section>
                  <h3 className="text-sm font-semibold">감지된 준비물</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {detail.parsed.requirements.map((item) => (
                      <li key={item} className="rounded-md bg-paper px-2.5 py-1 text-xs">
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {detail.parsed.commands.length > 0 ? (
                <section>
                  <h3 className="text-sm font-semibold">감지된 설치 명령</h3>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-paper p-3 font-mono text-xs leading-5 whitespace-pre-wrap [word-break:break-all]">
                    {detail.parsed.commands.join("\n")}
                  </pre>
                </section>
              ) : null}
              <section>
                <h3 className="text-sm font-semibold">README 발췌</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted">
                  {detail.parsed.excerpt || "README 본문을 가져오지 못했습니다. 아래 GitHub 링크에서 확인하세요."}
                </p>
              </section>
              {detail.aiSummary ? (
                <section className="rounded-lg border border-line p-4">
                  <h3 className="text-sm font-semibold">내 AI 한국어 요약</h3>
                  <p className="mt-0.5 text-xs text-muted">AI 생성 요약</p>
                  <ul className="mt-2 space-y-1 text-sm leading-6">
                    {detail.aiSummary.featuresKo.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <p className="mt-3 text-sm leading-6">{detail.aiSummary.difficultyReasonKo}</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">
                    {detail.aiSummary.checklistKo.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </section>
              ) : (
                <section>
                  <h3 className="text-sm font-semibold">내 AI에 이 README 요약시키기</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    키가 없어도 아래 프롬프트를 복사해 쓰던 AI에 붙여 넣을 수 있습니다.
                  </p>
                  <pre className="mt-2 max-h-48 overflow-auto overscroll-contain rounded-lg bg-paper p-3 font-sans text-xs leading-5 whitespace-pre-wrap">
                    {detail.summaryPrompt}
                  </pre>
                  <button
                    type="button"
                    className="mt-3 min-h-11 rounded-lg border border-line px-4 text-sm transition-colors hover:border-ink/30 active:bg-paper"
                    onClick={() => void copyPrompt()}
                  >
                    {copied ? "복사됨" : "요약 프롬프트 복사"}
                  </button>
                </section>
              )}
            </div>
          ) : null}
        </div>
        <div className="safe-bottom grid grid-cols-1 gap-2 border-t border-line px-4 pt-3 sm:grid-cols-2">
          <button
            type="button"
            className="min-h-11 rounded-lg bg-ink px-4 text-sm font-medium text-white transition-colors hover:bg-ink/85 active:bg-ink/75"
            onClick={() => onGuide(project)}
          >
            시작 가이드
          </button>
          {project.url ? (
            <a
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line px-4 text-sm transition-colors hover:border-ink/30 active:bg-paper"
              href={project.url}
              target="_blank"
              rel="noreferrer"
            >
              GitHub에서 보기
            </a>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
