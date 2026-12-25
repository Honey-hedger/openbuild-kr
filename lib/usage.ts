import { seedByName } from "./seed-catalog";
import type { ProjectCard } from "./types";

/** What a visitor has to be comfortable with. Shown on cards so a non-coder can skip code libraries. */
export type Usage = "code" | "command" | "setup" | "app";

export const USAGE_LABEL: Record<Usage, string> = {
  code: "코딩 필요",
  command: "명령어로 사용",
  setup: "설치만 명령어",
  app: "코딩 없음",
};

/** Repos whose form and install line do not tell the whole story. */
const OVERRIDES: Record<string, Usage> = {
  "microsoft/PowerToys": "setup",
  "VSCodium/vscodium": "setup",
  "actualbudget/actual": "app",
  "quarto-dev/quarto-cli": "command",
  "AutoHotkey/AutoHotkey": "code",
  "continuedev/continue": "code",
  "decaporg/decap-cms": "code",
  "jupyterlab/jupyterlab": "code",
  "marimo-team/marimo": "code",
  "unclecode/crawl4ai": "code",
  "vllm-project/vllm": "code",
};

/** null when the repo is outside the reviewed catalog, because we would only be guessing. */
export function usageOf(card: Pick<ProjectCard, "id">): Usage | null {
  const seed = seedByName(card.id);
  if (!seed) return null;
  const override = OVERRIDES[seed.fullName];
  if (override) return override;
  if (seed.form === "library" || seed.form === "framework" || seed.form === "bot") return "code";
  if (/설치 파일|데스크톱 앱|앱 설치|공개 웹 버전|공식 사이트에서/.test(seed.install[0] ?? "")) return "app";
  return seed.form === "web" ? "setup" : "command";
}
