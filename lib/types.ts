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

export const WHERE_OPTIONS = ["web", "pc", "server", "messenger", "recommend"] as const;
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
  headlineKo?: string;
  useCaseKo?: string;
  prosKo?: string;
  watchoutKo?: string;
  setupMinutes?: number;
  highlightsKo?: string[];
  categories?: Category[];
  /** Store shelf when it differs from the one derived from categories. */
  shelf?: GalleryCategory;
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

/** "mobile" exists only in the guides. The recommend API does not take it. */
export type GuideContext = Omit<RecommendInput, "where"> & { where: Where | "mobile" };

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

export const WHERE_LABEL: Record<Where | "mobile", string> = {
  mobile: "모바일 (설치는 PC, 사용은 폰)",
  web: "웹",
  pc: "PC",
  server: "서버",
  messenger: "메신저(텔레그램·디스코드)",
  recommend: "추천대로",
};

export const EXPERIENCE_LABEL: Record<Experience, string> = {
  none: "처음",
  basic: "조금 해봄",
  dev: "개발자",
  recommend: "추천대로",
};

/** Asked once next to the AI tool. "recommend" stays an API value and is not offered here. */
export const EXPERIENCE_CHOICES = [
  { id: "none", label: "처음이에요" },
  { id: "basic", label: "조금 해 봤어요" },
  { id: "dev", label: "개발자예요" },
] as const;
export type ExperienceChoice = (typeof EXPERIENCE_CHOICES)[number]["id"];

export function parseExperienceChoice(value: unknown): ExperienceChoice {
  return EXPERIENCE_CHOICES.find((item) => item.id === value)?.id ?? "none";
}

export const OPS_LABEL: Record<Ops, string> = {
  "free-local": "무료 로컬",
  "free-deploy": "웹 배포",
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
  beginner: "입문",
  intermediate: "중급",
  advanced: "고급",
};

export const GALLERY_CATEGORIES = [
  { id: "all", label: "전체" },
  { id: "pdf", label: "PDF·문서" },
  { id: "media", label: "영상·요약" },
  { id: "finance", label: "금융·데이터" },
  { id: "automation", label: "자동화·봇" },
  { id: "agent", label: "AI 에이전트" },
  { id: "productivity", label: "생산성·노트" },
  { id: "site", label: "웹·블로그" },
  { id: "selfhost", label: "셀프호스팅" },
] as const;

export type GalleryCategory = (typeof GALLERY_CATEGORIES)[number]["id"];

export const GALLERY_DIFFICULTIES = [
  { id: "all", label: "전체" },
  { id: "beginner", label: "입문" },
  { id: "intermediate", label: "중급" },
  { id: "advanced", label: "고급" },
] as const;

export type GalleryDifficulty = (typeof GALLERY_DIFFICULTIES)[number]["id"];

export const SORT_OPTIONS = [
  { id: "popular", label: "인기순" },
  { id: "updated", label: "최근 업데이트" },
  { id: "beginner", label: "입문자 추천" },
] as const;

export type SortOption = (typeof SORT_OPTIONS)[number]["id"];

export type RepoDetailParsed = {
  commands: string[];
  requirements: string[];
  excerpt: string;
};

export type RepoDetailAiSummary = {
  featuresKo: [string, string, string];
  difficultyReasonKo: string;
  checklistKo: string[];
};

export type RepoDetailResponse = {
  fullName: string;
  url: string;
  description: string;
  stars: number;
  openIssues: number;
  license: string | null;
  defaultBranch: string;
  pushedAt: string | null;
  language: string | null;
  parsed: RepoDetailParsed;
  summaryPrompt: string;
  aiSummary: RepoDetailAiSummary | null;
  llm: LlmStatus;
  curated: boolean;
  headlineKo: string | null;
  useCaseKo: string | null;
  prosKo: string | null;
  watchoutKo: string | null;
  setupMinutes: number | null;
  prerequisites: string[];
};

export function parseRepoDetailInput(body: unknown): { fullName: string } | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if (typeof record.fullName !== "string") return null;
  const fullName = record.fullName.trim();
  if (!fullName) return null;
  return { fullName };
}

export const LLM_PROVIDER_LABEL: Record<LlmProvider, string> = {
  openrouter: "OpenRouter",
  groq: "Groq",
  gemini: "Gemini",
  xai: "xAI Grok",
};
