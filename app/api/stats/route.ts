import { json, readGuardedJson } from "@/lib/api-json";
import { parseStatEventInput, parseStatsQuery } from "@/lib/db-input";
import { clientIp, statsReadRateLimit, statsWriteRateLimit } from "@/lib/rate-limit";
import { createEventDeduper, readRepoStat, readTopStats, recordRepoEvent } from "@/lib/repo-stats";
import { isSupabaseConfigured } from "@/lib/supabase";

const BODY_LIMIT = 1_000;
// One count per visitor, repository and event every 10 minutes. Kept in memory only.
const deduper = createEventDeduper();

/** GET /api/stats?repo=owner/name or /api/stats?top=10 — anonymous public counts. */
export async function GET(request: Request) {
  const limited = statsReadRateLimit.consume(clientIp(request.headers));
  if (!limited.ok) {
    return json({ error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." }, 429, {
      "retry-after": String(limited.retryAfter),
    });
  }
  const query = parseStatsQuery(new URL(request.url).searchParams);
  if (!query) return json({ error: "repo=소유자/저장소 또는 top=숫자 중 하나를 보내 주세요." }, 400);
  if (query.kind === "repo") return json(await readRepoStat(query.fullName));
  return json(await readTopStats(query.limit));
}

/** POST /api/stats { fullName, event: "view" | "bookmark" | "guide" } */
export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  const read = await readGuardedJson(request, { limiter: statsWriteRateLimit, maxBytes: BODY_LIMIT, ip });
  if (!read.ok) return read.response;

  const input = parseStatEventInput(read.body);
  if (!input) return json({ error: "저장소 이름과 이벤트를 확인해 주세요." }, 400);

  if (!isSupabaseConfigured()) return json({ ok: true, persisted: false });
  if (!deduper.firstTime(`${ip}\n${input.fullName}\n${input.event}`)) {
    return json({ ok: true, persisted: false, repeated: true });
  }
  const persisted = await recordRepoEvent(input.fullName, input.event);
  return json({ ok: true, persisted });
}
