/** Public origin for metadata, sitemap and robots. Override with NEXT_PUBLIC_SITE_URL on another domain. */
function siteOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (raw) {
    try {
      const url = new URL(raw);
      if (url.protocol === "https:" || url.hostname === "localhost") return url.origin;
    } catch {
      // fall through to the default
    }
  }
  return "https://openbuild-kr.vercel.app";
}

export const SITE_URL = siteOrigin();
export const SITE_NAME = "openbuild.kr";
export const SITE_TAGLINE = "한국어 오픈소스 탐색 & AI 시작 가이드";
export const SITE_DESCRIPTION =
  "만들고 싶은 것을 한국어로 적으면, 검증된 오픈소스를 가져다 쓸지 AI로 처음부터 만들지 고르고 단계별 시작 가이드와 에러 119로 이어 줍니다. 로그인 없이 씁니다.";
