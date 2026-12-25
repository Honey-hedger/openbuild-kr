import { aiToolTemplate } from "./ai-tool-templates";
import { classifyQuery } from "./classify";
import { installLines } from "./install-steps";
import { buildScratch } from "./scratch";
import type { StarterKind } from "./starter-kit";
import { EXPERIENCE_LINE } from "./guide";
import { AI_TOOL_LABEL, type AiTool, type ExperienceChoice, type Ops, type ProjectCard, type Where } from "./types";

/** Where the new project runs. Mobile means a phone-first web app (PWA), not a native store app. */
export const SCRATCH_ENVS = ["web", "pc", "mobile"] as const;
export type ScratchEnv = (typeof SCRATCH_ENVS)[number];

export const SCRATCH_COSTS = ["free-local", "free-deploy", "paid-ok"] as const;
export type ScratchCost = (typeof SCRATCH_COSTS)[number];

export const SCRATCH_ENV_OPTIONS: Array<{ id: ScratchEnv; label: string; hint: string }> = [
  { id: "web", label: "웹", hint: "브라우저에서 여는 화면" },
  { id: "pc", label: "PC", hint: "내 컴퓨터에서 돌리는 스크립트" },
  { id: "mobile", label: "모바일", hint: "폰 홈 화면에 추가하는 웹앱" },
];

export const SCRATCH_COST_OPTIONS: Array<{ id: ScratchCost; label: string; hint: string }> = [
  { id: "free-local", label: "무료 · 내 기기에서만", hint: "인터넷에 올리지 않아요" },
  { id: "free-deploy", label: "무료 · 웹에 배포", hint: "무료 한도 안에서 공개" },
  { id: "paid-ok", label: "유료 API 조금 OK", hint: "키는 서버에만 둬요" },
];

export type ScratchPlan = {
  query: string;
  env: ScratchEnv;
  cost: ScratchCost;
  title: string;
  stackLabel: string;
  stack: string[];
  mvp: string[];
  folders: string[];
  install: string[];
  run: string[];
  deployKo: string;
  security: string[];
  difficulty: ProjectCard["difficulty"];
  setupMinutes: number;
};

const NEXT_STACK = ["Next.js (App Router)", "TypeScript", "Tailwind CSS"];

function isPythonCore(core: ProjectCard): boolean {
  return core.stack.some((item) => item.startsWith("Python"));
}

function corePackages(core: ProjectCard): string[] {
  return core.stack.filter((item) => !item.startsWith("Python") && item !== "브라우저" && item !== "HTML 파일 하나");
}

/** Guesses a default environment from the wording only. The user still confirms it in step 1. */
export function inferScratchEnv(query: string): ScratchEnv {
  const text = query.toLowerCase();
  if (/모바일|폰|스마트폰|아이폰|안드로이드|앱으로|mobile|ios|android|pwa/.test(text)) return "mobile";
  if (/웹|사이트|홈페이지|페이지|브라우저|대시보드|랜딩|web|site/.test(text)) return "web";
  return "pc";
}

export function envToWhere(env: ScratchEnv): Where {
  return env === "pc" ? "pc" : "web";
}

export function parseScratchEnv(value: string | null | undefined): ScratchEnv | null {
  return value && (SCRATCH_ENVS as readonly string[]).includes(value) ? (value as ScratchEnv) : null;
}

export function cleanGoal(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.replace(/[\u0000-\u001F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 400);
}

function deployLine(env: ScratchEnv, cost: ScratchCost, streamlit: boolean): string {
  if (cost === "free-local") {
    return env === "pc"
      ? "인터넷에 올리지 않고 내 컴퓨터에서만 실행합니다."
      : "인터넷에 올리지 않고 내 컴퓨터에서 띄워, 같은 와이파이의 폰이나 PC로 확인합니다.";
  }
  if (cost === "free-deploy") {
    if (env === "pc") return "웹에 공개하는 대신 GitHub에 올려 다른 PC에서도 받아 쓰게 합니다.";
    return streamlit
      ? "무료 한도 안에서 Python 앱을 웹에 올립니다. 비밀 키는 호스팅 서비스의 비밀값 설정에만 넣습니다."
      : "무료 한도 안에서 웹에 올립니다. 비밀 키는 호스팅 서비스의 비밀값 설정에만 넣습니다.";
  }
  return "유료 API는 서버 쪽에서만 부르고, 키는 코드에 쓰지 않습니다. 사용량 한도를 먼저 걸어 둡니다.";
}

function securityRules(env: ScratchEnv, cost: ScratchCost): string[] {
  const rules = [
    "API 키·토큰·비밀번호는 .env 파일이나 호스팅 환경 변수로만 읽고, 코드·로그·답변에 쓰지 않는다.",
    ".env, .env.local, 비밀값 파일은 처음부터 .gitignore에 넣는다.",
    "사용자 입력과 업로드 파일은 길이·크기·형식을 먼저 검사한다.",
    "외부 요청에는 제한 시간을 두고, 실패하면 사람이 읽을 수 있는 한국어 오류를 보여 준다.",
    "로그인, 결제, 실제 주문, 캡차 우회는 MVP에 넣지 않는다.",
    "파일 삭제나 시스템 설정 변경은 먼저 사용자에게 묻는다.",
  ];
  if (env !== "pc") {
    rules.push("HTML을 문자열로 끼워 넣지 않고 프레임워크의 텍스트 렌더링만 쓴다.");
  }
  if (cost === "paid-ok") {
    rules.push("유료 API 호출은 서버에서만 하고, 요청 횟수 제한을 둔다. 브라우저 번들에 키가 들어가면 안 된다.");
  }
  return rules;
}

/** First features for goals that keep records. Order matters: the more specific word wins. */
const RECORD_FEATURES: Array<[RegExp, string[]]> = [
  [/출석|출결/, ["이름 추가·삭제", "날짜별로 출석·지각·결석 누르기", "사람별·날짜별로 모아 보기"]],
  [/가계부|지출|용돈|장부/, ["날짜·금액·분류 적기", "이번 달 합계 보기", "분류별 합계 보기"]],
  [/재고|비품|물품/, ["물건 이름과 수량 적기", "들어오고 나갈 때 수량 바꾸기", "수량이 적은 물건 표시하기"]],
  [/예약/, ["날짜·시간·이름 적기", "겹치는 시간 막기", "날짜별로 보기"]],
  [/할\s*일|투두|todo|습관|일정/i, ["항목 추가·삭제", "끝낸 항목 체크하기", "날짜별로 보기"]],
  [/일기|메모|독서|기록/, ["날짜와 내용 적기", "고치기·삭제", "날짜나 낱말로 찾기"]],
];

/** null when the goal is not about keeping records. */
function featuresFor(query: string): string[] | null {
  return RECORD_FEATURES.find(([pattern]) => pattern.test(query))?.[1] ?? null;
}

function storageLine(env: ScratchEnv, cost: ScratchCost, streamlit: boolean): string {
  const backup = "CSV 파일로 내려받는 버튼을 둔다";
  if (env === "pc" || streamlit) {
    const hosted =
      streamlit && cost === "free-deploy"
        ? " 무료 호스팅은 다시 시작하면 이 파일이 지워질 수 있으니 CSV로 다시 올리는 버튼도 둔다."
        : "";
    return `저장: SQLite 파일(data.db) 하나에 저장해 껐다 켜거나 새로 고쳐도 남게 하고, ${backup}.${hosted}`;
  }
  return `저장: 이 기기의 브라우저 저장소(IndexedDB)에 저장해 새로 고쳐도 남게 하고, ${backup}. 다른 기기와는 공유되지 않는다고 화면에 적는다.`;
}

export function buildScratchPlan(rawQuery: string, env: ScratchEnv, cost: ScratchCost): ScratchPlan {
  const query = cleanGoal(rawQuery) || "한 가지 일을 처리하는 작은 도구";
  const ops: Ops = cost;
  const core = buildScratch({ query, where: envToWhere(env), experience: "none", ops }, classifyQuery(query));
  const python = isPythonCore(core);
  const packages = corePackages(core);
  const coreText = core.headlineKo ?? core.summaryKo[0];
  const features = featuresFor(query);
  // The fallback texts describe a script. On the web or a phone, or for a known kind of record app, the goal says it better.
  const generic = features !== null || (env !== "pc" && /스크립트|파이썬|폴더/.test(coreText));
  const coreSummary = generic ? query : coreText;

  let stack: string[];
  let stackLabel: string;
  let folders: string[];
  let install: string[];
  let run: string[];
  let streamlit = false;

  if (env === "pc") {
    stack = core.stack;
    stackLabel = python ? `Python${packages.length > 0 ? ` + ${packages.slice(0, 2).join(" + ")}` : ""}` : stack.join(" + ");
    folders = [
      "my-project/",
      ...core.files.map((file) => `  ${file}`),
      ...(core.files.includes(".env.example") ? [] : ["  .env.example        비밀값 이름만 (값은 비움)"]),
      "  .gitignore          .env, .venv, output/ 제외",
      "  README.md           설치·실행 3줄",
    ];
    install = core.install;
    run = core.run;
  } else if (env === "web" && python && core.form !== "bot") {
    streamlit = true;
    const extra = packages.filter((item) => item !== "Streamlit");
    stack = ["Python 3.11+", "Streamlit", ...extra];
    stackLabel = extra[0] ? `Python + Streamlit + ${extra[0]}` : "Python + Streamlit";
    folders = [
      "my-app/",
      "  app.py              화면 하나 (입력 → 결과)",
      "  core/               처리 로직 (화면과 분리)",
      "  requirements.txt    버전 고정",
      "  .streamlit/secrets.toml   비밀값 (git 제외)",
      "  .gitignore",
      "  README.md",
    ];
    const pipArgs = core.install
      .filter((line) => line.startsWith("pip install "))
      .flatMap((line) => line.slice("pip install ".length).split(/\s+/))
      .filter((arg) => arg && !arg.startsWith("-") && arg !== "streamlit");
    const other = core.install.filter((line) => !line.startsWith("pip install ") && !line.includes("venv"));
    const checks = other.filter((line) => /-?-version$/.test(line));
    const after = other.filter((line) => !checks.includes(line));
    install = [...checks, "python -m venv .venv", `pip install ${["streamlit", ...pipArgs].join(" ")}`, ...after];
    run = ["streamlit run app.py"];
  } else {
    stack = env === "mobile" ? [...NEXT_STACK, "PWA 매니페스트"] : NEXT_STACK;
    stackLabel = env === "mobile" ? "Next.js + TypeScript (PWA)" : "Next.js + TypeScript";
    folders = [
      "my-app/",
      "  app/page.tsx              첫 화면 (입력 → 결과)",
      "  app/api/run/route.ts      서버 처리 · 비밀값은 여기서만",
      "  lib/                      순수 로직 (화면과 분리)",
      "  components/               작은 UI 조각",
      ...(env === "mobile" ? ["  app/manifest.ts           홈 화면 추가 설정"] : []),
      "  .env.local                비밀값 (git 제외)",
      "  .gitignore",
      "  README.md",
    ];
    install = ["node --version", "npx create-next-app@latest my-app --ts --tailwind --app"];
    run = ["npm run dev"];
  }

  const mvp = [
    `핵심 기능 하나: ${coreSummary}`,
    env === "pc"
      ? "입력 파일(또는 값) → 처리 → 결과 파일 한 흐름만 만든다."
      : env === "mobile"
        ? "폰 화면 한 장: 입력 → 결과. 엄지로 누르는 버튼은 44px 이상."
        : "화면 한 장: 입력 → 결과. 결과를 복사·내려받기할 수 있게.",
    ...(features ? [`꼭 넣을 기능: ${features.join(" / ")}`, storageLine(env, cost, streamlit)] : []),
    "제외: 로그인, 결제, 관리자 화면, 여러 사용자 데이터베이스.",
  ];

  const minutes = env === "pc" ? (core.difficulty === "beginner" ? 15 : 30) : 30;

  return {
    query,
    env,
    cost,
    title: generic ? query.slice(0, 40) : core.title.replace(/^새로 만들기 · /, ""),
    stackLabel,
    stack,
    mvp,
    folders,
    install,
    run,
    deployKo: deployLine(env, cost, streamlit),
    security: securityRules(env, cost),
    difficulty: env === "pc" ? core.difficulty : "intermediate",
    setupMinutes: minutes,
  };
}

export function starterKindForTool(tool: AiTool): StarterKind {
  if (tool === "cursor") return "cursor";
  if (tool === "claude-code") return "claude";
  return "generic";
}

const STARTER_HEADER: Record<StarterKind, string> = {
  claude: "이 파일은 Claude Code가 이 폴더에서 일할 때 먼저 읽는 규칙이다.",
  cursor: "이 파일은 Cursor가 이 폴더의 코드를 고칠 때 따르는 규칙이다.",
  generic: "이 지시문은 Cursor, Claude Code, ChatGPT, Claude, Grok 어디에 붙여 넣어도 같은 뜻이다.",
};

export function buildScratchStarter(plan: ScratchPlan, kind: StarterKind): string {
  const env = SCRATCH_ENV_OPTIONS.find((item) => item.id === plan.env)?.label ?? plan.env;
  const cost = SCRATCH_COST_OPTIONS.find((item) => item.id === plan.cost)?.label ?? plan.cost;
  return [
    `# ${plan.title} — MVP 규칙`,
    "",
    STARTER_HEADER[kind],
    "",
    "## 목표",
    plan.query,
    `실행 환경: ${env} / 비용·배포: ${cost}`,
    "",
    "## 스택 (바꾸지 마라)",
    ...plan.stack.map((item) => `- ${item}`),
    "",
    "## MVP 범위",
    ...plan.mvp.map((item) => `- ${item}`),
    "",
    "## 폴더 구조",
    "```",
    ...plan.folders,
    "```",
    "",
    "## 배포",
    plan.deployKo,
    "",
    "## 보안 기본 원칙",
    ...plan.security.map((item) => `- ${item}`),
    "",
    "## 작업 방식",
    "- 한 번에 파일 하나씩 만들고, 만들 때마다 실행 명령과 성공 화면을 적는다.",
    "- 없는 패키지, 없는 설치 플래그, 없는 함수, 없는 모델 이름을 지어내지 않는다.",
    "- 확실하지 않으면 공식 문서를 기준으로 한다고 밝히고 확인 명령을 준다.",
    "- 기능을 늘리기 전에 지금 버전이 실행되는지 먼저 확인한다.",
  ].join("\n");
}

const TOOL_STYLE: Record<AiTool, string> = {
  cursor: "편집기에서 파일을 직접 만들고 고친다고 가정해라.",
  "claude-code": "터미널에서 명령과 파일 경로를 순서대로 적어라.",
  chatgpt: "번호와 코드 블록으로 적어라.",
  claude: "가정은 한 줄, 그다음 실행 가능한 명령과 파일만 적어라.",
  grok: "복붙할 명령부터 적어라.",
};

export function buildScratchPrompt(plan: ScratchPlan, tool: AiTool, experience: ExperienceChoice = "none"): string {
  const template = aiToolTemplate(tool);
  const env = SCRATCH_ENV_OPTIONS.find((item) => item.id === plan.env)?.label ?? plan.env;
  return [
    template.stepPromptPrefixKo.scratch,
    `붙여 넣을 도구: ${AI_TOOL_LABEL[tool]}. ${TOOL_STYLE[tool]}`,
    EXPERIENCE_LINE[experience],
    "",
    `만들 것: ${plan.query}`,
    `실행 환경: ${env}`,
    `스택: ${plan.stack.join(", ")}`,
    `배포: ${plan.deployKo}`,
    "",
    "MVP 범위:",
    ...plan.mvp.map((item) => `- ${item}`),
    "",
    "폴더 구조:",
    ...plan.folders,
    "",
    "지켜야 할 보안 원칙:",
    ...plan.security.map((item) => `- ${item}`),
    "",
    "지금 할 일 (설계 → 첫 실행까지만):",
    ...(plan.mvp.some((item) => item.startsWith("꼭 넣을 기능")) ? [] : ["0. 목표에 꼭 필요한 기능을 세 개까지 먼저 제안하고, 저장해 둘 내용이 있는지도 알려라."]),
    "1. 위 폴더 구조가 목표에 맞는지 한 줄로 확인하고, 바꿀 점이 있으면 이유와 함께 먼저 말해라.",
    "2. 설치 명령을 순서대로 줘라. 참고:",
    ...installLines(plan.install).map((line) => `   - ${line}`),
    "3. 첫 실행에 필요한 파일의 전체 내용을 생략 없이 줘라. 다른 프레임워크로 바꾸지 마라.",
    `4. 실행 명령(${plan.run.join(", ")})과 성공했을 때 보여야 하는 화면이나 출력을 한 줄로 적어라.`,
    "5. 실패하면 나에게 붙여 달라고 할 로그 위치를 적어라.",
    "없는 패키지, 없는 함수, 없는 모델 이름을 만들지 마라.",
  ].join("\n");
}

export function parseScratchCost(value: unknown): ScratchCost | null {
  return typeof value === "string" && (SCRATCH_COSTS as readonly string[]).includes(value) ? (value as ScratchCost) : null;
}
