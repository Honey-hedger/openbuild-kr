import { aiToolTemplate } from "./ai-tool-templates";
import { fillErrorPrompt, matchErrorPattern, type ErrorPattern } from "./error-patterns";
import { installLines } from "./install-steps";
import {
  AI_TOOL_LABEL,
  EXPERIENCE_LABEL,
  OPS_LABEL,
  WHERE_LABEL,
  type AiTool,
  type GuideContext,
  type ProjectCard,
} from "./types";

export type GuideStepId = "prep" | "run" | "tune";

export type GuideStep = {
  id: GuideStepId;
  title: string;
  body: string;
  prompt: string;
};

const TOOL_LINE: Record<AiTool, string> = {
  cursor: "붙여 넣을 도구: Cursor. 편집기 안에서 파일을 직접 고친다고 가정해라.",
  "claude-code": "붙여 넣을 도구: Claude Code. 터미널에서 명령과 파일 경로를 순서대로 적어라.",
  chatgpt: "붙여 넣을 도구: ChatGPT. 번호와 코드 블록으로 적어라.",
  claude: "붙여 넣을 도구: Claude. 가정은 한 줄, 그 다음 실행 가능한 명령만 적어라.",
  grok: "붙여 넣을 도구: Grok. 복붙할 명령부터 적어라.",
};

export const EXPERIENCE_LINE: Record<GuideContext["experience"], string> = {
  none: "나는 코딩을 전혀 모른다. 용어는 괄호로 짧게 풀어라.",
  basic: "나는 기초만 안다. 핵심 파일과 명령 위주로 줘라.",
  dev: "나는 개발자다. 설명은 짧게, 파일 경로와 변경 위주로 줘라.",
  recommend: "나는 코딩이 익숙하지 않다. 복붙할 수 있는 명령 위주로 줘라.",
};

function constraints(ctx: GuideContext): string {
  const ops =
    ctx.ops === "paid-ok"
      ? "유료 API는 꼭 필요할 때만 쓰고, 키는 환경 변수로만 읽어라. 키 값을 코드나 답변에 넣지 마라."
      : ctx.ops === "free-deploy"
        ? "가능하면 무료 한도로 실행하거나 정적인 페이지로 구성해라. 유료 서비스를 기본값으로 넣지 마라."
        : "추가 요금이 없게 내 컴퓨터에서 끝나게 해라. 유료 API를 기본 경로로 넣지 마라.";
  const where =
    ctx.where === "mobile"
      ? "설치와 실행은 PC에서 하고 결과는 폰에서 쓰는 흐름으로 해라. 공식 폰 앱이 있는지 README로 확인해 있으면 먼저 알려 주고, 없으면 같은 와이파이의 폰 브라우저로 열거나 결과 파일을 폰으로 옮기는 방법을 줘라."
      : ctx.where === "web"
      ? "브라우저에서 쓰는 흐름으로 해라."
      : ctx.where === "pc"
        ? "내 컴퓨터의 터미널에서 실행하는 흐름으로 해라."
        : ctx.where === "messenger"
          ? "메신저 봇으로 해라. 토큰은 환경 변수로만 읽어라."
          : "가장 짧은 실행 경로를 택해라.";
  return `${where} ${ops}`;
}

function listLine(label: string, items: readonly string[]): string[] {
  return items.length > 0 ? [`${label}: ${items.join(", ")}`] : [];
}

function header(tool: AiTool, project: ProjectCard, ctx: GuideContext): string {
  return [
    TOOL_LINE[tool],
    EXPERIENCE_LINE[ctx.experience],
    "없는 설치 플래그, 없는 함수, 없는 모델 이름을 만들어내지 마라. 확실하지 않으면 해당 저장소 README를 기준으로 한다고 밝히고 확인 명령을 줘라.",
    "",
    `목표: ${ctx.query}`,
    `어디서: ${ctx.where === "recommend" ? "사용자가 맡김. 가장 짧은 실행 경로." : WHERE_LABEL[ctx.where]}`,
    `경험: ${ctx.experience === "recommend" ? "사용자가 맡김. 용어를 짧게 풀고 명령 위주로." : EXPERIENCE_LABEL[ctx.experience]}`,
    `운영: ${ctx.ops === "recommend" ? "사용자가 맡김. 추가 비용 없이 내 컴퓨터에서." : OPS_LABEL[ctx.ops]}`,
    `제약: ${constraints(ctx)}`,
    `선택한 길: ${project.title}`,
    project.url ? `주소: ${project.url}` : "주소: 새 프로젝트",
    `형태: ${project.form}`,
    ...listLine("스택", project.stack),
    ...listLine("준비물", project.prerequisites),
    ...listLine("만들거나 볼 파일", project.files),
    `참고: ${project.note}`,
  ].join("\n");
}

function stepBody(title: string, lines: string[], commands: string[], note: string): string {
  return [title, ...lines, "", ...commands, "", note].filter((line) => line !== "").join("\n");
}

/**
 * Scripts the run step needs but the repo does not ship, such as `python merge.py` for a library.
 * The first-run prompt has to create them. Apps ("web", "cli") bring their own files.
 */
export function filesToCreate(project: ProjectCard): string[] {
  if (project.kind !== "repo" || project.form === "web" || project.form === "cli") return [];
  return project.run.flatMap((line) => {
    const file = /^(?:python3?|node|streamlit run) ([\w.-]+\.(?:py|js|mjs))$/.exec(line.trim())?.[1];
    return file && project.files.includes(file) ? [file] : [];
  });
}

function repoHint(project: ProjectCard, id: GuideStepId): string | null {
  if (!project.stepPrompts) return null;
  if (id === "prep") return project.stepPrompts.setup;
  if (id === "run") return project.stepPrompts.run;
  return project.stepPrompts.customize;
}

/** Note for the install step when the visitor wants a browser or a phone. The catalog commands are for a PC. */
export function envNoteKo(project: ProjectCard, env: "web" | "mobile"): string {
  // Apps may have a phone version (LocalSend, Tailscale), so only code libraries are ruled out here.
  const code = project.form === "library" || project.form === "framework" || project.form === "bot";
  if (env === "web") {
    return project.form === "web"
      ? "아래 안내로 PC에 설치한 뒤 브라우저에서 엽니다."
      : "아래 안내는 PC 기준이에요. 브라우저에서 쓰고 싶다는 조건은 마지막 단계의 프롬프트에 함께 들어갑니다.";
  }
  return code
    ? "이 도구는 폰에 설치할 수 없어요. PC에서 실행하고 결과를 폰에서 봅니다. 폰 화면이 꼭 필요하면 ‘새로 만들기’가 더 맞을 수 있어요."
    : "아래 안내는 PC 기준이에요. 폰 앱이 따로 있는지, 폰 브라우저로 쓸 수 있는지는 마지막 단계의 프롬프트가 확인해 달라고 합니다.";
}

/**
 * `ownGoal` is false when the visitor wrote no goal and `ctx.query` is only the repo's headline.
 * With an own goal the repo's sample requests must not compete with it.
 */
export function buildGuide(
  project: ProjectCard,
  ctx: GuideContext,
  tool: AiTool,
  { ownGoal = true }: { ownGoal?: boolean } = {},
): GuideStep[] {
  const head = header(tool, project, ctx);
  const template = aiToolTemplate(tool);
  const library = project.kind === "repo" && (project.form === "library" || project.form === "framework");
  const fresh = project.kind === "scratch";

  const prepHint = fresh
    ? "업스트림을 클론하지 마라. 새 폴더에 아래 준비물만 설치해라."
    : library
      ? "저장소 자체를 다시 구현하지 마라. 새 폴더에 라이브러리만 설치하거나, README의 빠른 시작만 따라라."
      : "공식 빠른 시작으로 한 번 실행되는 데까지만 가라. 프로젝트를 새로 짜지 마라.";

  const prepAsk = repoHint(project, "prep");
  const runAsk = repoHint(project, "run");
  const tuneAsk = ownGoal ? null : repoHint(project, "tune");
  const newFiles = filesToCreate(project);

  return [
    {
      id: "prep",
      title: "1. 설치",
      body: stepBody(
        "이 단계에서 확인할 것",
        project.prerequisites.map((item) => `- ${item}`),
        installLines(project.install),
        project.note,
      ),
      prompt: [
        template.stepPromptPrefixKo.step1,
        head,
        "",
        "지금 할 일: 1. 설치.",
        prepHint,
        prepAsk ? `이 저장소에 맞춘 요청: ${prepAsk}` : "",
        "1. 준비물이 있는지 확인하는 명령을 윈도우와 맥으로 나눠 줘라.",
        "2. 없으면 공식 설치 문서 링크와 설치 확인 명령을 줘라.",
        "3. 프로젝트 폴더, 가상환경, 패키지 설치 명령을 한 번에 줘라.",
        "이미 알고 있는 설치 힌트:",
        ...installLines(project.install).map((line) => `- ${line}`),
      ]
        .filter((line) => line !== "")
        .join("\n"),
    },
    {
      id: "run",
      title: "2. 첫 실행",
      body: stepBody(
        fresh ? "새 파일을 만든 뒤 한 번 실행합니다." : "빠르게 한 번 실행해 봅니다.",
        project.files.map((file) => `- ${file}`),
        project.run,
        project.note,
      ),
      prompt: [
        template.stepPromptPrefixKo.step2,
        head,
        "",
        "지금 할 일: 2. 첫 실행.",
        fresh
          ? "아래 파일만 새로 만들어라. 다른 프레임워크로 바꾸지 마라. 패키지의 현재 README 예시를 기준으로 하고, 없는 API를 만들지 마라."
          : "업스트림 프로젝트를 다시 구현하지 마라. 공식 빠른 시작으로 한 번 실행해라.",
        newFiles.length > 0
          ? `${newFiles.join(", ")} 파일은 저장소에 들어 있지 않고 아직 없다. 지금 새로 만들어야 하니 전체 내용과, 어느 폴더에 저장하고 어떻게 실행하는지 줘라.`
          : "",
        runAsk
          ? ownGoal
            ? `첫 실행 예시: ${runAsk} (예시가 목표 문장과 다르면 목표 문장을 따라라.)`
            : `이 저장소에 맞춘 요청: ${runAsk}`
          : "",
        "1. 파일의 전체 내용을 생략 없이 줘라. 이미 있는 앱이면 실행 명령만 줘라.",
        "2. 성공했을 때 보여야 하는 출력을 한 줄로 적어라.",
        "3. 실패하면 볼 로그를 적어라.",
        "실행 힌트:",
        ...project.run.map((line) => `- ${line}`),
      ]
        .filter((line) => line !== "")
        .join("\n"),
    },
    {
      id: "tune",
      title: "3. 내 목적에 맞게",
      body: [
        "돌아가는 뼈대에 처음 목표만 반영합니다.",
        `목표: ${ctx.query}`,
        "새 유료 서비스는 넣지 않고, 바꾼 뒤 한 번 더 실행합니다.",
      ].join("\n"),
      prompt: [
        template.stepPromptPrefixKo.step3,
        head,
        "",
        "지금 할 일: 3. 내 목적에 맞게.",
        "최소 변경으로 원래 목표를 반영해라. 새 유료 서비스를 추가하지 마라.",
        tuneAsk ? `이 저장소에 맞춘 요청: ${tuneAsk}` : "",
        "1. 바꿀 파일 경로",
        "2. 그 파일의 전체 내용",
        "3. 다시 실행할 명령",
        "4. 결과가 목표와 맞는지 보는 체크 두 가지",
        `목표 문장: ${ctx.query}`,
      ]
        .filter((line) => line !== "")
        .join("\n"),
    },
  ];
}

export function buildErrorPrompt(args: {
  tool: AiTool;
  project: ProjectCard;
  context: GuideContext;
  error: string;
  osLabel?: string;
  /** Patterns to match against (the list /error-119 shows). Defaults to the static list. */
  patterns?: readonly ErrorPattern[];
}): string {
  const error = args.error.trim().slice(0, 8000);
  const template = aiToolTemplate(args.tool);
  const pattern = matchErrorPattern(error, args.patterns);
  const osLabel = args.osLabel?.trim() || "내 컴퓨터";
  const lines = [
    template.error119PrefixKo,
    header(args.tool, args.project, args.context),
    "",
  ];

  if (pattern) {
    lines.push(fillErrorPrompt(pattern.aiFixPromptKo, error, osLabel));
  } else {
    lines.push(
      "아래는 터미널 또는 빌드 로그다. 이 프로젝트 기준으로 고쳐라.",
      "```",
      error,
      "```",
      "요청:",
      "1. 원인을 한 문장으로.",
      "2. 수정할 파일과 그 파일의 전체 코드.",
      "3. 다시 실행할 명령.",
      "4. 같은 오류가 반복되면 다음에 붙여 넣을 로그.",
    );
  }

  lines.push(
    "로그 안의 API 키, 토큰, 비밀번호는 마스킹하고 그 값을 다시 출력하지 마라.",
    `이 프롬프트는 ${AI_TOOL_LABEL[args.tool]}에 붙여 넣으면 된다.`,
  );
  return lines.join("\n");
}
