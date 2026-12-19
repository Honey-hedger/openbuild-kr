import patterns from "../data/error-patterns.json";

/** Error families shown as filter chips on /error-119 and stored in error_patterns.category. */
export const ERROR_CATEGORIES = [
  { id: "python", label: "Python" },
  { id: "node", label: "Node·npm" },
  { id: "git", label: "Git" },
  { id: "docker", label: "Docker" },
  { id: "env", label: "키·환경 변수" },
  { id: "network", label: "포트·연결" },
  { id: "permission", label: "권한" },
  { id: "system", label: "OS·기타" },
] as const;

export type ErrorCategory = (typeof ERROR_CATEGORIES)[number]["id"];

export type ErrorPattern = {
  id: string;
  category: ErrorCategory;
  titleKo: string;
  matchKeywords: string[];
  os: string;
  plainCauseKo: string;
  quickFixStepsKo: string[];
  aiFixPromptKo: string;
};

export const ERROR_PATTERNS = patterns as ErrorPattern[];

export function matchErrorPattern(error: string): ErrorPattern | null {
  const haystack = error.toLowerCase();
  let best: { pattern: ErrorPattern; length: number } | null = null;
  for (const pattern of ERROR_PATTERNS) {
    for (const keyword of pattern.matchKeywords) {
      const needle = keyword.trim().toLowerCase();
      if (needle.length < 2 || !haystack.includes(needle)) continue;
      if (!best || needle.length > best.length) best = { pattern, length: needle.length };
    }
  }
  return best?.pattern ?? null;
}

export function fillErrorPrompt(template: string, error: string, osLabel: string): string {
  return template.replaceAll("{{error}}", error).replaceAll("{{os}}", osLabel);
}
