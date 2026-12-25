import templates from "../data/ai-tool-templates.json";
import { AI_TOOLS, type AiTool } from "./types";

export type AiToolTemplate = {
  id: AiTool;
  name: string;
  taglineKo: string;
  bestForKo: string;
  stepPromptPrefixKo: {
    step1: string;
    step2: string;
    step3: string;
    /** Opens the /scratch prompt, where no project exists yet. */
    scratch: string;
  };
  error119PrefixKo: string;
};

const byId = new Map((templates as AiToolTemplate[]).map((template) => [template.id, template]));

export function aiToolTemplate(tool: AiTool): AiToolTemplate {
  const template = byId.get(tool);
  if (!template) {
    throw new Error("missing ai tool template");
  }
  return template;
}

/** Display and prompt order follows AI_TOOLS, not the dataset file. */
export const ORDERED_AI_TOOL_TEMPLATES = AI_TOOLS.map((tool) => aiToolTemplate(tool));
