import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-meta";
import { Suspense } from "react";
import { ScratchWizard } from "@/components/scratch-wizard";

export const metadata: Metadata = pageMetadata({
  title: "AI로 새로 만들기 가이드",
  description: "실행 환경, 비용과 배포, AI 도구를 고르면 MVP 폴더 구조와 보안 원칙이 담긴 규칙 파일, 첫 설계 프롬프트를 만들어 줍니다.",
  path: "/scratch",
});

export default function ScratchPage() {
  return (
    <Suspense fallback={<main className="mx-auto min-h-[60svh] max-w-3xl px-4 py-8" aria-busy="true" />}>
      <ScratchWizard />
    </Suspense>
  );
}
