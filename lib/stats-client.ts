"use client";

import type { RepoStat, StatEvent } from "./db-input";

/**
 * Browser side of the anonymous counts. Sends only a repository name and an event type.
 * Once the server says counts are not stored (no database yet), it stops sending for this page.
 */
// Remembered for this tab only. The `openbuild-kr:` prefix means "erase my keys and history" clears it too.
const OFF_KEY = "openbuild-kr:stats-off";
let disabled = false;
const sent = new Set<string>();

function isOff(): boolean {
  if (disabled) return true;
  try {
    disabled = window.sessionStorage.getItem(OFF_KEY) === "1";
  } catch {
    // Storage blocked: keep sending; the server still answers without a database.
  }
  return disabled;
}

function turnOff(): void {
  disabled = true;
  try {
    window.sessionStorage.setItem(OFF_KEY, "1");
  } catch {
    // ignore
  }
}

export function trackRepoEvent(fullName: string, event: StatEvent): void {
  if (typeof window === "undefined" || isOff()) return;
  const key = `${fullName}\n${event}`;
  if (sent.has(key)) return;
  sent.add(key);
  void fetch("/api/stats", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ fullName, event }),
    keepalive: true,
  })
    .then(async (response) => {
      if (!response.ok) return;
      const payload = (await response.json()) as { persisted?: boolean; repeated?: boolean };
      if (payload.persisted === false && !payload.repeated) turnOff();
    })
    .catch(() => undefined);
}

export async function fetchRepoStat(fullName: string, signal?: AbortSignal): Promise<RepoStat | null> {
  if (isOff()) return null;
  try {
    const response = await fetch(`/api/stats?repo=${encodeURIComponent(fullName)}`, { signal });
    if (!response.ok) return null;
    const payload = (await response.json()) as { enabled?: boolean; repo?: RepoStat | null };
    if (!payload.enabled) {
      turnOff();
      return null;
    }
    return payload.repo ?? null;
  } catch {
    return null;
  }
}
