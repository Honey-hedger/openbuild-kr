import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RepoDetailView } from "@/components/repo-detail-view";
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
  if (!fullName) return { title: "저장소를 찾을 수 없어요", robots: { index: false, follow: false } };
  const card = await getCatalogCard(fullName);
  const headline = card?.headlineKo ?? card?.summaryKo[0];
  const description = headline
    ? `${headline} ${card?.useCaseKo ?? ""} 한국어 소개, 실시간 README 분석, 설치 명령과 단계별 시작 가이드.`.replace(/\s+/g, " ").trim()
    : `${fullName} 공개 저장소의 실시간 README 분석과 설치 명령, 단계별 시작 가이드입니다.`;
  const repoName = fullName.split("/")[1] ?? fullName;
  return pageMetadata({
    title: `${repoName} (${fullName}) 한국어 소개와 시작 가이드`,
    description: description.slice(0, 160),
    path: repoHref(fullName) ?? "/store",
    // Only catalog repos (static or Supabase curated_repos) are indexed. Other public names reach this
    // page from live search.
    index: Boolean(card),
  });
}

export default async function RepoDetailPage({ params }: { params: Promise<RepoParams> }) {
  const { owner, name } = await params;
  const fullName = parseRepoRoute(owner, name);
  if (!fullName) notFound();
  // A repo that exists only in Supabase is not prerendered; it renders on first visit from its row.
  const catalog = await getCatalogCard(fullName);
  return <RepoDetailView fullName={fullName} catalog={catalog} />;
}
