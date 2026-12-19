import type { Metadata } from "next";
import { Suspense } from "react";
import { ExploreChoice } from "@/components/explore-view";

export const metadata: Metadata = {
  title: "어떻게 만들까요? — openbuild.kr",
  description: "이미 있는 오픈소스를 쓸지, AI로 처음부터 만들지 고릅니다.",
};

export default function ExplorePage() {
  return (
    <Suspense fallback={<main className="mx-auto min-h-[60svh] max-w-3xl px-4 py-10" aria-busy="true" />}>
      <ExploreChoice />
    </Suspense>
  );
}
