"use client";

import { useEffect, useId, useRef, useState } from "react";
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

  useEffect(() => {
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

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
  }, [project.id]);

  async function copyPrompt() {
    if (!detail?.summaryPrompt) return;
    const ok = await copyText(detail.summaryPrompt);
    setCopied(ok);
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="presentation">
      <button className="absolute inset-0 bg-ink/30" type="button" aria-label="닫기" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="repo-drawer"
        className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-line bg-card shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="text-xs text-muted">상세 · README 분석</p>
            <h2 id={titleId} className="mt-1 text-lg font-semibold tracking-tight">
              {project.title}
            </h2>
          </div>
          <button ref={closeRef} type="button" className="rounded-full border border-line px-3 py-1 text-sm" onClick={onClose}>
            닫기
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <p className="text-sm leading-6">{project.headlineKo ?? project.summaryKo[0]}</p>
          {project.useCaseKo ? <p className="mt-2 text-sm leading-6 text-muted">{project.useCaseKo}</p> : null}
          {loading ? <p className="mt-6 text-sm text-muted">공개 README를 읽는 중입니다.</p> : null}
          {error ? (
            <p className="mt-6 text-sm text-hard" role="alert">
              {error}
            </p>
          ) : null}
          {detail ? (
            <div className="mt-6 space-y-6">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-paper p-3">
                  <dt className="text-xs text-muted">스타</dt>
                  <dd className="mt-1 font-medium">{formatStars(detail.stars)}</dd>
                </div>
                <div className="rounded-xl bg-paper p-3">
                  <dt className="text-xs text-muted">열린 이슈</dt>
                  <dd className="mt-1 font-medium">{detail.openIssues}</dd>
                </div>
                <div className="rounded-xl bg-paper p-3">
                  <dt className="text-xs text-muted">라이선스</dt>
                  <dd className="mt-1 font-medium">{detail.license ?? "확인 필요"}</dd>
                </div>
                <div className="rounded-xl bg-paper p-3">
                  <dt className="text-xs text-muted">기본 브랜치</dt>
                  <dd className="mt-1 font-medium">{detail.defaultBranch}</dd>
                </div>
              </dl>
              <p className="text-xs text-muted">
                최근 푸시 {formatDate(detail.pushedAt) ?? "날짜 없음"}
                {detail.language ? ` · ${detail.language}` : ""}
              </p>
              {detail.parsed.requirements.length > 0 ? (
                <section>
                  <h3 className="text-sm font-semibold">감지된 준비물</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {detail.parsed.requirements.map((item) => (
                      <li key={item} className="rounded-full bg-paper px-3 py-1 text-xs">
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {detail.parsed.commands.length > 0 ? (
                <section>
                  <h3 className="text-sm font-semibold">감지된 설치 명령</h3>
                  <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-xl bg-paper p-3 font-sans text-xs leading-5">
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
                <section className="rounded-xl border border-line p-4">
                  <h3 className="text-sm font-semibold">내 AI 한국어 요약</h3>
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
                  <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-paper p-3 font-sans text-xs leading-5">
                    {detail.summaryPrompt}
                  </pre>
                  <button type="button" className="mt-3 h-11 rounded-xl bg-ink px-4 text-sm text-white" onClick={() => void copyPrompt()}>
                    {copied ? "복사됨" : "요약 프롬프트 복사"}
                  </button>
                </section>
              )}
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 border-t border-line p-4 sm:flex-row">
          <button type="button" className="min-h-11 w-full shrink-0 rounded-xl bg-ink text-sm text-white sm:flex-1" onClick={() => onGuide(project)}>
            시작 가이드
          </button>
          {project.url ? (
            <a
              className="inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-xl border border-line text-sm sm:flex-1"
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
