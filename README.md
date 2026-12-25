# openbuild kr

로그인 없이, 한국어로 시작하는 오픈소스 스토어입니다. 첫 화면은 "어떤 걸 만드시겠습니까?" 입력창 하나이고, 그다음 오픈소스 활용과 새로 만들기 중 한 갈래를 고른 뒤, 단계별 가이드와 에러 119로 이어집니다.

A Korean-first, no-login store built as a four-step flow: one input on the home screen, a fork between reusing open source and building from scratch, a one-step-at-a-time guide, and Error 119 when something breaks.

## 무엇을 하나요

- `/` 첫 화면에는 "어떤 걸 만드시겠습니까?"와 입력창 하나만 있습니다. 제출하면 `/explore?q=…`로 갑니다.
- `/explore?q=…`에서 "이미 있는 오픈소스 써서 만들기"와 "AI로 처음부터 새로 만들기" 두 카드 중 하나를 고릅니다. 오픈소스를 고르면 `/explore/repos?q=…`에서 로컬 카탈로그 Top 3를 먼저 보여 주고 `POST /api/recommend` 결과로 바꿉니다. 이 API는 한국어 요청을 영어 검색어로 바꾸고 GitHub REST Search API를 조회합니다. 토큰은 선택 사항인 `GITHUB_TOKEN`입니다.
- `/repo/[owner]/[name]`에서 카탈로그 소개와 `POST /api/repo-detail` 실시간 README 분석을 봅니다. 추천이 돌려준 공개 `owner/name`도 같습니다.
- `/repo/[owner]/[name]/start`에서 AI 도구 선택, 설치·환경 준비, 스타터 규칙 복사, 설치 → 첫 실행 → 내 목적 순서의 프롬프트 복사를 한 단계씩 진행합니다.
- `/scratch?q=…`에서 실행 환경, 비용과 배포, AI 도구, MVP 폴더 구조와 보안 원칙이 담긴 스타터 규칙, 첫 설계 프롬프트를 한 단계씩 고릅니다.
- `/store`에서 215개 검증 저장소를 카테고리, 난이도, 정렬, 검색으로 둘러보고 저장함에 담습니다. Supabase가 연결돼 있으면 `curated_repos` 표를 서버에서 읽고(약 5분마다 갱신), 연결이 없거나 느리거나 비어 있으면 내장 215개 목록을 그대로 씁니다.
- `/store` 아래 `찾는 저장소가 없나요?`에서 GitHub 주소와 추천 이유로 저장소를 제보합니다. 제보는 `pending`으로만 저장되고, 사람이 검토한 뒤에 올라갑니다. 자동으로 공개되지 않습니다.
- 키가 없거나 GitHub가 한도에 걸리면, 문서·금융·영상·자동화·AI·노트·블로그·셀프호스팅에 걸친 215개 실제 저장소 목록으로 고릅니다.
- `/error-119`에서 오류 40가지를 찾아보고, 로그를 붙이면 알려진 오류는 원인과 바로 할 일을 보여 주고, 그 도구용 디버깅 프롬프트가 브라우저 안에서 만들어집니다. 패턴 목록은 Supabase `error_patterns`에서 읽고(없으면 내장 목록), 로그는 서버로 보내지 않습니다.
- Cursor, Claude Code, ChatGPT, Claude, Grok은 같은 역할입니다. 스타터 규칙은 `CLAUDE.md`, `.cursorrules`, 범용 지시문입니다.

## What it does

- `/` holds one input ("어떤 걸 만드시겠습니까?") and nothing else. Submitting goes to `/explore?q=…`.
- `/explore?q=…` offers exactly two equal choices: reuse open source, or build from scratch with AI. The first leads to `/explore/repos?q=…`, which shows the local catalog top three and then the `POST /api/recommend` result (Korean request → English keywords → GitHub REST Search API; `GITHUB_TOKEN` is optional).
- `/repo/[owner]/[name]` shows catalog notes plus a live README analysis from `POST /api/repo-detail`, including public repos returned by recommend.
- `/repo/[owner]/[name]/start` is a 4-step wizard: choose an AI tool, prepare the environment and install commands, copy a starter rule file, then copy one prompt at a time: install, first run, adapt to your goal.
- `/scratch?q=…` is a 5-step wizard: environment, cost and deployment, AI tool, a starter rule file with folder layout and security basics, then a first design prompt.
- `/store` browses all 215 verified repositories by category, difficulty, sort, search and a saved tab. With Supabase connected the list comes from `curated_repos` on the server (refreshed about every 5 minutes); without it, or when the database is slow, failing or empty, the built-in 215 are used.
- `/store` also has a short suggestion form (GitHub URL + reason) that posts to `POST /api/submissions`. Suggestions are stored as `pending` and published only after a person reviews them.
- With no keys, or when GitHub rate-limits, the built-in catalog of 215 real repositories covers docs, finance, video, automation, agents, notes, sites and self-hosting.
- `/error-119` lists 40 beginner errors (from `error_patterns` when Supabase is connected, otherwise `data/error-patterns.json`), matches a pasted log in the browser, then builds a debugging prompt. The log is not uploaded.
- Cursor, Claude Code, ChatGPT, Claude, and Grok stay equal. Starter rules are `CLAUDE.md`, `.cursorrules`, or a generic instruction file.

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
| `GITHUB_TOKEN` | Optional. Public read is enough. Sent only to `api.github.com` as `Authorization: Bearer`. On 401 (or a non-rate-limit 403) the token is benched for 10 minutes and the request is retried once without it; after that the local catalog is used. The value is never logged or returned. |
| `SUPABASE_URL` | Optional, server-only. Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional, server-only. Never expose as `NEXT_PUBLIC_*`. Without both values the app uses the memory cache only. |
| `NEXT_PUBLIC_SITE_URL` | Optional. Origin for canonical links, OG tags, `sitemap.xml`, `robots.txt`. Default `https://openbuild-kr.vercel.app`. |
| `ALLOW_SERVER_LLM_FALLBACK` | Must be exactly `true` before any server model key is used. |
| `GROQ_API_KEY` | Optional server key for Groq. Ignored unless the fallback flag is `true`. |
| `GEMINI_API_KEY` | Optional server key for Gemini. Ignored unless the fallback flag is `true`. |
| `XAI_API_KEY` | Optional server key for xAI. Ignored unless the fallback flag is `true`. |
| `GROQ_MODEL`, `GEMINI_MODEL`, `XAI_MODEL`, `OPENROUTER_MODEL` | Optional model ids. |

Browser keys for OpenRouter, Groq, Gemini, and xAI are optional and equal. They default to `sessionStorage` and move to `localStorage` only when the visitor checks `이 브라우저에 기억`. They are sent as `x-llm-provider` and `x-llm-api-key` when asking for recommendations or an optional Korean README summary. The app does not write them to disk, logs, or a database. A short or invalid visitor key does not fall back to a server key. OpenRouter is browser-only. See [SECURITY.md](SECURITY.md).

방문자 키(OpenRouter, Groq, Gemini, xAI)는 선택 사항이고 역할이 같습니다. 기본은 이 탭의 `sessionStorage`이고, `이 브라우저에 기억`을 켠 경우에만 `localStorage`에 남습니다. 추천 요청의 헤더로만 전달됩니다. 서버 키는 `ALLOW_SERVER_LLM_FALLBACK=true`일 때만 쓰고, 방문자가 잘못된 키를 보내면 서버 키로 바꾸지 않습니다. OpenRouter는 브라우저 키만 받습니다.

## 저장함과 진행 기록 / Saved list and progress

- `/store` 카드와 `/repo/[owner]/[name]`의 북마크 버튼으로 로그인 없이 저장합니다. `/store`의 `전체` / `저장함` 탭으로 거릅니다. 첫 화면 `/`에는 보여 주지 않습니다.
- `/scratch`와 `/repo/.../start` 위자드는 고른 내용(환경, 비용, AI 도구, 단계)을 자동 저장하고, 새로 고침해도 이어서 보여 줍니다. `처음부터`로 지웁니다.
- 둘 다 이 브라우저에만 남고, `내 키·기록 전부 지우기`가 키와 함께 전부 지웁니다.

## 캐시 / Cache

`lib/cache.ts` defines a small async `CacheStore` (`get`/`set`/`delete`). Without Supabase it is an in-memory TTL + LRU cache per server instance (GitHub search 10 min, failures 60 s, repo detail 5 min). With Supabase configured, `createSupabaseCache()` adds `public.api_cache` as a shared second level; any database error or timeout falls back to memory. Only public GitHub data goes in.

## 공유와 검색 / Sharing and search

`app/opengraph-image.tsx` and `app/twitter-image.tsx` render a 1200×630 card at build time with a Noto Sans KR glyph subset (`assets/fonts/`). `app/sitemap.ts` lists `/`, `/store`, `/error-119` and the 215 built-in catalog repos; `app/robots.ts` keeps `/api/` and `/explore` out of the index. Each page sets Korean title, description, canonical and share tags through `lib/page-meta.ts`.

## 데이터베이스 (선택) / Database (optional)

Phase 2 adds an optional Supabase Postgres layer. Without `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` the app runs exactly as before (memory cache + static catalog), and `npm run build` needs neither.

| Table | What | Access |
| --- | --- | --- |
| `api_cache` | Shared TTL cache of public GitHub data (L2 behind the memory cache) | RLS on, service role only |
| `repo_stats` | Anonymous view / bookmark / guide counts per repo, via `increment_repo_stat()` | RLS on, service role only |
| `repo_submissions` | Visitor repo suggestions, saved as `pending` for review | RLS on, service role only |
| `curated_repos` | The 215 verified public repos (shelf, Korean copy, tags, difficulty, runtime, GitHub numbers) | RLS on, service role only |
| `error_patterns` | Error 119 patterns from `data/error-patterns.json` | RLS on, service role only |

No visitor keys, LLM output, headers, tokens, emails or IPs are stored. See [SECURITY.md](SECURITY.md).

적용 방법:

1. Supabase SQL Editor에서 `supabase/migrations/0001_init.sql`, `0002_catalog_seed.sql`, `supabase/seed.sql`을 순서대로 붙여 넣고 실행합니다(Supabase CLI라면 `supabase db push` 뒤 seed). 모두 여러 번 실행해도 안전합니다.
2. 배포 환경(예: Vercel)의 서버 환경 변수에 `SUPABASE_URL`과 `SUPABASE_SERVICE_ROLE_KEY`를 넣습니다. `NEXT_PUBLIC_` 이름으로 넣지 마세요.
3. 다시 배포하면 `/store`, `/error-119`, 저장소 상세·시작 가이드가 `curated_repos`, `error_patterns`를 읽습니다. 표를 고치면 다시 배포하지 않아도 약 5분 안에 화면에 반영됩니다. `curated_repos`에만 있는 저장소도 상세와 시작 가이드가 열립니다(전용 가이드가 없으면 README 기준 안내).
4. 저장소 상세 메타 줄에는 익명 집계(`조회 · 저장 · 가이드`)가 0보다 클 때만 작게 나타납니다. 제보는 `/store`의 제보 폼(`POST /api/submissions`)으로 받고, 검토는 Supabase 표에서 `status`를 바꿉니다. 승인한 저장소는 `curated_repos`에 넣어야 스토어에 보입니다.

카탈로그 스크립트 (`.env.local`에 `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, 선택 `GITHUB_TOKEN`):

| Command | What it does |
| --- | --- |
| `npm run db:seed-sql` | Regenerates `supabase/seed.sql` from `lib/seed-catalog.ts` and `data/error-patterns.json` (`-- --check` fails if stale). |
| `npm run db:seed` | Upserts the 215 repos and all error patterns. Idempotent; keeps newer stars/push dates already in the DB. `-- --dry-run` writes nothing. |
| `npm run db:sync` | Refreshes `stars`, `language`, `license`, `pushed_at`, `default_branch` from GitHub (batched search, rate-limit aware). Warns on missing, private, archived or renamed repos. `-- --dry-run`, `-- --local` (no Supabase needed). |

When Supabase is connected and `curated_repos` / `error_patterns` have valid rows, `lib/catalog-db.ts` (`loadCatalog`, `loadErrorPatterns`) serves them to `/store`, `/error-119` and the repo pages through `lib/catalog-cache.ts` (`use cache`, revalidated about every 5 minutes). Each read has a 1.5 s limit and a failure skips the database for 30 s. Without a database, or when it is slow, failing or empty, the built-in 215 repos and 40 error patterns are used. Rows are re-validated (`SAFE_NAME`, enums, lengths) and GitHub URLs are rebuilt from the name.

| Route | Purpose |
| --- | --- |
| `GET /api/stats?repo=owner/name`, `GET /api/stats?top=10` | Anonymous counts. `{ enabled: false }` without a database. |
| `POST /api/stats` `{ fullName, event }` | `event` is `view`, `bookmark` or `guide`. `{ ok: true, persisted: false }` without a database. |
| `POST /api/submissions` `{ repoUrl, reason }` | Used by the `/store` suggestion form. Public GitHub repo URL + 5–300 char reason, saved as `pending`. 503 without a database. |

## 추천이 고르는 법 / How a pick is made

1. A local Korean-to-English map always runs, so the app works with no model key.
2. A visitor key, if present, wins. A server key may refine the English query only when `ALLOW_SERVER_LLM_FALLBACK=true` and the visitor sent no key.
3. GitHub Search prefers active, public, starred repositories. Known catalog entries keep their Korean summaries and pick up live stars when that repo is in the response.
4. If search fails or the hits fit poorly, the catalog fills the cards. Stars in the catalog were refreshed from the public GitHub API on 2026-12-19 unless a token refreshes the cards on display.

## Vercel

The repository is a Next.js App Router app. Import it on Vercel and leave the build command as `npm run build`. Add the variables above only if you want them. An empty project still serves recommendations from the catalog.

## License

MIT. Copyright 2026 Hyojun Kim / Skektlqtodi. See [LICENSE](LICENSE).
