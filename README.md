# openbuild kr

로그인 없이, 한국어로 찾고 둘러보는 오픈소스 디렉터리입니다. 검증된 GitHub 저장소, 실시간 README 분석, 3단계 시작 가이드, 쓰는 AI 도구에 붙여 넣을 프롬프트를 한곳에서 이어 줍니다.

A Korean-first, no-login directory. Browse a curated gallery immediately, search in Korean, open a live README analysis, and copy a starter guide for the AI tool you already use.

## 무엇을 하나요

- 첫 화면부터 탐색 갤러리, 카테고리, 난이도, 정렬을 볼 수 있습니다. 3문항 설문 화면은 없습니다.
- 한 줄 검색과 예시 칩. 실행 환경·코딩 경험·운영 방식은 검색창 아래 필터입니다.
- `POST /api/recommend`가 한국어 요청을 영어 검색어로 바꾸고 GitHub REST Search API를 조회합니다. 토큰은 선택 사항인 `GITHUB_TOKEN`입니다.
- 키가 없거나 GitHub가 한도에 걸리면, 문서·금융·영상·자동화·에이전트·노트에 걸친 60개 실제 저장소 목록으로 고릅니다.
- `POST /api/repo-detail`이 공개 저장소의 메타데이터와 README를 읽고, 설치 명령·준비물·발췌를 키 없이 정리합니다.
- Cursor, Claude Code, ChatGPT, Claude, Grok 중 고른 도구에 맞춘 3단계 프롬프트와 스타터 규칙(`CLAUDE.md`, `.cursorrules`, 범용 지시문).
- 에러 119: 로그를 붙이면 알려진 오류는 원인과 바로 할 일을 보여 주고, 그 도구용 디버깅 프롬프트가 브라우저 안에서 만들어집니다. 로그는 서버로 보내지 않습니다.

## What it does

- Instant gallery, category tabs, and difficulty chips, with no account and no three-question wall.
- One search field, example chips, and inline filters for runtime, experience, and hosting.
- `POST /api/recommend` turns the Korean request into English keywords and queries the GitHub REST Search API. `GITHUB_TOKEN` is optional.
- With no keys, or when GitHub rate-limits, a built-in catalog of 60 real repositories covers docs, finance, video, automation, agents, and notes.
- `POST /api/repo-detail` fetches public metadata and README text, then extracts install commands, requirements, and a plain-text excerpt without a model key.
- A 3-step checklist whose prompts match Cursor, Claude Code, ChatGPT, Claude, or Grok, plus copyable starter rules. Checks stay in `localStorage`.
- Error 119 matches a pasted log against known beginner errors, then builds a debugging prompt in the browser. The log is not uploaded.

## 시작하기 / Quick start

```bash
npm install
cp .env.example .env.local   # 선택. 비워 두어도 됩니다.
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

`npm run lint`, `npm run typecheck`, and `npm run check` cover lint, types, and the recommendation rules. `npm run build` is the production build.

## 환경 변수 / Environment

| Name | Role |
| --- | --- |
| `GITHUB_TOKEN` | Optional. Higher GitHub Search rate limit. Public read is enough. |
| `ALLOW_SERVER_LLM_FALLBACK` | Must be exactly `true` before any server model key is used. |
| `GROQ_API_KEY` | Optional server key for Groq. Ignored unless the fallback flag is `true`. |
| `GEMINI_API_KEY` | Optional server key for Gemini. Ignored unless the fallback flag is `true`. |
| `XAI_API_KEY` | Optional server key for xAI. Ignored unless the fallback flag is `true`. |
| `GROQ_MODEL`, `GEMINI_MODEL`, `XAI_MODEL`, `OPENROUTER_MODEL` | Optional model ids. |

Browser keys for OpenRouter, Groq, Gemini, and xAI are optional and equal. They default to `sessionStorage` and move to `localStorage` only when the visitor checks `이 브라우저에 기억`. They are sent as `x-llm-provider` and `x-llm-api-key` when asking for recommendations or an optional Korean README summary. The app does not write them to disk, logs, or a database. A short or invalid visitor key does not fall back to a server key. OpenRouter is browser-only. See [SECURITY.md](SECURITY.md).

방문자 키(OpenRouter, Groq, Gemini, xAI)는 선택 사항이고 역할이 같습니다. 기본은 이 탭의 `sessionStorage`이고, `이 브라우저에 기억`을 켠 경우에만 `localStorage`에 남습니다. 추천 요청의 헤더로만 전달됩니다. 서버 키는 `ALLOW_SERVER_LLM_FALLBACK=true`일 때만 쓰고, 방문자가 잘못된 키를 보내면 서버 키로 바꾸지 않습니다. OpenRouter는 브라우저 키만 받습니다.

## 추천이 고르는 법 / How a pick is made

1. A local Korean-to-English map always runs, so the app works with no model key.
2. A visitor key, if present, wins. A server key may refine the English query only when `ALLOW_SERVER_LLM_FALLBACK=true` and the visitor sent no key.
3. GitHub Search prefers active, public, starred repositories. Known catalog entries keep their Korean summaries and pick up live stars when that repo is in the response.
4. If search fails or the hits fit poorly, the catalog fills the cards. Stars in the catalog were refreshed from the public GitHub API on 2026-12-19 unless a token refreshes the cards on display.

## Vercel

The repository is a Next.js App Router app. Import it on Vercel and leave the build command as `npm run build`. Add the variables above only if you want them. An empty project still serves recommendations from the catalog.

## License

MIT. Copyright 2026 Hyojun Kim / Skektlqtodi. See [LICENSE](LICENSE).
