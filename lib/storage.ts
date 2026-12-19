import { isSafeRepoName } from "./github-name";
import { DEFAULT_AI_TOOL, isAiTool, isLlmProvider, type AiTool, type LlmProvider } from "./types";

const LLM_KEY = "openbuild-kr:llm:v1";
const TOOL_KEY = "openbuild-kr:ai-tool";
const PREFIX = "openbuild-kr:";

const llmListeners = new Set<() => void>();
const toolListeners = new Set<() => void>();
const checkListeners = new Set<() => void>();

function emit(listeners: Set<() => void>) {
  for (const listener of listeners) listener();
}

export type StoredLlm = {
  provider: LlmProvider;
  apiKey: string;
  persistent: boolean;
};

function browserStore(kind: "local" | "session"): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function parseLlm(raw: string | null): { provider: LlmProvider; apiKey: string } | null {
  if (!raw) return null;
  try {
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
  const session = parseLlm(browserStore("session")?.getItem(LLM_KEY) ?? null);
  if (session) return { ...session, persistent: false };
  const local = parseLlm(browserStore("local")?.getItem(LLM_KEY) ?? null);
  if (local) return { ...local, persistent: true };
  return null;
}

export function writeLlm(value: { provider: LlmProvider; apiKey: string }, persist: boolean) {
  const stored = { provider: value.provider, apiKey: value.apiKey.trim() };
  const payload = JSON.stringify(stored);
  const session = browserStore("session");
  const local = browserStore("local");
  if (persist) {
    local?.setItem(LLM_KEY, payload);
    session?.removeItem(LLM_KEY);
  } else {
    session?.setItem(LLM_KEY, payload);
    local?.removeItem(LLM_KEY);
  }
  llmSnapshot = { ...stored, persistent: persist };
  llmSnapshotReady = true;
  emit(llmListeners);
}

export function clearLlm() {
  browserStore("session")?.removeItem(LLM_KEY);
  browserStore("local")?.removeItem(LLM_KEY);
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
  const value = browserStore("local")?.getItem(TOOL_KEY);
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
  browserStore("local")?.setItem(TOOL_KEY, tool);
  toolSnapshot = tool;
  emit(toolListeners);
}

function hashText(text: string): string {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}

export function checkStorageKey(projectId: string, query: string): string {
  return `openbuild-kr:checks:${encodeURIComponent(projectId)}:${hashText(query)}`;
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
  const store = browserStore("local");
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
  browserStore("local")?.setItem(checkStorageKey(projectId, query), JSON.stringify(checks));
  checkCache.set(checkStorageKey(projectId, query), checks);
  emit(checkListeners);
  emit(bookmarkListeners);
}

function wipePrefixed(store: Storage | null) {
  if (!store) return;
  const keys: string[] = [];
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index);
    if (key?.startsWith(PREFIX)) keys.push(key);
  }
  for (const key of keys) store.removeItem(key);
}

/* ---------- Bookmarks (localStorage, no account) ---------- */

const BOOKMARK_KEY = "openbuild-kr:bookmarks:v1";
const BOOKMARK_LIMIT = 200;
const EMPTY_BOOKMARKS: readonly string[] = Object.freeze([]);
const bookmarkListeners = new Set<() => void>();
let bookmarkSnapshot: readonly string[] | undefined;

export function parseBookmarks(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (typeof item === "string" && isSafeRepoName(item)) seen.add(item);
      if (seen.size >= BOOKMARK_LIMIT) break;
    }
    return [...seen];
  } catch {
    return [];
  }
}

export function subscribeBookmarks(listener: () => void) {
  bookmarkListeners.add(listener);
  return () => bookmarkListeners.delete(listener);
}

export function getBookmarksSnapshot(): readonly string[] {
  if (bookmarkSnapshot === undefined) {
    const list = parseBookmarks(browserStore("local")?.getItem(BOOKMARK_KEY) ?? null);
    bookmarkSnapshot = list.length > 0 ? list : EMPTY_BOOKMARKS;
  }
  return bookmarkSnapshot;
}

export function getBookmarksServerSnapshot(): readonly string[] {
  return EMPTY_BOOKMARKS;
}

/** Adds or removes one repo. Returns true when the repo is now saved. */
export function toggleBookmark(fullName: string): boolean {
  if (!isSafeRepoName(fullName)) return false;
  const current = getBookmarksSnapshot();
  const saved = !current.includes(fullName);
  const next = saved ? [fullName, ...current].slice(0, BOOKMARK_LIMIT) : current.filter((item) => item !== fullName);
  const store = browserStore("local");
  try {
    if (next.length > 0) store?.setItem(BOOKMARK_KEY, JSON.stringify(next));
    else store?.removeItem(BOOKMARK_KEY);
  } catch {
    // Storage full or blocked: keep the in-memory list for this visit.
  }
  bookmarkSnapshot = next.length > 0 ? next : EMPTY_BOOKMARKS;
  emit(bookmarkListeners);
  return saved;
}

/* ---------- Wizard progress (localStorage, resume after reload) ---------- */

export type WizardKind = "scratch" | "start";

export function wizardStorageKey(kind: WizardKind, scope: string): string {
  // The goal text is hashed so it is not repeated verbatim in storage keys.
  return `openbuild-kr:wizard:v1:${kind}:${hashText(scope)}`;
}

/** Reads a saved wizard record. The caller validates every field it uses. */
export function readWizard(kind: WizardKind, scope: string): Record<string, unknown> | null {
  try {
    const raw = browserStore("local")?.getItem(wizardStorageKey(kind, scope));
    if (!raw || raw.length > 4000) return null;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function writeWizard(kind: WizardKind, scope: string, value: Record<string, unknown>) {
  try {
    browserStore("local")?.setItem(wizardStorageKey(kind, scope), JSON.stringify({ ...value, savedAt: Date.now() }));
  } catch {
    // Storage full or blocked: progress simply is not resumed.
  }
}

export function clearWizard(kind: WizardKind, scope: string) {
  browserStore("local")?.removeItem(wizardStorageKey(kind, scope));
}

export function clearAllUserState() {
  wipePrefixed(browserStore("local"));
  wipePrefixed(browserStore("session"));
  bookmarkSnapshot = EMPTY_BOOKMARKS;
  llmSnapshot = null;
  llmSnapshotReady = true;
  toolSnapshot = DEFAULT_AI_TOOL;
  checkCache.clear();
  emit(llmListeners);
  emit(toolListeners);
  emit(checkListeners);
  emit(bookmarkListeners);
}
