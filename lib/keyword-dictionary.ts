import dictionary from "../data/keyword-dictionary.json";
import type { Category } from "./types";

export type KeywordEntry = {
  koPhrases: string[];
  enQuery: string;
  category: string;
  exampleLabelKo: string;
};

export const KEYWORD_DICTIONARY = dictionary as KeywordEntry[];

function normalize(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

export function matchKeywordDictionary(query: string): KeywordEntry | null {
  const haystack = normalize(query);
  let best: { entry: KeywordEntry; length: number } | null = null;
  for (const entry of KEYWORD_DICTIONARY) {
    for (const phrase of entry.koPhrases) {
      const needle = normalize(phrase);
      if (needle.length < 2 || !haystack.includes(needle)) continue;
      if (!best || needle.length > best.length) best = { entry, length: needle.length };
    }
  }
  return best?.entry ?? null;
}

export function dictionaryCategory(category: string, query: string): Category | null {
  switch (category) {
    case "pdf-docs":
      return "pdf";
    case "finance-data":
      return "finance";
    case "productivity":
      return "productivity";
    case "ai-agents":
      return "agent";
    case "media-summary":
      if (/유튜브|youtube|영상|자막|다운로드|mp3/i.test(query)) return "youtube";
      if (/뉴스|기사|rss/i.test(query)) return "productivity";
      return "audio";
    case "automation-bot":
      if (/텔레그램|디스코드|슬랙|telegram|discord|slack/i.test(query)) return "messenger";
      if (/엑셀|xlsx/i.test(query)) return "pdf";
      return "web";
    default:
      return null;
  }
}

export function dictionaryKeywords(entry: KeywordEntry): string[] {
  return entry.enQuery
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);
}
