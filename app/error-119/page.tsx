import type { Metadata } from "next";
import { Error119Page } from "@/components/error-119-page";

export const metadata: Metadata = {
  title: "에러 119 — openbuild.kr",
  description: "자주 보는 설치·실행 오류를 찾고, 붙인 로그로 원인과 AI 수정 프롬프트를 만듭니다. 로그는 서버로 보내지 않습니다.",
};

export default function Error119Route() {
  return <Error119Page />;
}
