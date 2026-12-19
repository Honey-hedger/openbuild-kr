import type { Metadata } from "next";
import { Suspense } from "react";
import { ExploreView } from "@/components/explore-view";

export const metadata: Metadata = {
  title: "어떻게 시작할까요? — openbuild.kr",
  description: "검증된 오픈소스를 가져다 쓸지, AI로 처음부터 새로 만들지 한 화면에서 비교합니다.",
};

function ExploreFallback() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8" aria-busy="true">
      <div className="h-[74px] max-w-3xl" />
      <div className="mt-8 h-8 w-56 rounded bg-elevated" />
      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="h-96 rounded-[10px] border border-line bg-surface" />
        <div className="h-96 rounded-[10px] border border-line bg-surface" />
      </div>
    </main>
  );
}

export default function ExplorePage() {
  return (
    <Suspense fallback={<ExploreFallback />}>
      <ExploreView />
    </Suspense>
  );
}
