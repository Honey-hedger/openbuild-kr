import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-meta";
import { Suspense } from "react";
import { ExploreChoice } from "@/components/explore-view";

export const metadata: Metadata = pageMetadata({
  title: "어떻게 만들까요?",
  description: "이미 있는 오픈소스를 써서 만들지, AI로 처음부터 새로 만들지 하나를 고릅니다.",
  path: "/explore",
  index: false,
});

export default function ExplorePage() {
  return (
    <Suspense fallback={<main className="mx-auto min-h-[60svh] max-w-3xl px-4 py-10" aria-busy="true" />}>
      <ExploreChoice />
    </Suspense>
  );
}
