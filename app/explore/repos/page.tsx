import type { Metadata } from "next";
import { Suspense } from "react";
import { ExploreRepos } from "@/components/explore-view";

export const metadata: Metadata = {
  title: "추천 오픈소스 — openbuild.kr",
  description: "만들고 싶은 것에 맞는 검증된 오픈소스 Top 3입니다.",
};

export default function ExploreReposPage() {
  return (
    <Suspense fallback={<main className="mx-auto min-h-[60svh] max-w-3xl px-4 py-8" aria-busy="true" />}>
      <ExploreRepos />
    </Suspense>
  );
}
