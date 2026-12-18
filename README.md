# openbuild kr

로그인 없이, 만들고 싶은 것을 한국어로 말하면 쓸 만한 GitHub 오픈소스(또는 가벼운 새 스택)와 3단계 체크리스트, 쓰는 AI 도구에 붙여 넣을 프롬프트를 이어 주는 작업대입니다.

A Korean-first, no-login workbench. Describe what you want to build, answer three short questions, and get active open-source tools (or a small from-scratch stack), a 3-step checklist, and copy-paste prompts for the AI tool you already use.

## 무엇을 하나요

- 한 줄 입력과 예시 칩. 계정은 없습니다.
- 어디서 쓸지, 코딩 경험, 운영 조건. 각 항목은 버튼 네 개이고 `추천대로`가 기본입니다.
- `POST /api/recommend`가 한국어 요청을 영어 검색어로 바꾸고 GitHub REST Search API를 조회합니다. 토큰은 선택 사항인 `GITHUB_TOKEN`입니다.
- 키가 없거나 GitHub가 한도에 걸리면, 문서·금융·영상·음성·웹 자동화·생산성·에이전트·메신저에 걸친 26개 실제 저장소 목록으로 고릅니다.
- 저장소 카드 2–3개(한국어 세 줄, 난이도 초·중·상, 스타, 최근 갱신, 준비물, 링크)와 새로 만들기 카드 하나.
- Cursor, Claude Code, ChatGPT, Claude, Grok 중 고른 도구에 맞춘 3단계 프롬프트. 완료 체크는 브라우저 `localStorage`에 남습니다.
- 에러 119: 로그를 붙이면 그 도구용 디버깅 프롬프트가 브라우저 안에서 만들어집니다. 로그는 서버로 보내지 않습니다.

## What it does

- One input, example chips, no account.
- Three button questions: where it runs, coding experience, and operating constraints.
- `POST /api/recommend` turns the Korean request into English keywords and queries the GitHub REST Search API. `GITHUB_TOKEN` is optional.
- With no keys, or when GitHub rate-limits, a built-in catalog of 26 real repositories covers docs, finance, video, audio, web automation, productivity, agents, and chat bots.
- Two or three repo cards (Korean summary, difficulty, stars, last update, prerequisites, link) plus one build-from-scratch card.
- A 3-step checklist whose prompts match Cursor, Claude Code, ChatGPT, Claude, or Grok. Checks stay in `localStorage`.
- Error 119 turns a pasted log into a debugging prompt in the browser. The log is not uploaded.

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
| `GROQ_API_KEY` | Optional server key for Groq. |
| `GEMINI_API_KEY` | Optional server key for Gemini. |
| `XAI_API_KEY` | Optional server key for xAI. |
| `GROQ_MODEL`, `GEMINI_MODEL`, `XAI_MODEL`, `OPENROUTER_MODEL` | Optional model ids. |

Browser keys for OpenRouter, Groq, Gemini, and xAI are optional and equal. They live only in `localStorage` and are sent as `x-llm-provider` and `x-llm-api-key` when asking for recommendations. The app does not write them to disk or to logs. If several server keys are set, it tries Groq, then Gemini, then xAI. OpenRouter is browser-only.

방문자 키(OpenRouter, Groq, Gemini, xAI)는 선택 사항이고 역할이 같습니다. 이 브라우저에만 저장되며, 추천 요청의 헤더로만 전달됩니다. 서버 키가 여러 개면 Groq, Gemini, xAI 순으로 하나를 씁니다. OpenRouter는 브라우저 키만 받습니다.

## 추천이 고르는 법 / How a pick is made

1. A local Korean-to-English map always runs, so the app works with no model key.
2. A visitor key, if present, wins. Otherwise one server key may refine the English query.
3. GitHub Search prefers active, starred repositories. Known catalog entries keep their Korean summaries and pick up live stars when that repo is in the response.
4. If search fails or the hits fit poorly, the catalog fills the cards. Stars in the catalog are a snapshot from 2026-12-18 unless a token refreshes the cards on display.

## Vercel

The repository is a Next.js App Router app. Import it on Vercel and leave the build command as `npm run build`. Add the variables above only if you want them. An empty project still serves recommendations from the catalog.

## License

MIT. Copyright 2026 Hyojun Kim / Skektlqtodi. See [LICENSE](LICENSE).
