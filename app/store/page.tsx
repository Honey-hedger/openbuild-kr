import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-meta";
import { StoreHome } from "@/components/store-home";
import { getStoreCatalog } from "@/lib/catalog-cache";

export async function generateMetadata(): Promise<Metadata> {
  const { cards } = await getStoreCatalog();
  return pageMetadata({
    title: `오픈소스 스토어 · 검증된 저장소 ${cards.length}개`,
    description: `PDF·영상·금융·자동화·AI·노트·블로그·셀프호스팅 분야의 검증된 공개 오픈소스 ${cards.length}개를 난이도와 준비 시간으로 둘러보고 저장해 둡니다.`,
    path: "/store",
  });
}

export default async function StorePage() {
  // Supabase curated_repos when connected, otherwise the static catalog. Refreshed about every 5 minutes.
  const { cards } = await getStoreCatalog();
  return <StoreHome catalog={cards} />;
}
