# 보안

openbuild-kr은 로그인과 데이터베이스 없이 동작합니다. 이 문서는 지금 배포에 쓰는 통제와, 나중에 Supabase 또는 Postgres를 붙일 때 지켜야 할 기준을 적습니다.

## 지금 모델 (데이터베이스 없음)

- 계정, 세션 서버, 사용자 테이블이 없습니다.
- 방문자 LLM 키는 브라우저에만 있습니다. 서버 디스크, 로그, 데이터베이스에 쓰지 않습니다.
- 키는 기본으로 `sessionStorage`에 두고, 탭을 닫으면 지워집니다. `이 브라우저에 기억`을 켠 경우에만 `localStorage`에 남습니다.
- `내 키·기록 전부 지우기`는 `sessionStorage`와 `localStorage`의 `openbuild-kr:` 키, 체크리스트, 선택한 AI 도구를 지웁니다.
- 키는 추천 요청의 `x-llm-provider`, `x-llm-api-key` 헤더로만 보냅니다. URL 쿼리와 응답 본문에는 넣지 않습니다.

## `/api/recommend`와 `/api/repo-detail`

- 두 경로가 같은 제한을 씁니다. IP마다 1분에 10회, 프로세스 전체 1분에 60회입니다. 한도를 넘으면 한국어 안내와 함께 429를 돌려줍니다.
- 클라이언트 IP는 `x-vercel-forwarded-for`, 그다음 `x-real-ip`를 봅니다. 호출자가 앞에 붙일 수 있는 `x-forwarded-for`의 왼쪽 값은 쓰지 않습니다. 플랫폼 헤더가 없을 때만 체인의 오른쪽 값을 씁니다.
- GitHub 검색과 저장소 조회도 같은 제한 뒤에서만 실행합니다.
- 요청 전체 제한 시간은 14초입니다. 남은 시간이 짧으면 LLM 요약을 건너뜁니다.
- 두 경로 모두 `Content-Type: application/json`이 아니면 415입니다.
- `Origin`이 있으면 요청 호스트와 같아야 합니다. `Sec-Fetch-Site`가 `same-origin` 또는 `none`이 아니면 403입니다.
- 본문은 스트림으로 읽으면서 20,000바이트를 넘으면 413입니다. `Content-Length`만 믿지 않고, `JSON.parse` 전에 실제 바이트 수를 다시 확인합니다.
- 응답에는 `Cache-Control: no-store`를 붙입니다.

## 서버 LLM 키

- `GROQ_API_KEY`, `GEMINI_API_KEY`, `XAI_API_KEY`는 `ALLOW_SERVER_LLM_FALLBACK=true`일 때만 씁니다.
- 방문자가 `x-llm-api-key`를 보냈는데 짧거나 제공자가 맞지 않으면 서버 키로 바꾸지 않습니다.
- 공개 JSON의 `llm` 값은 `on`, `off`, `failed`뿐입니다. 서버 키를 썼다는 표시는 넣지 않습니다.

## GitHub

- 모든 검색어에 `is:public`을 붙입니다. 넓은 토큰이 있어도 비공개 저장소는 결과에 넣지 않습니다.
- `/api/repo-detail`은 저장소 메타데이터의 `private === true`를 거절하고, README는 `application/vnd.github.raw+json`으로 읽습니다. README 본문은 256KB를 넘으면 읽지 않습니다.
- 저장소 이름은 `owner/repo` 형식만 허용하고, `..`가 들어간 구간은 거절합니다.
- 화면 링크와 복사 프롬프트의 주소는 GitHub 응답의 `html_url`을 쓰지 않고, 검증한 이름으로 `https://github.com/{fullName}`을 만듭니다.
- 외부 JSON 응답은 1MB를 넘으면 읽지 않습니다.
- README 발췌와 코드 블록은 HTML로 넣지 않고 React 텍스트로만 그립니다.
- LLM 요약은 저장소 설명을 지시가 아니라 데이터로 다룹니다. URL이나 셸 명령이 섞인 요약은 버리고, 화면에 `AI 생성 요약`을 표시합니다.

## 브라우저와 헤더

- `X-Powered-By`를 보내지 않습니다.
- `Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `lib/llm.ts`, `lib/github.ts`, `lib/recommend.ts`, `lib/repo-detail.ts`는 `server-only`입니다. 서버 키와 GitHub 토큰이 브라우저 번들로 가지 않게 합니다.

## Phase 2 데이터베이스 (Supabase / Postgres)

데이터베이스를 붙이더라도 아래를 지킵니다.

- 사용자 LLM API 키는 데이터베이스에 저장하지 않습니다. 키는 계속 브라우저에만 둡니다.
- 데이터베이스에는 공개 저장소 캐시와, 민감하지 않은 북마크·체크리스트만 둡니다.
- 사용자 소유 테이블은 모두 Row Level Security를 켭니다. 정책은 `auth.uid() = user_id`입니다.
- `service_role` 키는 서버에서만 읽고, `NEXT_PUBLIC_` 이름으로 노출하지 않습니다.
- 조회는 파라미터 바인딩을 쓰고, 페이지 크기 상한과 요청 제한을 둡니다.
- 이후의 오류 로그와 검색 로그에서는 토큰과 비밀값을 가립니다.
- 캐시와 로그에는 TTL을 두고 자동으로 만료합니다.
- 사용자는 자기 북마크와 체크리스트를 직접 삭제할 수 있어야 합니다.
