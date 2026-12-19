import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RepoDetailView } from "@/components/repo-detail-view";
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
  if (!fullName) return { title: "저장소를 찾을 수 없음 — openbuild.kr" };
  return {
    title: `${fullName} — openbuild.kr`,
    description: `${fullName} 공개 저장소의 한국어 소개와 실시간 README 분석입니다.`,
  };
}

export default async function RepoDetailPage({ params }: { params: Promise<RepoParams> }) {
  const { owner, name } = await params;
  const fullName = parseRepoRoute(owner, name);
  if (!fullName) notFound();
  return <RepoDetailView fullName={fullName} catalog={catalogCard(fullName)} />;
}
