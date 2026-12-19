export type RateLimitResult = { ok: true } | { ok: false; retryAfter: number };

const IP_LIMIT = 10;
const GLOBAL_LIMIT = 60;
const WINDOW_MS = 60_000;

type LimiterOptions = {
  ipLimit?: number;
  globalLimit?: number;
  windowMs?: number;
};

function prune(hits: number[], now: number, windowMs: number): number[] {
  const cutoff = now - windowMs;
  return hits.filter((at) => at > cutoff);
}

/**
 * Platform headers are set by the edge and are not the client-supplied
 * X-Forwarded-For chain. The leftmost X-Forwarded-For value is ignored
 * because a caller can prepend it.
 */
export function clientIp(headers: Headers): string {
  const vercel = headers.get("x-vercel-forwarded-for");
  if (vercel) {
    const ip = vercel.split(",")[0]?.trim().toLowerCase();
    if (ip) return ip;
  }
  const real = headers.get("x-real-ip");
  if (real && !real.includes(",")) {
    const ip = real.trim().toLowerCase();
    if (ip) return ip;
  }
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return last.toLowerCase();
  }
  return "unknown";
}

export function createRateLimiter(options: LimiterOptions = {}) {
  const ipLimit = options.ipLimit ?? IP_LIMIT;
  const globalLimit = options.globalLimit ?? GLOBAL_LIMIT;
  const windowMs = options.windowMs ?? WINDOW_MS;
  const perIp = new Map<string, number[]>();
  let globalHits: number[] = [];

  return {
    consume(ip: string, now = Date.now()): RateLimitResult {
      globalHits = prune(globalHits, now, windowMs);
      const ipHits = prune(perIp.get(ip) ?? [], now, windowMs);
      if (globalHits.length >= globalLimit || ipHits.length >= ipLimit) {
        const oldest = Math.min(globalHits[0] ?? now, ipHits[0] ?? now);
        const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
        perIp.set(ip, ipHits);
        return { ok: false, retryAfter };
      }
      ipHits.push(now);
      globalHits.push(now);
      perIp.set(ip, ipHits);
      if (perIp.size > 5_000) {
        const oldestKey = perIp.keys().next().value;
        if (oldestKey) perIp.delete(oldestKey);
      }
      return { ok: true };
    },
  };
}

/** Shared by /api/recommend and /api/repo-detail. */
export const apiRateLimit = createRateLimiter();
export const recommendRateLimit = apiRateLimit;

/** Anonymous count events (view, bookmark, guide). Separate so they never eat the recommend budget. */
export const statsWriteRateLimit = createRateLimiter({ ipLimit: 30, globalLimit: 600 });
/** Reading public counts. */
export const statsReadRateLimit = createRateLimiter({ ipLimit: 60, globalLimit: 1_200 });
/** Repository suggestions: strict, 3 per visitor and 30 overall every 10 minutes. */
export const submissionRateLimit = createRateLimiter({ ipLimit: 3, globalLimit: 30, windowMs: 10 * 60_000 });
