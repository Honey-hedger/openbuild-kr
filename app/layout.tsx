import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR } from "next/font/google";
import "./globals.css";

const noto = Noto_Sans_KR({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-noto",
  display: "swap",
});

export const metadata: Metadata = {
  title: "openbuild kr — 한국어로 고르는 오픈소스",
  description:
    "로그인 없이 만들고 싶은 것을 한국어로 말하면, GitHub 오픈소스와 작은 새 프로젝트, 그리고 쓰는 AI 도구에 붙여 넣을 프롬프트까지 이어 줍니다.",
};

export const viewport: Viewport = {
  themeColor: "#f3efe6",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${noto.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
