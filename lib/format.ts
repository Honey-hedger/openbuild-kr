export function formatStars(count: number): string {
  if (!Number.isFinite(count) || count < 0) return "0";
  if (count < 10000) return new Intl.NumberFormat("ko-KR").format(Math.round(count));
  const compact = Math.round(count / 1000) / 10;
  return Number.isInteger(compact) ? `${compact.toFixed(0)}만` : `${compact.toFixed(1)}만`;
}

export function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  return `${match[1]}.${match[2]}.${match[3]}`;
}

export function ageInDays(pushedAt: string, now: Date): number {
  const parsed = Date.parse(`${pushedAt.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed)) return 3650;
  return Math.floor((now.getTime() - parsed) / 86_400_000);
}

export function formatRelativeUpdated(iso: string | null, now: Date): string | null {
  if (!iso) return null;
  const days = ageInDays(iso, now);
  if (days <= 0) return "오늘 업데이트";
  if (days === 1) return "어제 업데이트";
  if (days < 14) return `${days}일 전 업데이트`;
  if (days < 60) return `${Math.round(days / 7)}주 전 업데이트`;
  if (days < 365) return `${Math.round(days / 30)}개월 전 업데이트`;
  return `${Math.round(days / 365)}년 전 업데이트`;
}

const LANGUAGE_COLORS: Record<string, string> = {
  Python: "#3572A5",
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Go: "#00ADD8",
  Rust: "#dea584",
  "C++": "#f34b7d",
  Java: "#b07219",
  Ruby: "#701516",
  Dart: "#00B4AB",
  Clojure: "#db5855",
  Svelte: "#ff3e00",
  HTML: "#e34c26",
};

export function languageColor(language: string | null): string {
  if (!language) return "#8b8f98";
  return LANGUAGE_COLORS[language] ?? "#8b8f98";
}
