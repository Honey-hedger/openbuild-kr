import type { Metadata } from "next";
import { HomePrompt } from "@/components/home-prompt";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME} — 어떤 걸 만드시겠습니까?` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

export default function Home() {
  return <HomePrompt />;
}
