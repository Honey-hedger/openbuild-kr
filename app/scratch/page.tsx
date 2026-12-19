import type { Metadata } from "next";
import { Suspense } from "react";
import { ScratchWizard } from "@/components/scratch-wizard";

export const metadata: Metadata = {
  title: "AI로 새로 만들기 — openbuild.kr",
  description: "실행 환경, AI 도구, 스타터 규칙, 첫 설계 프롬프트를 한 단계씩 고릅니다.",
};

export default function ScratchPage() {
  return (
    <Suspense fallback={<main className="mx-auto min-h-[60svh] max-w-3xl px-4 py-8" aria-busy="true" />}>
      <ScratchWizard />
    </Suspense>
  );
}
