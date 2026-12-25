import { cleanGoal, parseScratchCost, parseScratchEnv, type ScratchCost, type ScratchEnv } from "./scratch-plan";
import type { GuideStepId } from "./guide";
import { STARTER_KINDS, type StarterKind } from "./starter-kit";
import { isAiTool, parseExperienceChoice, type AiTool, type ExperienceChoice } from "./types";

/** Saved wizard choices. Everything read back from storage is re-validated here. */
export type ScratchProgress = {
  step: number;
  env: ScratchEnv | null;
  cost: ScratchCost | null;
  tool: AiTool | null;
  starter: StarterKind | null;
  experience: ExperienceChoice;
};

export type StartProgress = {
  step: number;
  env: ScratchEnv | null;
  tool: AiTool | null;
  starter: StarterKind | null;
  experience: ExperienceChoice;
  goal: string;
  stage: GuideStepId;
};

export const SCRATCH_LAST_STEP = 5;
export const START_LAST_STEP = 4;

function parseStep(value: unknown, last: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= last ? value : 1;
}

function parseTool(value: unknown): AiTool | null {
  return typeof value === "string" && isAiTool(value) ? value : null;
}

function parseStarter(value: unknown): StarterKind | null {
  return typeof value === "string" && STARTER_KINDS.some((item) => item.id === value) ? (value as StarterKind) : null;
}

/** `fallbackTool` is the tool remembered across pages; a step that needs a choice never opens without one. */
export function parseScratchProgress(raw: Record<string, unknown> | null, fallbackTool: AiTool | null): ScratchProgress | null {
  if (!raw) return null;
  const env = parseScratchEnv(typeof raw.env === "string" ? raw.env : null);
  const cost = parseScratchCost(raw.cost);
  const tool = parseTool(raw.tool);
  let step = parseStep(raw.step, SCRATCH_LAST_STEP);
  if (step > 2 && !cost) step = 2;
  if (step > 3 && !(tool ?? fallbackTool)) step = 3;
  return { step, env, cost, tool, starter: parseStarter(raw.starter), experience: parseExperienceChoice(raw.experience) };
}

export function parseStartProgress(raw: Record<string, unknown> | null, fallbackTool: AiTool | null): StartProgress | null {
  if (!raw) return null;
  const tool = parseTool(raw.tool);
  let step = parseStep(raw.step, START_LAST_STEP);
  if (step > 1 && !(tool ?? fallbackTool)) step = 1;
  return {
    step,
    env: parseScratchEnv(typeof raw.env === "string" ? raw.env : null),
    tool,
    starter: parseStarter(raw.starter),
    experience: parseExperienceChoice(raw.experience),
    goal: typeof raw.goal === "string" ? cleanGoal(raw.goal) : "",
    stage: raw.stage === "run" || raw.stage === "tune" ? raw.stage : "prep",
  };
}
