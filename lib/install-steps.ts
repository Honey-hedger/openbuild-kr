import { publicRepoUrl } from "./github-name";
import type { ProjectCard } from "./types";

/** One row of the install or first-run list: a command to copy, or a sentence to follow. */
export type InstallStep =
  | { kind: "command"; text: string }
  | { kind: "text"; text: string; href?: string }
  | { kind: "activate"; windows: string; mac: string };

/** Works in both PowerShell and the old command prompt. */
export const ACTIVATE_WINDOWS = ".venv\\Scripts\\activate";
export const ACTIVATE_MAC = "source .venv/bin/activate";
const CREATE_VENV = /-m venv \.venv\b/;

/** Catalog lines mix commands with Korean instructions. Only real commands get a copy button. */
export function isCommand(line: string): boolean {
  return !/[가-힣]/.test(line);
}

/** Adds the missing "turn the virtual environment on" step and links "GitHub Releases" to the real page. */
export function installSteps(lines: readonly string[], project: Pick<ProjectCard, "kind" | "id">): InstallStep[] {
  return lines.flatMap((line): InstallStep[] => {
    if (!isCommand(line)) {
      const url = project.kind === "repo" && /GitHub Releases/.test(line) ? publicRepoUrl(project.id) : null;
      return [{ kind: "text", text: line, ...(url ? { href: `${url}/releases` } : {}) }];
    }
    const command: InstallStep = { kind: "command", text: line };
    return CREATE_VENV.test(line)
      ? [command, { kind: "activate", windows: ACTIVATE_WINDOWS, mac: ACTIVATE_MAC }]
      : [command];
  });
}

/** The same lines for prompts and rule files, where everything is plain text. */
export function installLines(lines: readonly string[]): string[] {
  return lines.flatMap((line) =>
    CREATE_VENV.test(line) ? [line, `가상환경 켜기: 윈도우 ${ACTIVATE_WINDOWS} / 맥·리눅스 ${ACTIVATE_MAC}`] : [line],
  );
}
