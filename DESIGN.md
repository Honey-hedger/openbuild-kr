# DESIGN.md — openbuild.kr

openbuild.kr은 한국어 우선 오픈소스 스토어이자, 저장소 상세·시작 가이드·맞춤 추천·에러 119를 페이지로 나눈 개발자 디렉터리입니다. 이 문서는 Raycast Store / Product Hunt 목록의 어두운 표면과 다단계 IA를 기준으로 합니다.

## 1. 스택

- Next.js 16 (App Router) + React 19 + Tailwind CSS 4.
- 아이콘은 `lucide-react`만 씁니다. 외부 CDN 아이콘·스크립트는 넣지 않습니다.
- 소스 위치는 저장소 루트의 `app/`, `components/`, `lib/`입니다.
- 색 토큰은 `app/globals.css`의 `:root` 변수 + `@theme inline`으로 정의합니다. 아래 토큰 밖의 브랜드 색을 추가하지 않습니다.
- 폰트는 `app/layout.tsx`에서 `next/font/google`의 `Noto_Sans_KR`(400/500/600/700)을 셀프 호스팅합니다.

## 2. 방향

- **어두운 개발자 스토어**: Raycast Store의 표면 단계와 Product Hunt 목록의 스캔 가능한 카드 위계를 따릅니다.
- **AI 슬롭 금지**: 보라·분홍 그라데이션, 네온 글로우, 유리 효과, 의미 없는 이모지 장식, 카드 hover lift는 쓰지 않습니다.
- 장식보다 정보: 카드 하나가 "무엇인지, 얼마나 쉬운지, 다음에 어디로 가는지"를 바로 답해야 합니다.
- 한 화면에 한 가지 일만 둡니다. 스토어 홈에 추천 설문, 에러 119, 시작 가이드를 같이 쌓지 않습니다.

## 3. 색 토큰 (`app/globals.css` 기준)

| 역할 | 토큰 | 값 | 용도 |
| --- | --- | --- | --- |
| 캔버스 | `--canvas` | `#07080a` | 페이지 배경 |
| 표면 | `--surface` | `#0d0d0d` | 내비, 사이드바 |
| 올라온 표면 | `--elevated` | `#101111` | 검색창, 입력, 보조 패널 |
| 카드 | `--card` | `#121212` | 스토어 카드, 모달 |
| 카드 hover 선 | `--card-hover` | `#2f3336` | hover 시 테두리만 밝힘. 들어 올리지 않음 |
| 가는 선 | `--line` | `#242728` | 기본 테두리 |
| 부드러운 선 | `--line-soft` | `rgba(255,255,255,0.08)` | 구분, 칩 |
| 강한 선 | `--line-strong` | `rgba(255,255,255,0.16)` | 포커스, 선택 |
| 제목 | `--ink` | `#f4f4f6` | 제목, 기본 글자 |
| 본문 | `--body` | `#cdcdcd` | 설명 |
| 보조 | `--muted` | `#9c9c9d` | 메타, 안내 |
| 흐린 글자 | `--ash` | `#6a6b6c` | 비활성, 힌트 |
| 주 버튼 | `--cta` / `--cta-ink` | `#ffffff` / `#000000` | 화면당 하나인 주 CTA |
| 주 버튼 hover | `--cta-hover` | `#e8e8e8` | hover/active |

카테고리·프로젝트 아이콘 타일(36–40px, `rounded-lg`) 안에서만 쓰는 강조:

| 이름 | 전경 | 배경 |
| --- | --- | --- |
| Blue | `#57c1ff` | `rgba(87,193,255,0.14)` |
| Red | `#ff6161` | `rgba(255,97,97,0.14)` |
| Green | `#59d499` | `rgba(89,212,153,0.14)` |
| Yellow | `#ffc533` | `rgba(255,197,51,0.14)` |
| Neutral | `#d3d3d4` | `rgba(255,255,255,0.08)` |

- 주 CTA는 흰색 배경·검정 글자입니다. 한 뷰포트에 분명한 주 버튼은 하나만 둡니다.
- 아이콘 타일 색은 카드 전체를 물들이지 않습니다.
- 다크 전용(`color-scheme: dark`)입니다.
- 깊이는 테두리로 표현하고, 큰 그림자·글로우는 쓰지 않습니다.

## 4. 타이포그래피

- 기본: 셀프 호스팅 **Noto Sans KR** 400/500/600/700. 외부 CDN `<link>`는 넣지 않습니다.
- 숫자: 스타, 준비 시간(분), 결과 개수, 단계 번호에 `tabular-nums`.
- 한글: `word-break: keep-all; line-break: strict; overflow-wrap: break-word`.
- 스케일:
  - 페이지 제목: 28–32px / 1.25, `font-semibold`, `tracking-tight`
  - 섹션 제목: 18–20px / 1.35
  - 카드 제목: 15–16px / 1.4, `font-semibold`
  - 본문: 14px / 1.7
  - 메타: 12px / 1.5
- 굵기는 400 / 500 / 600 / 700만 씁니다.

## 5. 형태와 간격

- 카드·버튼 반경은 `8–10px`. 알약 반경은 짧은 필터·단축키 칩에만 씁니다.
- 여백은 넉넉히 두고, 모바일(390px) 터치 영역은 **최소 44px**입니다.
- `viewport-fit=cover`와 `safe-area` inset을 씁니다.
- 카드 hover는 테두리 밝기만 바꿉니다. `translate`/`scale`로 들어 올리지 않습니다.
- hover 스타일은 `@media (hover: hover) and (pointer: fine)` 안에서만 적용합니다.

## 6. 정보 구조 (다단계)

공유 크롬: 얇은 sticky 상단 내비. `openbuild.kr` → `/`, `스토어` → `/`, `AI 추천` → `/recommend`, `에러 119` → `/error-119`, `AI 연결`은 어느 페이지에서나 BYOK 모달을 엽니다.

1. **`/` 스토어 탐색**  
   짧은 제목, 한 줄 설명, `/` 단축키로 포커스되는 커맨드 팔레트형 검색. 데스크톱은 카테고리 사이드바(`lg:grid-cols-[220px_1fr]`), 모바일은 가로 스크롤 카테고리. 난이도 칩, 정렬, `60개 중 N개`. 카드를 누르면 `/repo/[owner]/[name]`. 이 페이지에는 에러 119, 추천 설문, 시작 가이드를 두지 않습니다.

2. **`/repo/[owner]/[name]` 상세**  
   `SAFE_NAME`으로 검증하고, 아니면 `notFound()`. 카탈로그 60개와 추천이 돌려준 공개 `owner/name` 모두 다룹니다. 실시간 README는 `POST /api/repo-detail`. 주 CTA는 **단계별 시작 가이드**.

3. **`/repo/[owner]/[name]/start` 시작 위자드**  
   한 번에 한 단계: `1. AI 도구 선택` → `2. 설치 · 환경 준비` → `3. 스타터 규칙` → `4. 첫 프롬프트`. `이전` / `다음`.

4. **`/recommend` 맞춤 추천**  
   1단계 상황 입력, 2단계 `POST /api/recommend` 결과. 각 결과는 상세와 시작 가이드로 이어집니다.

5. **`/error-119` 에러 119**  
   20개 패턴 검색·필터와 로그 붙여 넣기 진단. 로그는 서버로 보내지 않습니다.

## 7. 카드

- 스토어 카드: 카테고리 아이콘 타일, 저장소 이름 + 흐린 `owner/`, 한국어 소개 최대 2줄, 하단 메타(언어 점, ★ 스타 `tabular-nums`, `~N분`, 난이도).
- 한 줄 소개는 구체적인 한국어 한두 문장입니다.
- 빈 상태: "조건에 맞는 저장소가 없어요"와 다음 행동(필터 초기화). 일러스트는 넣지 않습니다.
- LLM 요약에는 `AI 생성 요약`을 표시합니다.

## 8. 반응형·모바일 (기준 390px)

- 버튼·칩·탭 터치 영역은 최소 44px.
- 카테고리 스트립은 가로 스크롤 한 줄, 칩 글자는 줄바꿈하지 않습니다.
- 카드 그리드는 390px 1열, 태블릿 2열, 넓은 화면 2–3열.
- 페이지 가로 스크롤이 생기면 안 됩니다. 긴 이름은 `min-w-0` + 말줄임.
- 모달: `role="dialog"`, `aria-modal="true"`, 포커스 이동·복귀, `Escape`, 배경 스크롤 잠금.
- 입력 글자는 16px 이상으로 두어 iOS 확대를 막습니다.

## 9. 절대 바꾸지 않는 제품 규칙

- **AI 도구 중립**: `Cursor`, `Claude Code`, `ChatGPT`, `Claude`, `Grok`과 BYOK 제공자 `OpenRouter`, `Groq`, `Gemini`, `xAI`는 모두 동등합니다. "추천" 배지, 강조 색, 우선 배치를 주지 않습니다.
- **보안 유지 (`SECURITY.md`)**:
  - 폰트·에셋은 CSP에 맞게 셀프 호스팅합니다.
  - `dangerouslySetInnerHTML`을 쓰지 않습니다. README 발췌와 코드는 React 텍스트로만 그립니다.
  - 응답 헤더(`Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Powered-By` 미전송)를 바꾸지 않습니다.
  - API 제한, 요청 검증, 키 저장 방식은 디자인 작업에서 건드리지 않습니다.
  - BYOK 키는 기본 `sessionStorage`, 선택 시에만 기억, `내 키·기록 전부 지우기`로 지웁니다.

## 10. 작업 후 점검

- `npm run lint && npm run typecheck && npm run check && npm run build` 통과.
- 1280px와 390px에서 `/`, `/repo/jsvine/pdfplumber`, `/repo/jsvine/pdfplumber/start`, `/recommend`, `/error-119`를 확인합니다.
- `.claude/skills/`의 `frontend-design`, `mobile-native`, `no-slop-ui`로 마감 점검을 합니다.
