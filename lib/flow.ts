import { repoHref, startHref } from "./repo-route";

/** Links for the four-step flow. The goal travels as `q` so later steps can quote it. */
function withGoal(path: string, goal: string | null | undefined): string {
  const trimmed = goal?.trim() ?? "";
  return trimmed ? `${path}?q=${encodeURIComponent(trimmed.slice(0, 400))}` : path;
}

export function exploreHref(goal: string): string {
  return withGoal("/explore", goal);
}

export function scratchHref(goal: string): string {
  return withGoal("/scratch", goal);
}

export function repoGoalHref(fullName: string, goal?: string | null): string | null {
  const href = repoHref(fullName);
  return href ? withGoal(href, goal) : null;
}

export function startGoalHref(fullName: string, goal?: string | null): string | null {
  const href = startHref(fullName);
  return href ? withGoal(href, goal) : null;
}

export function exploreReposHref(goal: string): string {
  return withGoal("/explore/repos", goal);
}
