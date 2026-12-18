import { isCategory, isLlmProvider, type Category, type LlmProvider } from "./types";

export type LlmCred = {
  provider: LlmProvider;
  apiKey: string;
  via: "user" | "env";
};

export type Interpretation = {
  category?: Category;
  keywords: string[];
};

const ENV_ORDER: Array<{ provider: LlmProvider; env: string }> = [
  { provider: "groq", env: "GROQ_API_KEY" },
  { provider: "gemini", env: "GEMINI_API_KEY" },
  { provider: "xai", env: "XAI_API_KEY" },
];

function cleanSecret(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed.length < 10 || trimmed.length > 400) return null;
  if (/[\r\n]/.test(trimmed)) return null;
  return trimmed;
}

export function resolveLlm(headers: Headers): LlmCred | null {
  const providerHeader = headers.get("x-llm-provider")?.trim().toLowerCase() ?? "";
  const userKey = cleanSecret(headers.get("x-llm-api-key"));
  if (isLlmProvider(providerHeader) && userKey) {
    return { provider: providerHeader, apiKey: userKey, via: "user" };
  }

  for (const candidate of ENV_ORDER) {
    const apiKey = cleanSecret(process.env[candidate.env]);
    if (apiKey) return { provider: candidate.provider, apiKey, via: "env" };
  }
  return null;
}

function messageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
      return "";
    })
    .join("");
}

export function parseJsonObject(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced?.[1] ?? text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no json");
  return JSON.parse(raw.slice(start, end + 1));
}

async function postJson(url: string, headers: HeadersInit, body: unknown): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    console.error("llm request failed", response.status);
    return null;
  }
  return response.json();
}

async function callProvider(cred: LlmCred, system: string, user: string): Promise<string | null> {
  if (cred.provider === "gemini") {
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
    const payload = await postJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        "Content-Type": "application/json",
        "x-goog-api-key": cred.apiKey,
      },
      {
        system_instruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
      },
    );
    if (!payload || typeof payload !== "object") return null;
    const parts = (payload as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }).candidates?.[0]
      ?.content?.parts;
    return parts?.map((part) => part.text ?? "").join("") || null;
  }

  const endpoint =
    cred.provider === "xai"
      ? "https://api.x.ai/v1/chat/completions"
      : cred.provider === "openrouter"
        ? "https://openrouter.ai/api/v1/chat/completions"
        : "https://api.groq.com/openai/v1/chat/completions";

  const model =
    cred.provider === "xai"
      ? process.env.XAI_MODEL?.trim() || "grok-4.7"
      : cred.provider === "openrouter"
        ? process.env.OPENROUTER_MODEL?.trim() || "google/gemini-2.5-flash"
        : process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b";

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${cred.apiKey}`,
  };
  if (cred.provider === "openrouter") {
    headers["HTTP-Referer"] = "https://github.com/Skektlqtodi/openbuild-kr";
    headers["X-Title"] = "openbuild-kr";
  }

  const payload = await postJson(endpoint, headers, {
    model,
    temperature: 0.2,
    max_tokens: 800,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  if (!payload || typeof payload !== "object") return null;
  const content = (payload as { choices?: Array<{ message?: { content?: unknown } }> }).choices?.[0]?.message?.content;
  const text = messageText(content);
  return text || null;
}

export async function interpretQuery(cred: LlmCred, query: string): Promise<Interpretation | null> {
  const system = [
    "Convert a Korean software request into GitHub search keywords.",
    "Return JSON only with keys category and keywords.",
    "category must be one of: pdf, finance, youtube, audio, web, productivity, agent, messenger, shopping.",
    "keywords must be 2 to 5 short English search terms.",
    "Do not invent a product name. Do not include API keys.",
  ].join(" ");

  try {
    const text = await callProvider(cred, system, query);
    if (!text) return null;
    const parsed = parseJsonObject(text) as { category?: unknown; keywords?: unknown };
    const keywords = Array.isArray(parsed.keywords)
      ? parsed.keywords.filter((item): item is string => typeof item === "string").slice(0, 5)
      : [];
    return {
      category: typeof parsed.category === "string" && isCategory(parsed.category) ? parsed.category : undefined,
      keywords,
    };
  } catch (error) {
    console.error("llm interpret failed", error instanceof Error ? error.name : "error");
    return null;
  }
}

export async function summarizeRepos(
  cred: LlmCred,
  repos: Array<{ fullName: string; description: string; language: string | null }>,
): Promise<Record<string, [string, string, string]> | null> {
  if (repos.length === 0) return null;
  const system = [
    "Write a Korean three-line summary for each GitHub repository.",
    "Return JSON only: {\"summaries\": {\"owner/repo\": [\"line\", \"line\", \"line\"]}}.",
    "Each line is one sentence under 90 Korean characters.",
    "Do not invent features that are not implied by the description.",
    "Do not include API keys or tokens.",
  ].join(" ");

  try {
    const text = await callProvider(
      cred,
      system,
      JSON.stringify(repos.map((repo) => ({ fullName: repo.fullName, description: repo.description, language: repo.language }))),
    );
    if (!text) return null;
    const parsed = parseJsonObject(text) as { summaries?: unknown };
    if (!parsed.summaries || typeof parsed.summaries !== "object") return null;
    const summaries: Record<string, [string, string, string]> = {};
    for (const repo of repos) {
      const value = (parsed.summaries as Record<string, unknown>)[repo.fullName];
      if (!Array.isArray(value) || value.length < 3) continue;
      const lines = value.slice(0, 3).map((line) => (typeof line === "string" ? line.trim() : ""));
      if (lines.some((line) => line.length < 8 || line.length > 180)) continue;
      summaries[repo.fullName] = [lines[0], lines[1], lines[2]];
    }
    return summaries;
  } catch (error) {
    console.error("llm summarize failed", error instanceof Error ? error.name : "error");
    return null;
  }
}
