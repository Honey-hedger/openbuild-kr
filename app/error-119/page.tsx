import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-meta";
import { Suspense } from "react";
import { Error119Page, Error119WithContext } from "@/components/error-119-page";
import { getErrorPatterns } from "@/lib/catalog-cache";

export async function generateMetadata(): Promise<Metadata> {
  const { patterns } = await getErrorPatterns();
  return pageMetadata({
    title: "에러 119 · 설치·실행 오류 해결",
    description:
      `초보자가 자주 보는 설치·실행 오류 ${patterns.length}가지를 찾고, 오류 메시지를 붙이면 원인과 바로 할 일, AI 수정 프롬프트를 만들어 줍니다. 붙인 내용은 서버로 보내지 않습니다.`,
    path: "/error-119",
  });
}

export default async function Error119Route() {
  // Supabase error_patterns when connected, otherwise the static list. Only the pattern list comes
  // from the server; the visitor's log is matched in the browser and never sent.
  const { patterns } = await getErrorPatterns();
  return (
    <Suspense fallback={<Error119Page patterns={patterns} />}>
      <Error119WithContext patterns={patterns} />
    </Suspense>
  );
}
