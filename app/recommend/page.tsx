import type { Metadata } from "next";
import { RecommendFlow } from "@/components/recommend-flow";

export const metadata: Metadata = {
  title: "AI 맞춤 추천 — openbuild.kr",
  description: "만들고 싶은 것을 한국어로 적으면 공개 오픈소스를 고르고, 상세와 시작 가이드로 이어 줍니다.",
};

export default function RecommendPage() {
  return <RecommendFlow />;
}
