import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TrackGuideStart } from "@/components/repo-interest";
import { StartWizard } from "@/components/start-wizard";
import { pageMetadata } from "@/lib/page-meta";
import { getCatalogCard } from "@/lib/catalog-cache";
import { parseRepoRoute, repoHref } from "@/lib/repo-route";
import { SEED_REPOS } from "@/lib/seed-catalog";

type RepoParams = { owner: string; name: string };

export function generateStaticParams(): RepoParams[] {
  return SEED_REPOS.map((repo) => {
    const [owner, name] = repo.fullName.split("/");
    return { owner: owner ?? "", name: name ?? "" };
  });
}

export async function generateMetadata({ params }: { params: Promise<RepoParams> }): Promise<Metadata> {
  const { owner, name } = await params;
  const fullName = parseRepoRoute(owner, name);
  if (!fullName) return { title: "시작 가이드를 찾을 수 없어요", robots: { index: false, follow: false } };
  const href = repoHref(fullName);
  return pageMetadata({
    title: `${fullName} 단계별 시작 가이드`,
    description: `${fullName}를 고른 AI 도구로 시작하는 4단계 가이드: 도구 선택, 설치 준비, 스타터 규칙, 첫 프롬프트.`,
    path: href ? `${href}/start` : "/store",
    index: false,
  });
}

export default async function RepoStartPage({ params }: { params: Promise<RepoParams> }) {
  const { owner, name } = await params;
  const fullName = parseRepoRoute(owner, name);
  if (!fullName) notFound();
  const catalog = await getCatalogCard(fullName);
  return (
    <>
      <TrackGuideStart fullName={fullName} />
      <Suspense fallback={<main className="mx-auto min-h-[60svh] max-w-3xl px-4 py-8" aria-busy="true" />}>
        <StartWizard fullName={fullName} catalog={catalog} />
      </Suspense>
    </>
  );
}
