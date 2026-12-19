import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-meta";
import { Suspense } from "react";
import { ExploreRepos } from "@/components/explore-view";

export const metadata: Metadata = pageMetadata({
  title: "추천 오픈소스 Top 3",
  description: "만들고 싶은 것에 맞는 검증된 공개 오픈소스 세 개를 난이도·설치 시간·스타 수와 함께 보여 줍니다.",
  path: "/explore/repos",
  index: false,
});

export default function ExploreReposPage() {
  return (
    <Suspense fallback={<main className="mx-auto min-h-[60svh] max-w-3xl px-4 py-8" aria-busy="true" />}>
      <ExploreRepos />
    </Suspense>
  );
}
