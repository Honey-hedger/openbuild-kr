import { ageInDays } from "./format";
import type { Category, Difficulty, Experience, Ops, RepoForm, Where } from "./types";

export type Scoreable = {
  fullName: string;
  description: string;
  stars: number;
  pushedAt: string;
  categories: Category[];
  tags: string[];
  difficulty: Difficulty;
  form: RepoForm;
  heavy: boolean;
  needsPaidApi: boolean;
  extraSetup: boolean;
  curated: boolean;
  koreanText?: string;
};

export type ScoreContext = {
  category: Category;
  extraCategories: Category[];
  keywords: string[];
  tags: string[];
  where: Where;
  experience: Experience;
  ops: Ops;
  now: Date;
};

export function scoreRepo(repo: Scoreable, ctx: ScoreContext): number {
  let score = 0;
  const primary = repo.categories[0];

  if (primary && repo.categories.includes(ctx.category)) {
    score += primary === ctx.category ? 70 : 42;
  }

  for (const extra of ctx.extraCategories) {
    if (extra !== ctx.category && repo.categories.includes(extra)) score += 30;
  }

  const haystack =
    `${repo.fullName} ${repo.description} ${repo.tags.join(" ")} ${repo.categories.join(" ")} ${repo.koreanText ?? ""}`.toLowerCase();
  let keywordHits = 0;
  for (const keyword of ctx.keywords) {
    if (keyword.length < 3) continue;
    if (haystack.includes(keyword.toLowerCase())) keywordHits += 1;
  }
  score += Math.min(24, keywordHits * 8);

  let tagHits = 0;
  for (const tag of ctx.tags) {
    if (repo.tags.includes(tag)) tagHits += 1;
  }
  score += tagHits * 14;

  if (ctx.tags.length > 0 && tagHits === 0 && keywordHits === 0 && repo.categories.includes(ctx.category)) {
    score -= 18;
  }

  if (ctx.tags.includes("stocks") && repo.tags.includes("crypto") && !ctx.tags.includes("crypto")) {
    score -= 72;
  }

  const age = ageInDays(repo.pushedAt, ctx.now);
  if (age <= 45) score += 16;
  else if (age <= 140) score += 8;
  else score -= 6;

  score += Math.min(18, Math.log10(Math.max(repo.stars, 1)) * 4);

  if (ctx.where === "pc" && (repo.form === "cli" || repo.form === "library")) score += 6;
  if (ctx.where === "web" && repo.form === "web") score += 12;
  if (ctx.where === "server" && (repo.form === "web" || repo.heavy)) score += 8;
  if (ctx.where === "messenger" && repo.form !== "bot" && !repo.categories.includes("messenger")) {
    score -= 16;
  }
  if (
    ctx.extraCategories.includes("messenger") &&
    repo.form !== "bot" &&
    !repo.categories.includes("messenger")
  ) {
    score -= 10;
  }

  const easy = ctx.experience === "none" || ctx.experience === "recommend";
  if (easy) {
    if (repo.difficulty === "beginner") score += 16;
    if (repo.difficulty === "advanced") score -= 18;
    if (repo.heavy) score -= 10;
    if (repo.extraSetup) score -= 6;
  } else if (ctx.experience === "basic") {
    if (repo.difficulty === "beginner") score += 8;
    if (repo.difficulty === "advanced") score -= 10;
    if (repo.heavy) score -= 6;
  }

  const frugal = ctx.ops === "free-local" || ctx.ops === "recommend";
  if (frugal && repo.needsPaidApi) score -= 16;
  if (frugal && repo.heavy) score -= 4;
  if (ctx.ops === "paid-ok" && repo.needsPaidApi) score += 4;
  if (ctx.ops === "free-deploy" && repo.heavy) score -= 6;

  if (repo.curated) score += 12;

  return score;
}
