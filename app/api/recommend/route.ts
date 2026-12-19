import { clientIp, recommendRateLimit } from "@/lib/rate-limit";
import { recommend } from "@/lib/recommend";
import {
  BodyTooLargeError,
  isJsonContentType,
  originAllowed,
  readBodyWithLimit,
} from "@/lib/request-guard";
import { parseRecommendInput } from "@/lib/types";

const BODY_LIMIT = 20_000;
const DEADLINE_MS = 14_000;
const NO_STORE = { "cache-control": "no-store" };

function json(body: unknown, status = 200, extra?: Record<string, string>) {
  return Response.json(body, { status, headers: { ...NO_STORE, ...extra } });
}

export async function POST(request: Request) {
  if (!isJsonContentType(request.headers.get("content-type"))) {
    return json({ error: "JSON 본문이 필요합니다." }, 415);
  }

  if (!originAllowed(request)) {
    return json({ error: "이 사이트에서만 요청할 수 있습니다." }, 403);
  }

  const limited = recommendRateLimit.consume(clientIp(request.headers));
  if (!limited.ok) {
    return json(
      { error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." },
      429,
      { "retry-after": String(limited.retryAfter) },
    );
  }

  let raw: string;
  try {
    raw = await readBodyWithLimit(request, BODY_LIMIT);
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return json({ error: "요청이 너무 큽니다." }, 413);
    }
    return json({ error: "JSON 본문이 필요합니다." }, 400);
  }

  if (new TextEncoder().encode(raw).byteLength > BODY_LIMIT) {
    return json({ error: "요청이 너무 큽니다." }, 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "JSON 본문이 필요합니다." }, 400);
  }

  const input = parseRecommendInput(body);
  if (!input) {
    return json({ error: "질문과 조건을 확인해 주세요." }, 400);
  }

  const signal = AbortSignal.timeout(DEADLINE_MS);
  const deadlineAt = Date.now() + DEADLINE_MS;
  try {
    const result = await recommend(input, request.headers, { signal, deadlineAt });
    return json(result);
  } catch (error) {
    if (signal.aborted || (error instanceof Error && error.name === "TimeoutError")) {
      return json({ error: "요청 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요." }, 504);
    }
    console.error("recommend failed", error instanceof Error ? error.name : "error");
    return json({ error: "추천을 만들지 못했습니다." }, 500);
  }
}
