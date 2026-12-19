export class BodyTooLargeError extends Error {
  constructor() {
    super("body too large");
    this.name = "BodyTooLargeError";
  }
}

export function isJsonContentType(header: string | null): boolean {
  if (!header) return false;
  const media = header.split(";")[0]?.trim().toLowerCase();
  return media === "application/json";
}

function firstHeaderValue(value: string | null): string {
  return value?.split(",")[0]?.trim() ?? "";
}

export function originAllowed(request: Request): boolean {
  const secFetch = request.headers.get("sec-fetch-site")?.trim().toLowerCase() ?? "";
  if (secFetch && secFetch !== "same-origin" && secFetch !== "none") return false;

  const origin = request.headers.get("origin");
  if (!origin) return true;

  let sent: URL;
  try {
    sent = new URL(origin);
  } catch {
    return false;
  }
  if (sent.protocol !== "https:" && sent.protocol !== "http:") return false;

  const requestUrl = new URL(request.url);
  if (sent.origin === requestUrl.origin) return true;

  const host = firstHeaderValue(request.headers.get("x-forwarded-host")) || firstHeaderValue(request.headers.get("host"));
  if (!host || sent.host !== host) return false;
  const proto = firstHeaderValue(request.headers.get("x-forwarded-proto"));
  if (!proto) return false;
  return sent.protocol === `${proto}:`;
}

export async function readBodyWithLimit(request: Request, maxBytes: number): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new BodyTooLargeError();
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const raw = new TextDecoder().decode(merged);
  if (new TextEncoder().encode(raw).byteLength > maxBytes) throw new BodyTooLargeError();
  return raw;
}
