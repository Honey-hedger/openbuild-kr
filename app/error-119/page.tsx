import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-meta";
import { Error119Page } from "@/components/error-119-page";

export const metadata: Metadata = pageMetadata({
  title: "에러 119 · 설치·실행 오류 해결",
  description:
    "초보자가 자주 보는 설치·실행 오류 20가지를 찾고, 오류 메시지를 붙이면 원인과 바로 할 일, AI 수정 프롬프트를 만들어 줍니다. 붙인 내용은 서버로 보내지 않습니다.",
  path: "/error-119",
});

export default function Error119Route() {
  return <Error119Page />;
}
