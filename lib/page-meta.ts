import type { Metadata } from "next";
import { SITE_NAME } from "./site";

/**
 * Title, description, canonical and share tags for one page.
 * Child `openGraph`/`twitter` objects replace the root ones, so every field is set here again.
 * The share image comes from app/opengraph-image.tsx and app/twitter-image.tsx; it is named again
 * here because a child openGraph object drops the root file-based image.
 */
const SHARE_IMAGE = { width: 1200, height: 630, alt: `${SITE_NAME} — 어떤 걸 만드시겠습니까? 한국어 오픈소스 탐색 & AI 시작 가이드` };

export function pageMetadata(args: { title: string; description: string; path: string; index?: boolean }): Metadata {
  const fullTitle = `${args.title} — ${SITE_NAME}`;
  return {
    title: args.title,
    description: args.description,
    alternates: { canonical: args.path },
    openGraph: {
      type: "website",
      locale: "ko_KR",
      siteName: SITE_NAME,
      title: fullTitle,
      description: args.description,
      url: args.path,
      images: [{ url: "/opengraph-image", ...SHARE_IMAGE }],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: args.description,
      images: [{ url: "/twitter-image", ...SHARE_IMAGE }],
    },
    robots: args.index === false ? { index: false, follow: true } : undefined,
  };
}
