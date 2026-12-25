import "server-only";

import curated from "../data/curated-step-prompts.json";
import group1 from "../data/step-prompts/group-1.json";
import group2 from "../data/step-prompts/group-2.json";
import group3 from "../data/step-prompts/group-3.json";
import group4 from "../data/step-prompts/group-4.json";
import type { ProjectCard, StepPrompts } from "./types";

/**
 * Repo-specific setup / run / customize prompts. Server-only on purpose: the text is large, and only
 * one repo's prompts are needed at a time, so it stays out of the browser bundle and /store.
 */
export type StepPromptRow = { repo: string; stepPrompts: StepPrompts };

export const STEP_PROMPT_ROWS: readonly StepPromptRow[] = [...curated, ...group1, ...group2, ...group3, ...group4];

const BY_NAME = new Map(STEP_PROMPT_ROWS.map((row) => [row.repo.toLowerCase(), row.stepPrompts]));

export function stepPromptsFor(fullName: string): StepPrompts | undefined {
  return BY_NAME.get(fullName.toLowerCase());
}

export function withStepPrompts(card: ProjectCard): ProjectCard {
  const stepPrompts = stepPromptsFor(card.id);
  return stepPrompts ? { ...card, stepPrompts } : card;
}
