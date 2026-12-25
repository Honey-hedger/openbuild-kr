# 보안

openbuild-kr은 로그인과 데이터베이스 없이 동작합니다. 이 문서는 지금 배포에 쓰는 통제와, 나중에 Supabase 또는 Postgres를 붙일 때 지켜야 할 기준을 적습니다.

## 지금 모델 (데이터베이스 없음)

- 계정, 세션 서버, 사용자 테이블이 없습니다.
- 방문자 LLM 키는 브라우저에만 있습니다. 서버 디스크, 로그, 데이터베이스에 쓰지 않습니다.
- 키는 기본으로 `sessionStorage`에 두고, 탭을 닫으면 지워집니다. `이 브라우저에 기억`을 켠 경우에만 `localStorage`에 남습니다.
- 로그인 없는 저장함(북마크, `openbuild-kr:bookmarks:v1`)과 위자드 진행 기록(`openbuild-kr:wizard:v1:…`)도 이 브라우저의 `localStorage`에만 둡니다. 서버로 보내지 않습니다. 저장 이름은 `SAFE_NAME`으로 다시 검증하고, 개수(200)와 크기(4,000자)에 상한을 둡니다. 위자드 기록 키는 목표 문장 원문이 아니라 해시를 씁니다.
- `내 키·기록 전부 지우기`는 `sessionStorage`와 `localStorage`의 모든 `openbuild-kr:` 키를 지웁니다. API 키, 체크리스트, 선택한 AI 도구, 저장함, 위자드 진행 기록이 한 번에 사라지고, 열려 있는 화면도 바로 비워집니다.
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

- `GITHUB_TOKEN`은 선택 사항이고, 읽는 곳은 `lib/github-client.ts` 한 곳입니다. 값이 있으면 GitHub 요청에만 `Authorization: Bearer`로 붙입니다. 토큰 값은 로그, 응답, 클라이언트 번들, 캐시 키에 넣지 않습니다(로그에는 상태 코드만).
- 토큰으로 401, 또는 한도 초과가 아닌 403을 받으면 그 토큰을 10분간 쓰지 않고 같은 요청을 익명으로 한 번만 다시 보냅니다. 그래도 실패하면 로컬 카탈로그로 돌아갑니다. 한도 초과(429, `x-ratelimit-remaining: 0`)는 다시 보내지 않습니다.
- GitHub 호출은 상대 경로만 받아 `https://api.github.com`에만 보냅니다.
- 서버 캐시(`lib/cache.ts`)는 프로세스 메모리 TTL 캐시(LRU 300개)이고, Supabase가 설정되면 `api_cache`를 2단으로 붙입니다. 어느 쪽이든 공개 GitHub 데이터만 담습니다: 검색 결과 10분(실패 60초), 저장소 상세 5분. 방문자 키, 방문자 키로 만든 LLM 결과, 토큰은 캐시에 넣지 않습니다.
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
- `lib/llm.ts`, `lib/github.ts`, `lib/github-client.ts`, `lib/cache.ts`, `lib/supabase.ts`, `lib/repo-stats.ts`, `lib/recommend.ts`, `lib/repo-detail.ts`, `lib/catalog-db.ts`, `lib/catalog-cache.ts`, `lib/step-prompts.ts`, `lib/og-image.tsx`는 `server-only`입니다. 서버 키와 GitHub 토큰이 브라우저 번들로 가지 않게 합니다.

## Phase 2 데이터베이스 (Supabase / Postgres)

`SUPABASE_URL`과 `SUPABASE_SERVICE_ROLE_KEY`가 둘 다 있을 때만 켜집니다. 둘 중 하나라도 없거나 형식이 틀리면 데이터베이스 없이 메모리 캐시와 정적 카탈로그로 그대로 동작합니다(로컬, CI, 미연결 배포).

### 지금 구현

- 스키마는 `supabase/migrations/0001_init.sql`, `0002_catalog_seed.sql`이고 데이터는 `supabase/seed.sql`입니다. 테이블 5개 모두 `ENABLE ROW LEVEL SECURITY`이고 공개 정책(`create policy`)이 없습니다. `anon`, `authenticated`에서는 테이블과 함수 권한을 모두 회수했습니다. 서버의 `service_role`만 읽고 씁니다.
  - `api_cache`: 공개 GitHub 데이터의 TTL 캐시(`key`, `value jsonb`, `expires_at`). 만료 행은 `purge_expired_api_cache()`로 지웁니다.
  - `repo_stats`: 저장소별 익명 조회·저장·가이드 수. 쓰기는 `increment_repo_stat(p_full_name, p_field)` 하나로만 하고, `p_field`는 `view`·`bookmark`·`guide`만 받습니다. 이름은 DB에서도 `SAFE_NAME`과 같은 규칙으로 다시 검사합니다.
  - `curated_repos`: 스토어에 싣는 검증된 공개 저장소 215개. 이름은 `SAFE_NAME` 규칙, 주소는 `'https://github.com/' || full_name`, `full_name = owner || '/' || name`, 분류·난이도·실행 환경은 허용 목록으로 DB에서 다시 검사합니다.
  - `error_patterns`: 에러 119 패턴(공개 문구만).
  - `repo_submissions`: 방문자 저장소 제보(`pending` → 사람이 `approved`/`rejected`). 주소는 `https://github.com/` + 검증한 이름으로만 저장되고(체크 제약), 같은 저장소의 대기 중 제보는 하나만 받습니다.
- 데이터베이스에 넣지 않는 것: 방문자 LLM 키, 방문자 키로 만든 LLM 결과, 요청 헤더, `GITHUB_TOKEN`, 이메일, IP, 사용자 식별자. 테스트가 마이그레이션의 열 이름과 실제 insert 본문을 검사합니다.
- 클라이언트는 `lib/supabase.ts` 하나(`import "server-only"`, 세션 저장·토큰 갱신 끔)이고, `SUPABASE_URL`·`SUPABASE_SERVICE_ROLE_KEY`만 읽습니다. `NEXT_PUBLIC_SUPABASE_*`는 쓰지도 읽지도 않습니다. 오류 로그에는 오류 코드만 남깁니다.
- 카탈로그(`lib/catalog-db.ts`, `server-only`)는 DB가 연결돼 있고 행이 있을 때만 `curated_repos`를 읽습니다. 읽기마다 1.5초 제한, 실패하면 30초 동안 DB를 건너뜁니다. 미연결·빈 표·오류면 정적 215개 카탈로그를 씁니다. 행은 다시 검증하고 GitHub 주소는 이름으로 새로 만듭니다. `error_patterns`도 같은 방식으로 읽고, 실패하면 정적 40개를 씁니다. 화면은 `lib/catalog-cache.ts`(`use cache`, 약 5분 갱신)를 거쳐 둘을 읽습니다. 방문자가 붙인 오류 로그는 이 과정에 들어가지 않습니다.
- `npm run db:seed`, `npm run db:sync` 스크립트는 운영자 컴퓨터에서 서비스 키로 실행합니다. 키와 토큰은 환경 변수에서만 읽고 출력하지 않습니다. 동기화는 `api.github.com`에만 요청하고, 404·비공개·보관(archived)·이름 변경은 경고만 하고 행을 지우거나 키를 바꾸지 않습니다.
- 캐시는 L1 메모리 + L2 `api_cache`입니다. L2 호출마다 1.5초 제한이 있고, 실패하면 30초 동안 L2를 건너뛰고 메모리만 씁니다. 요청은 깨지지 않습니다.
- `/api/stats`
  - `GET ?repo=소유자/저장소` 또는 `?top=N`(최대 50): `SAFE_NAME` 검증, IP당 1분 60회. DB가 없으면 `{ enabled: false }`.
  - `POST { fullName, event }`: JSON·Origin·본문 1KB 검사, IP당 1분 30회(추천 API와 별도 한도). 같은 방문자·저장소·이벤트는 10분에 한 번만 셉니다(메모리에서만 판단, IP는 저장하지 않음). DB가 없으면 `{ ok: true, persisted: false }`.
- `/api/submissions` `POST { repoUrl, reason }`: JSON·Origin·본문 2KB 검사, IP당 10분 3회·전체 10분 30회. 주소는 `https://github.com/소유자/저장소`만 받고(다른 호스트, 포트, 계정 정보, 쿼리, 하위 경로 거절), 이유는 5–300자에 제어·양방향 문자를 거절합니다. GitHub에서 비공개이거나 없는 저장소는 거절합니다. DB가 없으면 503 안내. `/store`의 제보 화면이 이 경로를 쓰고 주소와 이유만 보냅니다. 제보는 자동으로 공개되지 않습니다.

### 앞으로도 지킬 것


- 사용자 LLM API 키는 데이터베이스에 저장하지 않습니다. 키는 계속 브라우저에만 둡니다.
- 데이터베이스에는 공개 저장소 캐시와, 민감하지 않은 북마크·체크리스트만 둡니다. 캐시는 `lib/cache.ts`의 `CacheStore` 인터페이스를 구현해 바꿔 끼웁니다.
- 사용자 소유 테이블은 모두 Row Level Security를 켭니다. 정책은 `auth.uid() = user_id`입니다.
- `service_role` 키는 서버에서만 읽고, `NEXT_PUBLIC_` 이름으로 노출하지 않습니다.
- 조회는 파라미터 바인딩을 쓰고, 페이지 크기 상한과 요청 제한을 둡니다.
- 이후의 오류 로그와 검색 로그에서는 토큰과 비밀값을 가립니다.
- 캐시와 로그에는 TTL을 두고 자동으로 만료합니다.
- 사용자는 자기 북마크와 체크리스트를 직접 삭제할 수 있어야 합니다.
