"use client";

import { useEffect, useState } from "react";
import type { RepoStat } from "@/lib/db-input";
import { fetchRepoStat, trackRepoEvent } from "@/lib/stats-client";

const nf = new Intl.NumberFormat("ko-KR");

/**
 * Anonymous interest counts in the detail meta row. Renders nothing unless the database is
 * connected and at least one count is above zero, so without Supabase the page is unchanged.
 */
export function RepoInterest({ fullName }: { fullName: string }) {
  const [stat, setStat] = useState<RepoStat | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    trackRepoEvent(fullName, "view");
    void fetchRepoStat(fullName, controller.signal).then((value) => {
      if (!controller.signal.aborted) setStat(value);
    });
    return () => controller.abort();
  }, [fullName]);

  if (!stat) return null;
  const parts = [
    stat.views > 0 ? `조회 ${nf.format(stat.views)}` : null,
    stat.bookmarks > 0 ? `저장 ${nf.format(stat.bookmarks)}` : null,
    stat.guides > 0 ? `가이드 ${nf.format(stat.guides)}` : null,
  ].filter((part): part is string => part !== null);
  if (parts.length === 0) return null;

  return (
    <span className="tabular-nums" data-testid="repo-interest" title="이 사이트 방문자의 익명 집계">
      {parts.join(" · ")}
    </span>
  );
}

/** Counts one anonymous guide start. Renders nothing. */
export function TrackGuideStart({ fullName }: { fullName: string }) {
  useEffect(() => {
    trackRepoEvent(fullName, "guide");
  }, [fullName]);
  return null;
}
