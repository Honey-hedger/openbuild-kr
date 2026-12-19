import patterns from "../data/error-patterns.json";

export type ErrorPattern = {
  id: string;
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
