import { json, readGuardedJson } from "@/lib/api-json";
import { parseSubmissionInput } from "@/lib/db-input";
import { submissionRateLimit } from "@/lib/rate-limit";
import { checkPublicRepo, saveSubmission } from "@/lib/repo-stats";
import { isSupabaseConfigured } from "@/lib/supabase";

const BODY_LIMIT = 2_000;

/** POST /api/submissions { repoUrl: "https://github.com/owner/name", reason } — saved as pending. */
export async function POST(request: Request) {
  const read = await readGuardedJson(request, { limiter: submissionRateLimit, maxBytes: BODY_LIMIT });
  if (!read.ok) return read.response;

  const parsed = parseSubmissionInput(read.body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  if (!isSupabaseConfigured()) {
    return json({ error: "지금은 제보를 받을 수 없어요. 나중에 다시 시도해 주세요." }, 503);
  }

  const check = await checkPublicRepo(parsed.value.fullName, { signal: AbortSignal.timeout(6_000) });
  if (check.status === "missing") return json({ error: "공개 저장소를 찾지 못했습니다. 주소를 확인해 주세요." }, 400);
  const fullName = check.status === "public" ? check.fullName : parsed.value.fullName;

  const result = await saveSubmission({ ...parsed.value, fullName, repoUrl: `https://github.com/${fullName}` });
  if (result === "saved") return json({ ok: true, status: "pending" }, 201);
  if (result === "duplicate") return json({ ok: true, status: "pending", duplicate: true });
  if (result === "disabled") return json({ error: "지금은 제보를 받을 수 없어요. 나중에 다시 시도해 주세요." }, 503);
  return json({ error: "제보를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." }, 502);
}
