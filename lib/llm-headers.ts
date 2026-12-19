import { readLlm } from "./storage";

export function llmRequestHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  const stored = readLlm();
  if (stored) {
    headers["x-llm-provider"] = stored.provider;
    headers["x-llm-api-key"] = stored.apiKey;
  }
  return headers;
}
