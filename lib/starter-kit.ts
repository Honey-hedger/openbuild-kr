import { installLines } from "./install-steps";
import type { AiTool, ProjectCard } from "./types";

export type StarterKind = "claude" | "cursor" | "generic";

export const STARTER_KINDS: Array<{ id: StarterKind; label: string; filename: string }> = [
  { id: "claude", label: "CLAUDE.md", filename: "CLAUDE.md" },
  { id: "cursor", label: ".cursorrules", filename: ".cursorrules" },
  { id: "generic", label: "범용 AI 지시문", filename: "AI-INSTRUCTIONS.md" },
];

/** Chat tools have no project folder: the rules go into the conversation, before the first prompt. */
export function isChatTool(tool: AiTool | null): boolean {
  return tool === "chatgpt" || tool === "claude" || tool === "grok";
}

export function starterHint(tool: AiTool | null, filename: string, action: "copy" | "download"): string {
  if (isChatTool(tool)) {
    return action === "copy"
      ? "복사했어요. 새 채팅에 먼저 붙여 넣어 보내고, 다음 단계의 프롬프트를 같은 채팅에 이어서 보내세요."
      : `내려받았어요. 새 채팅에 ${filename} 파일을 첨부해 보내고, 다음 단계의 프롬프트를 이어서 보내세요.`;
  }
  return action === "copy"
    ? `복사했어요. 이제 프로젝트 폴더에 ${filename} 파일로 붙여넣으세요.`
    : `내려받았어요. ${filename} 파일을 프로젝트 폴더 맨 위로 옮겨 두세요.`;
}

function headerFor(kind: StarterKind): string {
  if (kind === "claude") return "이 파일은 Claude Code가 저장소를 다룰 때 읽는 규칙이다.";
  if (kind === "cursor") return "이 파일은 Cursor가 이 폴더에서 코드를 고칠 때 따르는 규칙이다.";
  return "이 파일은 Cursor, Claude Code, ChatGPT, Claude, Grok에 같이 붙여 넣는 범용 지시문이다.";
}

export function buildStarterKit(project: ProjectCard, kind: StarterKind): string {
  const repoLine = project.url ? `저장소: ${project.url}` : "저장소: 새로 만드는 작은 프로젝트";
  return [
    `# ${project.title}`,
    "",
    headerFor(kind),
    "도구마다 역할을 나누지 말고, 아래 규칙을 그대로 따른다.",
    "",
    "## 목표",
    project.headlineKo || project.summaryKo[0],
    project.useCaseKo ? `쓰임: ${project.useCaseKo}` : "",
    repoLine,
    "",
    "## 스택",
    ...project.stack.map((item) => `- ${item}`),
    "",
    "## 준비물",
    ...project.prerequisites.map((item) => `- ${item}`),
    project.setupMinutes ? `- 예상 준비 시간: 약 ${project.setupMinutes}분` : "",
    "",
    "## 설치 힌트",
    ...installLines(project.install).map((item) => `- ${item}`),
    "",
    "## 실행 힌트",
    ...project.run.map((item) => `- ${item}`),
    "",
    "## 초보 안전 규칙",
    "- 없는 설치 플래그, 없는 함수, 없는 모델 이름을 만들지 마라.",
    "- 확실하지 않으면 해당 저장소 README의 현재 빠른 시작을 기준으로 확인 명령을 줘라.",
    "- API 키, 토큰, 비밀번호는 환경 변수로만 읽고 코드·로그·답변에 넣지 마라.",
    "- 로그인, 결제, 실주문, 캡차 우회는 하지 마라.",
    "- 파일을 지우거나 시스템 설정을 바꾸기 전에 먼저 물어봐라.",
    `- 참고: ${project.note}`,
    project.watchoutKo ? `- 주의: ${project.watchoutKo}` : "",
  ]
    .filter((line) => line !== "")
    .join("\n");
}
