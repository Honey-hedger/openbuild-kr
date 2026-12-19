import { renderOgImage } from "@/lib/og-image";

export const alt = "openbuild.kr — 어떤 걸 만드시겠습니까? 한국어 오픈소스 탐색 & AI 시작 가이드";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return renderOgImage();
}
