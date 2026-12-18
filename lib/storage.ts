import { DEFAULT_AI_TOOL, isAiTool, isLlmProvider, type AiTool, type LlmProvider } from "./types";

const LLM_KEY = "openbuild-kr:llm:v1";
const TOOL_KEY = "openbuild-kr:ai-tool";

const llmListeners = new Set<() => void>();
const toolListeners = new Set<() => void>();
const checkListeners = new Set<() => void>();

function emit(listeners: Set<() => void>) {
  for (const listener of listeners) listener();
}

export type StoredLlm = {
  provider: LlmProvider;
  apiKey: string;
};

function memory(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

let llmSnapshot: StoredLlm | null | undefined;
let llmSnapshotReady = false;

export function subscribeLlm(listener: () => void) {
  llmListeners.add(listener);
  return () => llmListeners.delete(listener);
}

export function getLlmSnapshot(): LlmProvider | null {
  if (!llmSnapshotReady) {
    llmSnapshot = readLlm();
    llmSnapshotReady = true;
  }
  return llmSnapshot?.provider ?? null;
}

export function getLlmServerSnapshot(): LlmProvider | null {
  return null;
}

export function readLlm(): StoredLlm | null {
  const store = memory();
  if (!store) return null;
  try {
    const raw = store.getItem(LLM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { provider?: unknown; apiKey?: unknown };
    if (typeof parsed.provider !== "string" || !isLlmProvider(parsed.provider)) return null;
    if (typeof parsed.apiKey !== "string") return null;
    const apiKey = parsed.apiKey.trim();
    if (apiKey.length < 10 || apiKey.length > 400 || /[\r\n]/.test(apiKey)) return null;
    return { provider: parsed.provider, apiKey };
  } catch {
    return null;
  }
}

export function writeLlm(value: StoredLlm) {
  const stored = { provider: value.provider, apiKey: value.apiKey.trim() };
  memory()?.setItem(LLM_KEY, JSON.stringify(stored));
  llmSnapshot = stored;
  llmSnapshotReady = true;
  emit(llmListeners);
}

export function clearLlm() {
  memory()?.removeItem(LLM_KEY);
  llmSnapshot = null;
  llmSnapshotReady = true;
  emit(llmListeners);
}

let toolSnapshot: AiTool | undefined;

export function subscribeAiTool(listener: () => void) {
  toolListeners.add(listener);
  return () => toolListeners.delete(listener);
}

export function readAiTool(): AiTool | null {
  const value = memory()?.getItem(TOOL_KEY);
  return value && isAiTool(value) ? value : null;
}

export function getAiToolSnapshot(): AiTool {
  if (toolSnapshot === undefined) toolSnapshot = readAiTool() ?? DEFAULT_AI_TOOL;
  return toolSnapshot;
}

export function getAiToolServerSnapshot(): AiTool {
  return DEFAULT_AI_TOOL;
}

export function writeAiTool(tool: AiTool) {
  memory()?.setItem(TOOL_KEY, tool);
  toolSnapshot = tool;
  emit(toolListeners);
}

export function checkStorageKey(projectId: string, query: string): string {
  let hash = 0;
  for (let index = 0; index < query.length; index += 1) {
    hash = (hash * 31 + query.charCodeAt(index)) >>> 0;
  }
  return `openbuild-kr:checks:${encodeURIComponent(projectId)}:${hash.toString(36)}`;
}

export type StepChecks = {
  prep: boolean;
  run: boolean;
  tune: boolean;
};

export const EMPTY_CHECKS: StepChecks = { prep: false, run: false, tune: false };
const checkCache = new Map<string, StepChecks>();

export function subscribeChecks(listener: () => void) {
  checkListeners.add(listener);
  return () => checkListeners.delete(listener);
}

export function getChecksServerSnapshot(): StepChecks {
  return EMPTY_CHECKS;
}

export function getChecksSnapshot(projectId: string, query: string): StepChecks {
  const key = checkStorageKey(projectId, query);
  const cached = checkCache.get(key);
  if (cached) return cached;
  const value = readChecks(projectId, query);
  const stable = value.prep || value.run || value.tune ? value : EMPTY_CHECKS;
  checkCache.set(key, stable);
  return stable;
}

export function readChecks(projectId: string, query: string): StepChecks {
  const store = memory();
  if (!store) return EMPTY_CHECKS;
  try {
    const parsed = JSON.parse(store.getItem(checkStorageKey(projectId, query)) ?? "") as Partial<StepChecks>;
    return {
      prep: parsed.prep === true,
      run: parsed.run === true,
      tune: parsed.tune === true,
    };
  } catch {
    return EMPTY_CHECKS;
  }
}

export function writeChecks(projectId: string, query: string, checks: StepChecks) {
  memory()?.setItem(checkStorageKey(projectId, query), JSON.stringify(checks));
  checkCache.set(checkStorageKey(projectId, query), checks);
  emit(checkListeners);
}
