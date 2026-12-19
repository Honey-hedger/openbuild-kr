export const CATEGORIES = [
  "pdf",
  "finance",
  "youtube",
  "audio",
  "web",
  "productivity",
  "agent",
  "messenger",
  "shopping",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const WHERE_OPTIONS = ["web", "pc", "messenger", "recommend"] as const;
export type Where = (typeof WHERE_OPTIONS)[number];

export const EXPERIENCE_OPTIONS = ["none", "basic", "dev", "recommend"] as const;
export type Experience = (typeof EXPERIENCE_OPTIONS)[number];

export const OPS_OPTIONS = ["free-local", "free-deploy", "paid-ok", "recommend"] as const;
export type Ops = (typeof OPS_OPTIONS)[number];

export const LLM_PROVIDERS = ["openrouter", "groq", "gemini", "xai"] as const;
export type LlmProvider = (typeof LLM_PROVIDERS)[number];

export const AI_TOOLS = ["cursor", "claude-code", "chatgpt", "claude", "grok"] as const;
export type AiTool = (typeof AI_TOOLS)[number];

/** Functional initial selection only. The UI does not mark any tool as recommended. */
export const DEFAULT_AI_TOOL: AiTool = "cursor";

export type Difficulty = "beginner" | "intermediate" | "advanced";
export type RepoForm = "cli" | "library" | "web" | "bot" | "framework";
export type ProjectKind = "repo" | "scratch";
export type RecommendSource = "github" | "seed" | "mixed";
/** Public status. "on" covers both a visitor key and an opted-in server key. */
export type LlmStatus = "on" | "off" | "failed";

export type StepPrompts = {
  setup: string;
  run: string;
  customize: string;
};

export type RecommendInput = {
  query: string;
  where: Where;
  experience: Experience;
  ops: Ops;
};

export type Classified = {
  matched: boolean;
  category: Category;
  extraCategories: Category[];
  keywords: string[];
  tags: string[];
};

export type ProjectCard = {
  kind: ProjectKind;
  id: string;
  title: string;
  url: string | null;
  summaryKo: [string, string, string];
  difficulty: Difficulty;
  stars: number | null;
  updatedAt: string | null;
  license: string | null;
  language: string | null;
  form: RepoForm;
  prerequisites: string[];
  stack: string[];
  install: string[];
  run: string[];
  note: string;
  files: string[];
  summaryAi?: boolean;
  stepPrompts?: StepPrompts;
};

export type RecommendResponse = {
  keywords: string[];
  category: Category;
  source: RecommendSource;
  notice: string;
  llm: LlmStatus;
  preferScratch: boolean;
  repos: ProjectCard[];
  scratch: ProjectCard;
};

export type GuideContext = RecommendInput;

const WHERE_SET = new Set<string>(WHERE_OPTIONS);
const EXPERIENCE_SET = new Set<string>(EXPERIENCE_OPTIONS);
const OPS_SET = new Set<string>(OPS_OPTIONS);

export function parseRecommendInput(body: unknown): RecommendInput | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if (typeof record.query !== "string") return null;
  const query = record.query.replace(/[\u0000-\u001F]/g, " ").replace(/\s+/g, " ").trim();
  if (query.length < 2 || query.length > 400) return null;
  if (typeof record.where !== "string" || !WHERE_SET.has(record.where)) return null;
  if (typeof record.experience !== "string" || !EXPERIENCE_SET.has(record.experience)) return null;
  if (typeof record.ops !== "string" || !OPS_SET.has(record.ops)) return null;
  return {
    query,
    where: record.where as Where,
    experience: record.experience as Experience,
    ops: record.ops as Ops,
  };
}

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}

export function isLlmProvider(value: string): value is LlmProvider {
  return (LLM_PROVIDERS as readonly string[]).includes(value);
}

export function isAiTool(value: string): value is AiTool {
  return (AI_TOOLS as readonly string[]).includes(value);
}

export const WHERE_LABEL: Record<Where, string> = {
  web: "웹",
  pc: "내 PC(윈도우·맥)",
  messenger: "메신저(텔레그램·디스코드)",
  recommend: "추천대로",
};

export const EXPERIENCE_LABEL: Record<Experience, string> = {
  none: "아예 모름(AI에 전부 맡김)",
  basic: "기초만 앎",
  dev: "개발자",
  recommend: "추천대로",
};

export const OPS_LABEL: Record<Ops, string> = {
  "free-local": "완전 무료·로컬",
  "free-deploy": "무료 서버 배포",
  "paid-ok": "유료 API 조금 OK",
  recommend: "추천대로",
};

export const AI_TOOL_LABEL: Record<AiTool, string> = {
  grok: "Grok",
  cursor: "Cursor",
  "claude-code": "Claude Code",
  chatgpt: "ChatGPT",
  claude: "Claude",
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  beginner: "초",
  intermediate: "중",
  advanced: "상",
};

export const LLM_PROVIDER_LABEL: Record<LlmProvider, string> = {
  openrouter: "OpenRouter",
  groq: "Groq",
  gemini: "Gemini",
  xai: "xAI Grok",
};
