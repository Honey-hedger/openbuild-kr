import { classifyQuery, wantsPdfMerge } from "./classify";
import { publicRepoUrl } from "./github-name";
import { scoreRepo } from "./score";
import { SEED_REPOS, type SeedRepo } from "./seed-catalog";
import type {
  Experience,
  GalleryCategory,
  GalleryDifficulty,
  Ops,
  ProjectCard,
  SortOption,
  Where,
} from "./types";

export function galleryCategoryOf(categories: readonly string[], shelf?: GalleryCategory): GalleryCategory {
  if (shelf && shelf !== "all") return shelf;
  if (categories.includes("pdf")) return "pdf";
  if (categories.includes("youtube") || categories.includes("audio")) return "media";
  if (categories.includes("finance")) return "finance";
  if (categories.includes("web") || categories.includes("messenger") || categories.includes("shopping")) {
    return "automation";
  }
  if (categories.includes("agent")) return "agent";
  return "productivity";
}

export function seedToCard(repo: SeedRepo): ProjectCard {
  return {
    kind: "repo",
    id: repo.fullName,
    title: repo.fullName,
    url: publicRepoUrl(repo.fullName),
    summaryKo: repo.summaryKo,
    difficulty: repo.difficulty,
    stars: repo.stars,
    updatedAt: repo.pushedAt,
    license: repo.license,
    language: repo.language,
    form: repo.form,
    prerequisites: repo.prerequisites,
    stack: repo.stack,
    install: repo.install,
    run: repo.run,
    note: repo.note,
    files: repo.files,
    headlineKo: repo.headlineKo,
    useCaseKo: repo.useCaseKo,
    prosKo: repo.prosKo,
    watchoutKo: repo.watchoutKo,
    setupMinutes: repo.setupMinutes,
    highlightsKo: repo.highlightsKo,
    categories: repo.categories,
    ...(repo.shelf ? { shelf: repo.shelf } : {}),
  };
}

export const GALLERY_CARDS: ProjectCard[] = SEED_REPOS.map(seedToCard);

function matchesCategory(card: ProjectCard, category: GalleryCategory): boolean {
  if (category === "all") return true;
  return galleryCategoryOf(card.categories ?? [], card.shelf) === category;
}

function matchesDifficulty(card: ProjectCard, difficulty: GalleryDifficulty): boolean {
  return difficulty === "all" || card.difficulty === difficulty;
}

function sortCards(cards: ProjectCard[], sort: SortOption): ProjectCard[] {
  const copy = [...cards];
  if (sort === "updated") {
    copy.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") || (b.stars ?? 0) - (a.stars ?? 0));
    return copy;
  }
  if (sort === "beginner") {
    const rank = { beginner: 0, intermediate: 1, advanced: 2 };
    copy.sort(
      (a, b) =>
        rank[a.difficulty] - rank[b.difficulty] ||
        (a.setupMinutes ?? 99) - (b.setupMinutes ?? 99) ||
        (b.stars ?? 0) - (a.stars ?? 0),
    );
    return copy;
  }
  copy.sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0));
  return copy;
}

function storeHaystack(card: ProjectCard): string {
  return [
    card.id,
    card.title,
    card.headlineKo ?? "",
    card.useCaseKo ?? "",
    card.language ?? "",
    ...(card.summaryKo ?? []),
    ...(card.highlightsKo ?? []),
    ...(card.stack ?? []),
    ...(card.categories ?? []),
  ]
    .join(" ")
    .toLowerCase();
}

export function searchStore(args: {
  query: string;
  category: GalleryCategory;
  difficulty: GalleryDifficulty;
  sort: SortOption;
  /** The list the store shows (database or static). Defaults to the static catalog. */
  cards?: readonly ProjectCard[];
}): ProjectCard[] {
  const filtered = (args.cards ?? GALLERY_CARDS).filter(
    (card) => matchesCategory(card, args.category) && matchesDifficulty(card, args.difficulty),
  );
  const query = args.query.trim();
  if (query.length === 0) return sortCards(filtered, args.sort);

  const needle = query.toLowerCase();
  // "합치기", "합치고", "병합" are one intent: show every merge tool, not only the exact spelling.
  const mergeIntent = wantsPdfMerge(query);
  const isMergeTool = (card: ProjectCard) => SEED_REPOS.some((repo) => repo.fullName === card.id && repo.tags.includes("merge"));
  const textMatched = filtered.filter((card) => storeHaystack(card).includes(needle) || (mergeIntent && isMergeTool(card)));
  const classified = query.length >= 2 ? classifyQuery(query) : null;
  const matched =
    textMatched.length > 0
      ? textMatched
      : filtered.filter((card) => {
          if (!classified?.matched) return false;
          const haystack = storeHaystack(card);
          const seed = SEED_REPOS.find((repo) => repo.fullName === card.id);
          // A repo that exists only in the database is matched on its own categories.
          const categories: readonly string[] = seed?.categories ?? card.categories ?? [];
          const tags: readonly string[] = seed?.tags ?? [];
          if (categories.includes(classified.category)) return true;
          if (classified.extraCategories.some((category) => categories.includes(category))) return true;
          if (classified.tags.some((tag) => tags.includes(tag))) return true;
          return classified.keywords.some((keyword) => haystack.includes(keyword.toLowerCase()));
        });
  const sorted = sortCards(matched, args.sort);
  return sorted.sort((a, b) => storeNameRank(a, needle) - storeNameRank(b, needle));
}

function storeNameRank(card: ProjectCard, needle: string): number {
  const id = card.id.toLowerCase();
  const name = id.split("/")[1] ?? id;
  if (name === needle || id === needle) return 0;
  if (name.startsWith(needle) || id.startsWith(needle)) return 1;
  if (name.includes(needle) || id.includes(needle)) return 2;
  return 3;
}

export function filterGallery(args: {
  query: string;
  category: GalleryCategory;
  difficulty: GalleryDifficulty;
  sort: SortOption;
  where: Where;
  experience: Experience;
  ops: Ops;
}): ProjectCard[] {
  const filtered = GALLERY_CARDS.filter(
    (card) => matchesCategory(card, args.category) && matchesDifficulty(card, args.difficulty),
  );
  const query = args.query.trim();
  if (query.length < 2) return sortCards(filtered, args.sort);

  const classified = classifyQuery(query);
  const now = new Date("2026-12-19T00:00:00Z");
  return filtered
    .map((card) => {
      const seed = SEED_REPOS.find((repo) => repo.fullName === card.id);
      const score = seed
        ? scoreRepo(
            {
              fullName: seed.fullName,
              description: seed.description,
              stars: seed.stars,
              pushedAt: seed.pushedAt,
              categories: seed.categories,
              tags: seed.tags,
              difficulty: seed.difficulty,
              form: seed.form,
              heavy: seed.heavy,
              needsPaidApi: seed.needsPaidApi,
              extraSetup: seed.extraSetup,
              curated: true,
              koreanText: [seed.headlineKo, seed.useCaseKo, seed.prosKo, seed.watchoutKo, ...seed.summaryKo].join(" "),
            },
            {
              category: classified.category,
              extraCategories: classified.extraCategories,
              keywords: classified.keywords,
              tags: classified.tags,
              where: args.where,
              experience: args.experience,
              ops: args.ops,
              now,
            },
          )
        : 0;
      return { card, score };
    })
    .sort((a, b) => b.score - a.score || (b.card.stars ?? 0) - (a.card.stars ?? 0))
    .map((item) => item.card);
}
