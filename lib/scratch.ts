import type { Classified, Difficulty, ProjectCard, RecommendInput, RepoForm } from "./types";

const ACTIVATE =
  "가상환경은 맥·리눅스에서 source .venv/bin/activate, 윈도우 PowerShell에서 .venv\\Scripts\\Activate.ps1 로 켭니다.";

function card(input: {
  id: string;
  title: string;
  summaryKo: [string, string, string];
  difficulty: Difficulty;
  prerequisites: string[];
  stack: string[];
  install: string[];
  run: string[];
  note: string;
  files: string[];
  form?: RepoForm;
}): ProjectCard {
  return {
    kind: "scratch",
    id: input.id,
    title: input.title,
    url: null,
    summaryKo: input.summaryKo,
    difficulty: input.difficulty,
    stars: null,
    updatedAt: null,
    license: null,
    language: input.stack.some((item) => item.startsWith("Python")) ? "Python" : null,
    form: input.form ?? "library",
    prerequisites: input.prerequisites,
    stack: input.stack,
    install: input.install,
    run: input.run,
    note: input.note,
    files: input.files,
    headlineKo: input.summaryKo[0],
    useCaseKo: input.summaryKo[1],
    prosKo: input.summaryKo[1],
    watchoutKo: input.summaryKo[2],
    setupMinutes: input.difficulty === "beginner" ? 15 : 30,
    highlightsKo: [input.summaryKo[1], `준비 시간 약 ${input.difficulty === "beginner" ? 15 : 30}분`, input.summaryKo[2]],
  };
}

export function buildScratch(input: RecommendInput, classified: Classified): ProjectCard {
  const categories = new Set([classified.category, ...classified.extraCategories]);
  const query = input.query;
  const wantsVideo = /유튜브|youtube|영상/.test(query);
  const web = input.where === "web";

  if (categories.has("shopping")) {
    return card({
      id: "scratch:shopping",
      title: "새로 만들기 · 단위가격 계산기",
      summaryKo: [
        "용량과 가격을 넣으면 단위가격이 낮은 쪽을 표시하는 계산기입니다.",
        "서버와 설치가 없어서, 브라우저로 HTML 파일만 열면 됩니다.",
        "쇼핑몰에서 가격을 자동으로 가져오지는 않습니다. 그 기능은 위의 브라우저 자동화가 맡습니다.",
      ],
      difficulty: "beginner",
      prerequisites: ["웹 브라우저"],
      stack: ["브라우저", "HTML 파일 하나"],
      install: ["설치 없음"],
      run: ["index.html 을 브라우저로 열기"],
      note: "데이터는 그 기기에만 있습니다. 외부 스크립트나 폰트 주소를 넣지 않습니다.",
      files: ["index.html"],
      form: "web",
    });
  }

  if (categories.has("youtube") && wantsVideo) {
    return card({
      id: "scratch:youtube",
      title: "새로 만들기 · 유튜브 자막 모으기",
      summaryKo: [
        "영상 주소의 자막을 텍스트 파일로 저장하는 짧은 스크립트입니다.",
        "요약 문장은 그 텍스트를 선택한 AI 도구에 붙여 만듭니다. 유료 음성 API가 필요 없습니다.",
        "자막이 없는 영상은 이 방식으로 되지 않습니다. 그때는 음성 인식 쪽을 보세요.",
      ],
      difficulty: "beginner",
      prerequisites: ["Python 3.11+", "pip"],
      stack: ["Python 3.11+", "youtube-transcript-api"],
      install: ["python --version", "python -m venv .venv", "pip install youtube-transcript-api"],
      run: ["python transcript.py"],
      note: ACTIVATE,
      files: ["requirements.txt", "transcript.py"],
    });
  }

  if (categories.has("audio")) {
    return card({
      id: "scratch:audio",
      title: "새로 만들기 · 녹음 정리",
      summaryKo: [
        "강의 녹음 파일을 내 PC에서 텍스트로 푸는 스크립트입니다.",
        "작은 음성 모델을 쓰고, 결과 텍스트를 목차처럼 다듬는 일은 선택한 AI 도구에 맡깁니다.",
        "첫 실행에서 모델을 내려받습니다. ffmpeg가 있으면 m4a, mp3를 읽을 수 있습니다.",
      ],
      difficulty: "intermediate",
      prerequisites: ["Python 3.11+", "ffmpeg"],
      stack: ["Python 3.11+", "faster-whisper", "ffmpeg"],
      install: ["ffmpeg -version", "python -m venv .venv", "pip install faster-whisper"],
      run: ["python transcribe.py"],
      note: `${ACTIVATE} 첫 모델은 작은 크기로 두세요.`,
      files: ["requirements.txt", "transcribe.py"],
    });
  }

  if (categories.has("messenger") && categories.has("finance")) {
    return card({
      id: "scratch:finance-bot",
      title: "새로 만들기 · 시세 소식 메신저 봇",
      summaryKo: [
        "관심 종목의 헤드라인을 모아 텔레그램으로 보내는 작은 봇입니다.",
        "주문 기능은 넣지 않습니다. 조회와 알림만 합니다.",
        "폴링 방식이라 서버 없이 내 PC가 켜져 있는 동안 동작합니다.",
      ],
      difficulty: "beginner",
      prerequisites: ["Python 3.11+", "텔레그램 봇 토큰"],
      stack: ["Python 3.11+", "python-telegram-bot", "yfinance"],
      install: ["python -m venv .venv", "pip install python-telegram-bot yfinance"],
      run: ["python bot.py"],
      note: `${ACTIVATE} 토큰은 TELEGRAM_TOKEN 환경 변수로만 읽습니다.`,
      files: ["requirements.txt", ".env.example", "bot.py"],
      form: "bot",
    });
  }

  if (categories.has("pdf")) {
    const streamlit = web;
    return card({
      id: streamlit ? "scratch:pdf-web" : "scratch:pdf",
      title: streamlit ? "새로 만들기 · PDF 표 추출 웹" : "새로 만들기 · PDF 표 엑셀 추출",
      summaryKo: streamlit
        ? [
            "브라우저에서 PDF를 올리면 표를 엑셀로 내려받는 작은 화면입니다.",
            "파일은 내 PC의 파이썬 프로세스 안에서만 처리합니다.",
            "선이 없는 표나 스캔본은 잘 실패할 수 있어, 결과 파일로 확인합니다.",
          ]
        : [
            "폴더에 넣은 PDF의 표를 엑셀 파일로 저장하는 스크립트입니다.",
            "웹 서버가 없어서 파일이 컴퓨터 밖으로 나가지 않습니다.",
            "표가 복잡하면 나중에 다른 표 추출 라이브러리로 바꿀 수 있게 파일을 나눕니다.",
          ],
      difficulty: "beginner",
      prerequisites: ["Python 3.11+", "pip"],
      stack: streamlit
        ? ["Python 3.11+", "Streamlit", "pdfplumber", "pandas", "openpyxl"]
        : ["Python 3.11+", "pdfplumber", "pandas", "openpyxl"],
      install: streamlit
        ? ["python -m venv .venv", "pip install streamlit pdfplumber pandas openpyxl"]
        : ["python -m venv .venv", "pip install pdfplumber pandas openpyxl"],
      run: streamlit ? ["streamlit run app.py"] : ["python extract.py"],
      note: ACTIVATE,
      files: streamlit ? ["requirements.txt", "app.py"] : ["requirements.txt", "extract.py", "input/", "output/"],
      form: streamlit ? "web" : "library",
    });
  }

  if (categories.has("messenger")) {
    const discord = classified.tags.includes("discord");
    return card({
      id: discord ? "scratch:discord" : "scratch:telegram",
      title: discord ? "새로 만들기 · 디스코드 봇" : "새로 만들기 · 텔레그램 봇",
      summaryKo: discord
        ? [
            "슬래시 명령 하나에 응답하는 작은 디스코드 봇입니다.",
            "토큰과 권한은 개발자 포털에서 만들고, 코드에는 넣지 않습니다.",
            "원하는 대답은 3단계 프롬프트로 그 명령에 붙입니다.",
          ]
        : [
            "메시지를 받아 한 가지 일을 하는 작은 텔레그램 봇입니다.",
            "내 PC에서 폴링으로 띄우면 공개 서버가 필요 없습니다.",
            "토큰은 환경 변수로만 읽습니다.",
          ],
      difficulty: "beginner",
      prerequisites: ["Python 3.11+", discord ? "디스코드 봇 토큰" : "텔레그램 봇 토큰"],
      stack: ["Python 3.11+", discord ? "discord.py" : "python-telegram-bot"],
      install: ["python -m venv .venv", discord ? "pip install -U discord.py" : "pip install python-telegram-bot"],
      run: ["python bot.py"],
      note: `${ACTIVATE} 토큰은 ${discord ? "DISCORD_TOKEN" : "TELEGRAM_TOKEN"} 환경 변수로만 읽습니다.`,
      files: ["requirements.txt", ".env.example", "bot.py"],
      form: "bot",
    });
  }

  if (categories.has("web")) {
    return card({
      id: "scratch:web",
      title: "새로 만들기 · 공개 페이지 읽기",
      summaryKo: [
        "주소 하나를 열어 보이는 텍스트를 파일로 저장하는 스크립트입니다.",
        "로그인이나 결제 화면은 다루지 않습니다.",
        "사이트 이용약관과 robots.txt를 먼저 확인하는 문장을 프롬프트에 넣습니다.",
      ],
      difficulty: "intermediate",
      prerequisites: ["Python 3.11+", "Playwright 브라우저"],
      stack: ["Python 3.11+", "Playwright"],
      install: ["python -m venv .venv", "pip install playwright", "playwright install chromium"],
      run: ["python read_page.py"],
      note: ACTIVATE,
      files: ["requirements.txt", "read_page.py"],
    });
  }

  if (categories.has("agent")) {
    const local = input.ops !== "paid-ok";
    return card({
      id: local ? "scratch:agent-local" : "scratch:agent-api",
      title: local ? "새로 만들기 · 내 PC 문서 질의" : "새로 만들기 · 문서 질의 스크립트",
      summaryKo: local
        ? [
            "폴더 안의 텍스트와 마크다운을 읽어 로컬 모델에 질문합니다.",
            "문서가 컴퓨터 밖으로 나가지 않습니다.",
            "모델 이름은 공식 목록에 있는 작은 모델만 씁니다.",
          ]
        : [
            "폴더의 텍스트를 모아 사용자가 이미 가진 모델 API에 질문하는 스크립트입니다.",
            "키는 환경 변수로만 읽고, 코드와 로그에 출력하지 않습니다.",
            "외부로 보내는 파일 범위를 스크립트 상단에 적습니다.",
          ],
      difficulty: "intermediate",
      prerequisites: local ? ["Ollama", "Python 3.11+"] : ["Python 3.11+", "본인 모델 API 키"],
      stack: local ? ["Ollama", "Python 3.11+"] : ["Python 3.11+", "환경 변수의 모델 API"],
      install: local ? ["ollama --version", "python -m venv .venv"] : ["python -m venv .venv", "pip install requests"],
      run: ["python ask.py"],
      note: local
        ? "모델 이름을 지어내지 말고, ollama 공식 라이브러리의 작은 모델을 README에서 확인하세요."
        : "키 값은 프롬프트와 코드 예시에도 넣지 않습니다.",
      files: ["ask.py", "docs/"],
      form: "cli",
    });
  }

  if (categories.has("finance")) {
    return card({
      id: "scratch:finance",
      title: "새로 만들기 · 시세와 헤드라인 저장",
      summaryKo: [
        "관심 종목의 최근 가격과 뉴스 제목을 CSV로 저장하는 스크립트입니다.",
        "증권사 계정이나 주문 기능은 넣지 않습니다.",
        "결과가 필요와 다르면 종목 코드만 바꿔 다시 실행합니다.",
      ],
      difficulty: "beginner",
      prerequisites: ["Python 3.11+", "pip"],
      stack: ["Python 3.11+", "yfinance", "pandas"],
      install: ["python -m venv .venv", "pip install yfinance pandas"],
      run: ["python prices.py"],
      note: ACTIVATE,
      files: ["requirements.txt", "prices.py"],
    });
  }

  return card({
    id: "scratch:notes",
    title: "새로 만들기 · 한 파일짜리 도우미",
    summaryKo: [
      "요청 한 가지를 처리하는 짧은 파이썬 스크립트입니다.",
      "프레임워크를 깔기 전에, 입력과 출력 파일부터 정합니다.",
      "막히면 그 스크립트의 로그만 에러 119에 붙이면 됩니다.",
    ],
    difficulty: "beginner",
    prerequisites: ["Python 3.11+", "pip"],
    stack: ["Python 3.11+"],
    install: ["python --version", "python -m venv .venv"],
    run: ["python main.py"],
    note: ACTIVATE,
    files: ["main.py"],
  });
}
