import "server-only";

/**
 * One place for GitHub REST calls.
 * - With GITHUB_TOKEN set, requests carry `Authorization: Bearer …` (5,000 requests/hour).
 * - If GitHub rejects the token (401, or 403 that is not a rate limit), the token is benched for a while
 *   and the request is retried once without it (60 requests/hour per IP). Callers fall back to the
 *   built-in catalog when that fails too.
 * - The token value is never logged, returned, or sent anywhere but api.github.com.
 */

const API = "https://api.github.com";
const TOKEN_BENCH_MS = 10 * 60 * 1000;
let tokenBenchedUntil = 0;

export type GithubAuth = "token" | "anonymous";

export function githubToken(): string | null {
  if (Date.now() < tokenBenchedUntil) return null;
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token || token.length > 400 || /[\s]/.test(token)) return null;
  return token;
}

export function hasUsableGithubToken(): boolean {
  return githubToken() !== null;
}

/** Test hook. Clears the bench after a rejected token. */
export function resetGithubTokenBench() {
  tokenBenchedUntil = 0;
}

function headersFor(accept: string, token: string | null): Headers {
  const headers = new Headers({
    Accept: accept,
    "User-Agent": "openbuild-kr",
    "X-GitHub-Api-Version": "2022-11-28",
  });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return headers;
}

export function isRateLimited(response: Response): boolean {
  if (response.status === 429) return true;
  if (response.status !== 403) return false;
  return response.headers.get("x-ratelimit-remaining") === "0" || response.headers.has("retry-after");
}

function combineSignals(parent: AbortSignal | undefined, ms: number): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  return parent ? AbortSignal.any([parent, timeout]) : timeout;
}

export type GithubFetch = (input: string, init: RequestInit) => Promise<Response>;

/**
 * GET an api.github.com path such as `/repos/owner/name`. The path is built by callers from
 * validated names only. Returns the final response and which auth it used.
 */
export async function githubGet(
  path: string,
  options: { accept?: string; signal?: AbortSignal; timeoutMs?: number; fetcher?: GithubFetch } = {},
): Promise<{ response: Response; auth: GithubAuth }> {
  if (!path.startsWith("/") || path.startsWith("//")) throw new Error("github path must be relative");
  const accept = options.accept ?? "application/vnd.github+json";
  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8000;
  const token = githubToken();

  const send = (withToken: string | null) =>
    fetcher(`${API}${path}`, {
      headers: headersFor(accept, withToken),
      cache: "no-store",
      signal: combineSignals(options.signal, timeoutMs),
    });

  const first = await send(token);
  if (!token) return { response: first, auth: "anonymous" };

  const rejected = first.status === 401 || (first.status === 403 && !isRateLimited(first));
  if (!rejected) return { response: first, auth: "token" };

  tokenBenchedUntil = Date.now() + TOKEN_BENCH_MS;
  console.error("github token rejected; retrying without it", first.status);
  await first.body?.cancel().catch(() => undefined);
  return { response: await send(null), auth: "anonymous" };
}
