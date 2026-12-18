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
