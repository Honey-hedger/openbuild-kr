import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-meta";
import { StoreHome } from "@/components/store-home";

export const metadata: Metadata = pageMetadata({
  title: "오픈소스 스토어 · 검증된 저장소 100개",
  description: "PDF·영상·금융·자동화·AI·노트·블로그·셀프호스팅 분야의 검증된 공개 오픈소스 100개를 난이도와 준비 시간으로 둘러보고 저장해 둡니다.",
  path: "/store",
});

export default function StorePage() {
  return <StoreHome />;
}
