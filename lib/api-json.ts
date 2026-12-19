import { BodyTooLargeError, isJsonContentType, originAllowed, readBodyWithLimit } from "./request-guard";
import { clientIp, type createRateLimiter } from "./rate-limit";

const NO_STORE = { "cache-control": "no-store" };

export function json(body: unknown, status = 200, extra?: Record<string, string>): Response {
  return Response.json(body, { status, headers: { ...NO_STORE, ...extra } });
}

type Limiter = ReturnType<typeof createRateLimiter>;

/**
 * The same gate /api/recommend and /api/repo-detail use: JSON content type, same-origin only,
 * rate limit, then a streamed body read with a byte cap before JSON.parse.
 */
export async function readGuardedJson(
  request: Request,
  options: { limiter: Limiter; maxBytes: number; ip?: string },
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  if (!isJsonContentType(request.headers.get("content-type"))) {
    return { ok: false, response: json({ error: "JSON 본문이 필요합니다." }, 415) };
  }
  if (!originAllowed(request)) {
    return { ok: false, response: json({ error: "이 사이트에서만 요청할 수 있습니다." }, 403) };
  }
  const limited = options.limiter.consume(options.ip ?? clientIp(request.headers));
  if (!limited.ok) {
    return {
      ok: false,
      response: json({ error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." }, 429, {
        "retry-after": String(limited.retryAfter),
      }),
    };
  }
  let raw: string;
  try {
    raw = await readBodyWithLimit(request, options.maxBytes);
  } catch (error) {
    if (error instanceof BodyTooLargeError) return { ok: false, response: json({ error: "요청이 너무 큽니다." }, 413) };
    return { ok: false, response: json({ error: "JSON 본문이 필요합니다." }, 400) };
  }
  if (new TextEncoder().encode(raw).byteLength > options.maxBytes) {
    return { ok: false, response: json({ error: "요청이 너무 큽니다." }, 413) };
  }
  try {
    return { ok: true, body: JSON.parse(raw) as unknown };
  } catch {
    return { ok: false, response: json({ error: "JSON 본문이 필요합니다." }, 400) };
  }
}
