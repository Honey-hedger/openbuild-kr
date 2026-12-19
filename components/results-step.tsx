import { formatDate, formatStars } from "@/lib/format";
import { DIFFICULTY_LABEL, type ProjectCard, type RecommendResponse } from "@/lib/types";

const difficultyClass = {
  beginner: "bg-good/15 text-good",
  intermediate: "bg-warn/15 text-warn",
  advanced: "bg-hard/15 text-hard",
} as const;

function Card({
  project,
  emphasized,
  onPick,
}: {
  project: ProjectCard;
  emphasized: boolean;
  onPick: (project: ProjectCard) => void;
}) {
  const scratch = project.kind === "scratch";
  return (
    <article
      data-testid={scratch ? "scratch-card" : "repo-card"}
      className={`flex h-full flex-col rounded-3xl border p-5 ${
        scratch ? "border-dashed border-accent bg-card" : "border-line bg-card"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium tracking-wide text-accent">{scratch ? "새로 만들기" : "GitHub"}</p>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${difficultyClass[project.difficulty]}`}
          aria-label={`난이도 ${DIFFICULTY_LABEL[project.difficulty]}`}
        >
          {DIFFICULTY_LABEL[project.difficulty]}
        </span>
      </div>
      <h2 className="mt-3 text-lg font-semibold tracking-tight">{project.title}</h2>
      {emphasized ? <p className="mt-2 text-sm font-medium text-accent">이 목적에는 이 길이 더 가볍습니다.</p> : null}
      {!scratch && project.stars !== null ? (
        <p className="mt-2 text-sm text-muted">
          스타 {formatStars(project.stars)}
          {project.updatedAt ? ` · ${formatDate(project.updatedAt)}` : ""}
          {project.license ? ` · ${project.license}` : ""}
        </p>
      ) : (
        <p className="mt-2 text-sm text-muted">{project.stack.join(" · ")}</p>
      )}
      {project.summaryAi ? <p className="mt-3 text-xs text-muted">AI 생성 요약</p> : null}
      <div className="mt-4 space-y-2 text-sm leading-6">
        {project.summaryKo.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      <ul className="mt-4 flex flex-wrap gap-2">
        {project.prerequisites.map((item) => (
          <li key={item} className="rounded-full bg-paper px-3 py-1 text-xs text-muted">
            {item}
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <button type="button" className="h-11 rounded-full bg-ink px-4 text-sm text-paper" onClick={() => onPick(project)}>
          {scratch ? "이 스택으로 가이드" : "이걸로 가이드"}
        </button>
        {project.url ? (
          <a
            className="inline-flex h-11 items-center justify-center rounded-full border border-line px-4 text-sm"
            href={project.url}
            target="_blank"
            rel="noreferrer"
          >
            GitHub에서 보기
          </a>
        ) : null}
      </div>
    </article>
  );
}

export function ResultsStep({
  result,
  onBack,
  onPick,
}: {
  result: RecommendResponse;
  onBack: () => void;
  onPick: (project: ProjectCard) => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">이 중에서 고르세요</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-muted" role="status">
          {result.notice}
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {result.repos.map((project) => (
          <Card key={project.id} project={project} emphasized={false} onPick={onPick} />
        ))}
        <Card project={result.scratch} emphasized={result.preferScratch} onPick={onPick} />
      </div>
      <button type="button" className="h-12 rounded-full border border-line px-5 text-sm" onClick={onBack}>
        조건 다시 고르기
      </button>
    </div>
  );
}
