import {
  dictionaryCategory,
  dictionaryKeywords,
  matchKeywordDictionary,
} from "./keyword-dictionary";
import type { Category, Classified } from "./types";

type Detector = {
  category: Category;
  test: RegExp;
  keywords: string[];
  tags?: string[];
};

const DETECTORS: Detector[] = [
  {
    category: "shopping",
    test: /쇼핑|단위\s*가|단위가|최저가|쿠팡|가격\s*비교|g당|ml당/,
    keywords: ["price", "comparison"],
    tags: ["price"],
  },
  {
    category: "youtube",
    test: /유튜브|youtube|영상\s*요약|자막/,
    keywords: ["youtube", "transcript", "summary"],
    tags: ["youtube", "transcript"],
  },
  {
    category: "audio",
    test: /녹음|받아쓰기|음성|회의록|whisper|속기록|강의/,
    keywords: ["speech-to-text", "transcription"],
    tags: ["speech-to-text"],
  },
  {
    category: "pdf",
    test: /pdf|엑셀|xlsx|스캔|hwp|표\s*추출|표뽑|표 뽑/,
    keywords: ["pdf", "table", "excel"],
    tags: ["pdf", "table"],
  },
  {
    category: "finance",
    test: /주식|코인|암호화폐|투자|환율|시세|트레이딩|증권|비트코인|나스닥|코스피/,
    keywords: ["market", "data"],
  },
  {
    category: "messenger",
    test: /텔레그램|telegram|디스코드|discord|슬랙|slack/,
    keywords: ["bot"],
  },
  {
    category: "web",
    test: /크롤|스크래|브라우저|웹페이지|웹에서|자동화/,
    keywords: ["web", "automation"],
    tags: ["automation"],
  },
  {
    category: "agent",
    test: /에이전트|챗봇|ollama|로컬\s*모델|\brag\b|문서\s*질의|질문하면|그록/,
    keywords: ["llm", "local"],
    tags: ["llm"],
  },
  {
    category: "productivity",
    test: /가계부|워크플로|할\s*일|문서\s*정리|노트/,
    keywords: ["productivity", "workflow"],
    tags: ["workflow"],
  },
];

const MERGE = /합치|합쳐|합칠|병합/;

/** Merge tools in the catalog are PDF tools, so "영상 합치기" or "엑셀 합치기" must not pull them in. */
export function wantsPdfMerge(query: string): boolean {
  const text = query.trim().toLowerCase();
  return MERGE.test(text) && (text.includes("pdf") || /^(?:파일\s*)?(?:합치기|병합하기|병합)$/.test(text));
}

const TOKEN_RULES: Array<[RegExp, string[]]> = [
  [/pdf/i, ["pdf"]],
  [/엑셀|xlsx/i, ["excel"]],
  [/표/, ["table"]],
  [/유튜브|youtube/i, ["youtube"]],
  [/자막/, ["transcript"]],
  [/요약/, ["summary"]],
  [/녹음|음성|whisper/i, ["speech-to-text"]],
  [/강의/, ["lecture"]],
  [/주식|증권|코스피|나스닥/i, ["stock"]],
  [/뉴스/, ["news"]],
  [/코인|비트코인|암호화폐/i, ["crypto"]],
  [/텔레그램|telegram/i, ["telegram"]],
  [/디스코드|discord/i, ["discord"]],
  [/슬랙|slack/i, ["slack"]],
  [/봇/, ["bot"]],
  [/쇼핑|최저가|단위|가격/i, ["price"]],
  [/크롤|스크래/i, ["scraper"]],
  [/브라우저|자동화/i, ["automation"]],
  [/에이전트|챗봇|ollama|\brag\b/i, ["llm"]],
  [/문서/i, ["document"]],
];

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(key);
  }
  return result;
}

export function classifyQuery(rawQuery: string): Classified {
  // The patterns are lowercase, so "PDF" and "pdf" must read the same.
  const query = rawQuery.toLowerCase();
  const hits = DETECTORS.filter((detector) => detector.test.test(query));
  // "PDF 합치기" is not a table job, so the PDF defaults "table" and "excel" must not lift table extractors.
  const mergeOnly = wantsPdfMerge(query) && !/표|엑셀|xlsx/.test(query);
  const wanted = (word: string) => !(mergeOnly && (word === "table" || word === "excel"));
  const tags = hits.flatMap((detector) => detector.tags ?? []).filter(wanted);

  if (/주식|증권|코스피|나스닥|시세/.test(query) && !/코인|비트코인|암호화/.test(query)) {
    tags.push("stocks");
  }
  if (/코인|비트코인|암호화폐/.test(query)) tags.push("crypto");
  if (/텔레그램|telegram/.test(query)) tags.push("telegram");
  if (/디스코드|discord/.test(query)) tags.push("discord");
  if (/뉴스/.test(query)) tags.push("news");
  if (/요약/.test(query)) tags.push("summary");
  if (/엑셀|xlsx/.test(query)) tags.push("excel");
  if (/pdf/i.test(query)) tags.push("pdf");
  if (/표/.test(query)) tags.push("table");
  if (wantsPdfMerge(query)) tags.push("merge");
  if (/쇼핑|단위|최저가|가격/.test(query)) tags.push("price");

  const detected = unique([
    ...hits.flatMap((detector) => detector.keywords).filter(wanted),
    ...TOKEN_RULES.flatMap(([pattern, words]) => (pattern.test(query) ? words : [])),
    ...(wantsPdfMerge(query) ? ["merge"] : []),
  ]);
  const dictionary = matchKeywordDictionary(query);
  const keywords = unique([
    ...detected,
    ...(dictionary ? dictionaryKeywords(dictionary) : []),
  ]).slice(0, 6);

  if (hits.length === 0) {
    const mapped = dictionary ? dictionaryCategory(dictionary.category, query) : null;
    return {
      matched: mapped !== null,
      category: mapped ?? "productivity",
      extraCategories: [],
      keywords: keywords.length > 0 ? keywords : ["automation"],
      tags: unique(tags),
    };
  }

  return {
    matched: true,
    category: hits[0].category,
    extraCategories: unique(hits.slice(1).map((detector) => detector.category)) as Category[],
    keywords,
    tags: unique(tags),
  };
}

export function toGithubKeywords(keywords: string[]): string[] {
  return unique(
    keywords.map((keyword) => keyword.toLowerCase().replace(/[^a-z0-9+#.\- ]/g, "").trim()),
  )
    .filter((keyword) => keyword.length >= 2 && keyword.length <= 32)
    .slice(0, 4);
}

export function inferCategories(text: string): Category[] {
  const haystack = text.toLowerCase();
  const categories: Category[] = [];
  if (/pdf|xlsx|excel|table extraction|tabular/.test(haystack)) categories.push("pdf");
  if (/stock|finance|trading|yahoo finance|market data/.test(haystack)) categories.push("finance");
  if (/youtube|yt-dlp|subtitle|transcript/.test(haystack)) categories.push("youtube");
  if (/whisper|speech-to-text|transcription|diarization/.test(haystack)) categories.push("audio");
  if (/telegram|discord/.test(haystack)) categories.push("messenger");
  if (/scrape|crawler|playwright|browser automation|puppeteer/.test(haystack)) categories.push("web");
  if (/\bagent\b|\bllm\b|ollama/.test(haystack)) categories.push("agent");
  if (/workflow|budget|note-taking|document management/.test(haystack)) categories.push("productivity");
  return unique(categories) as Category[];
}
