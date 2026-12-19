import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR } from "next/font/google";
import { AppShell } from "@/components/app-shell";
import "./globals.css";

const noto = Noto_Sans_KR({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto",
  display: "swap",
});

export const metadata: Metadata = {
  title: "openbuild.kr — 한국어 오픈소스 스토어",
  description:
    "로그인 없이 한국어로 찾고, 검증된 GitHub 저장소와 README 분석, 단계별 시작 가이드까지 이어 주는 개발자 스토어입니다.",
};

export const viewport: Viewport = {
  themeColor: "#07080a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${noto.variable} h-full antialiased`}>
      <body className="min-h-full bg-canvas text-ink">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
