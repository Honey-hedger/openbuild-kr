import type { Metadata } from "next";
import { StoreHome } from "@/components/store-home";

export const metadata: Metadata = {
  title: "스토어 — openbuild.kr",
  description: "검증된 공개 오픈소스 60개를 카테고리와 난이도로 둘러봅니다.",
};

export default function StorePage() {
  return <StoreHome />;
}
