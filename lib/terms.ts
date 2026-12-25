/** Short, plain explanations for words a first-time visitor meets in the prerequisites. */
const TERMS: Array<[RegExp, string, string]> = [
  [/python/i, "Python", "프로그램을 만드는 언어예요. 이 도구를 돌리려면 컴퓨터에 먼저 설치해야 해요."],
  [/\bpip\b/i, "pip", "Python용 부품(패키지)을 내려받는 명령이에요. Python을 설치하면 함께 들어 있어요."],
  [/node\.?js/i, "Node.js", "자바스크립트 프로그램을 내 컴퓨터에서 돌려 주는 프로그램이에요."],
  [/\bnpm\b/i, "npm", "Node.js용 부품을 내려받는 명령이에요. Node.js를 설치하면 함께 들어 있어요."],
  [/\bgit\b(?!hub)/i, "Git", "GitHub에 있는 프로젝트를 내려받고 바뀐 기록을 관리하는 프로그램이에요."],
  [/docker/i, "Docker", "프로그램을 필요한 것까지 한 상자에 담아 그대로 돌려 주는 프로그램이에요."],
  [/터미널/, "터미널", "글자로 명령을 입력하는 창이에요. 윈도우는 PowerShell, 맥은 ‘터미널’ 앱이에요."],
  [/ffmpeg/i, "ffmpeg", "영상과 소리 파일을 읽고 바꾸는 프로그램이에요."],
  [/ollama/i, "Ollama", "AI 모델을 내 컴퓨터에서 돌려 주는 프로그램이에요."],
  [/api 키|ai 키|\.env/i, "API 키", "서비스가 나를 알아보는 비밀번호 같은 값이에요. 남에게 보이거나 채팅에 붙이지 마세요."],
  [/토큰/, "토큰", "봇이나 앱이 쓰는 비밀번호 같은 값이에요. 남에게 보이지 마세요."],
  [/gpu/i, "GPU", "그래픽카드예요. AI 계산을 빠르게 해 줘요."],
  [/vps/i, "VPS", "인터넷에서 빌려 쓰는 항상 켜진 컴퓨터예요."],
  [/tesseract/i, "Tesseract", "사진 속 글자를 읽어 주는 프로그램이에요."],
  [/java\b/i, "Java", "일부 프로그램이 돌아가는 데 필요한 실행 환경이에요."],
  [/pandas/i, "pandas", "Python에서 표를 다루는 부품이에요."],
];

export type Term = { word: string; meaningKo: string };

export function termsIn(texts: readonly string[]): Term[] {
  const joined = texts.join("\n");
  return TERMS.filter(([pattern]) => pattern.test(joined)).map(([, word, meaningKo]) => ({ word, meaningKo }));
}
