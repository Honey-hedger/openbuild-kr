import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

// Glyph subsets of Noto Sans KR (see assets/fonts/README.md). Satori's default font has no Hangul.
const regular = readFile(join(process.cwd(), "assets/fonts/NotoSansKR-og-400.ttf"));
const bold = readFile(join(process.cwd(), "assets/fonts/NotoSansKR-og-700.ttf"));

const LABELS = [
  { text: "검증된 오픈소스 215개", color: "#57c1ff" },
  { text: "새로 만들기 가이드", color: "#59d499" },
  { text: "에러 119", color: "#ff6161" },
];

/** 1200×630 share image for opengraph-image and twitter-image. */
export async function renderOgImage() {
  const [regularData, boldData] = await Promise.all([regular, bold]);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#07080a",
          padding: "64px 80px",
          fontFamily: "Noto Sans KR",
          color: "#f4f4f6",
        }}
      >
        <div style={{ display: "flex", fontSize: 30, fontWeight: 700, color: "#cdcdcd", letterSpacing: -0.5 }}>
          openbuild.kr
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 700, letterSpacing: -2, lineHeight: 1.15 }}>
            어떤 걸 만드시겠습니까?
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              marginTop: 36,
              width: 760,
              height: 84,
              padding: "0 14px",
              borderRadius: 14,
              border: "2px solid #242728",
              background: "#101111",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 56,
                height: 56,
                borderRadius: 10,
                background: "#ffffff",
                color: "#000000",
                fontSize: 32,
                fontWeight: 700,
              }}
            >
              →
            </div>
          </div>
          <div style={{ display: "flex", marginTop: 32, fontSize: 34, color: "#9c9c9d" }}>
            한국어 오픈소스 탐색 & AI 시작 가이드
          </div>
        </div>

        <div style={{ display: "flex", gap: 16 }}>
          {LABELS.map((label) => (
            <div
              key={label.text}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "10px 18px",
                borderRadius: 10,
                border: "1px solid rgba(255,255,255,0.08)",
                fontSize: 24,
                color: "#cdcdcd",
              }}
            >
              <div style={{ display: "flex", width: 14, height: 14, borderRadius: 4, background: label.color }} />
              {label.text}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Noto Sans KR", data: regularData, weight: 400, style: "normal" },
        { name: "Noto Sans KR", data: boldData, weight: 700, style: "normal" },
      ],
    },
  );
}
