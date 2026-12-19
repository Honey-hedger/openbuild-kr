import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StartWizard } from "@/components/start-wizard";
import { catalogCard, parseRepoRoute } from "@/lib/repo-route";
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
  if (!fullName) return { title: "시작 가이드를 찾을 수 없음 — openbuild.kr" };
  return {
    title: `${fullName} 시작 가이드 — openbuild.kr`,
    description: `${fullName}를 고른 AI 도구로 시작하는 4단계 가이드입니다.`,
  };
}

export default async function RepoStartPage({ params }: { params: Promise<RepoParams> }) {
  const { owner, name } = await params;
  const fullName = parseRepoRoute(owner, name);
  if (!fullName) notFound();
  return (
    <Suspense fallback={<main className="mx-auto min-h-[60svh] max-w-3xl px-4 py-8" aria-busy="true" />}>
      <StartWizard fullName={fullName} catalog={catalogCard(fullName)} />
    </Suspense>
  );
}
