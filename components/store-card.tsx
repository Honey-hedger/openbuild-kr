import Link from "next/link";
import { BookmarkButton } from "@/components/bookmark-button";
import { CategoryIconTile, categoryOfCard } from "@/components/category-icon";
import { formatStars, languageColor } from "@/lib/format";
import { repoHref, splitRepoName } from "@/lib/repo-route";
import { USAGE_LABEL, usageOf } from "@/lib/usage";
import { DIFFICULTY_LABEL, type ProjectCard } from "@/lib/types";

const DIFFICULTY_CLASS = {
  beginner: "text-[#59d499]",
  intermediate: "text-[#ffc533]",
  advanced: "text-[#ff6161]",
} as const;

export function StoreCard({
  project,
  fitKo,
}: {
  project: ProjectCard;
  fitKo?: string;
}) {
  const href = repoHref(project.id);
  const parts = splitRepoName(project.id);
  const description = project.headlineKo ?? project.summaryKo[0];
  const category = categoryOfCard(project);
  const usage = usageOf(project);

  const body = (
    <>
      <div className="flex items-start gap-3">
        <CategoryIconTile category={category} />
        <div className={`min-w-0 flex-1 ${href ? "pr-9" : ""}`}>
          <p className="truncate text-[15px] font-semibold tracking-tight text-ink">
            {parts?.name ?? project.title}
          </p>
          <p className="truncate text-xs text-muted">{parts ? `${parts.owner}/` : project.title}</p>
        </div>
      </div>
      <p className="mt-3 line-clamp-2 text-sm leading-6 text-body">{description}</p>
      {fitKo ? <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted">{fitKo}</p> : null}
      {project.summaryAi ? <p className="mt-2 text-xs text-muted">AI 생성 요약</p> : null}
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-4 text-xs text-muted">
        {project.language ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: languageColor(project.language) }} />
            {project.language}
          </span>
        ) : null}
        {project.stars !== null ? <span className="tabular-nums">★ {formatStars(project.stars)}</span> : null}
        {project.setupMinutes ? <span className="tabular-nums">~{project.setupMinutes}분</span> : null}
        <span className={DIFFICULTY_CLASS[project.difficulty]}>{DIFFICULTY_LABEL[project.difficulty]}</span>
        {usage ? <span>{USAGE_LABEL[usage]}</span> : null}
      </div>
    </>
  );

  const className =
    "store-card flex h-full min-w-0 flex-col rounded-[10px] border border-line bg-card p-4 text-left";

  if (!href) {
    return (
      <article data-testid="scratch-card" className={className}>
        {body}
      </article>
    );
  }

  return (
    <div className="relative h-full min-w-0">
      <Link href={href} data-testid="repo-card" className={className}>
        {body}
      </Link>
      <BookmarkButton fullName={project.id} label={parts?.name ?? project.title} className="absolute right-1.5 top-1.5" />
    </div>
  );
}
