import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// 공유 그림(1200×630). 화면과 같은 Pretendard, 같은 색(차분한 종이색 바탕 + 강조색 하나).
const font = (file: string) => readFile(join(process.cwd(), "node_modules/pretendard/dist/public/static", file));
let fonts: Promise<[Buffer, Buffer]> | null = null;
const loadFonts = () =>
  (fonts ??= Promise.all([font("Pretendard-SemiBold.otf"), font("Pretendard-ExtraBold.otf")]).catch((e) => {
    fonts = null;
    throw e;
  }));

export const OG_SIZE = { width: 1200, height: 630 };
const C = { paper: "#f2f0ea", card: "#fffdf9", ink: "#23211d", sub: "#5e5951", line: "#dad5ca", accent: "#a84b14" };
const clip = (s: string, n: number) => (Array.from(s).length > n ? Array.from(s).slice(0, n - 1).join("") + "…" : s);

export async function ogImage({ eyebrow, title, lines, foot }: { eyebrow: string; title: string; lines: string[]; foot: string }) {
  const [semi, extra] = await loadFonts();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: C.paper, padding: "64px 72px", fontFamily: "P", color: C.ink }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 28, fontWeight: 600, color: C.sub }}>
          <svg width="44" height="44" viewBox="0 0 32 32" fill="none">
            <path d="M7 3h18v26l-3-2-3 2-3-2-3 2-3-2-3 2V3z" fill={C.card} stroke={C.ink} strokeWidth="2" strokeLinejoin="round" />
            <path d="M11 10h10M11 14h7" stroke="#8e887e" strokeWidth="2" strokeLinecap="round" />
            <path d="m11.5 20 3 3 6-6.5" stroke={C.accent} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {eyebrow}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.15, letterSpacing: -2 }}>{clip(title, 34)}</div>
          {lines.map((l) => (
            <div key={l} style={{ fontSize: 32, fontWeight: 600, color: C.sub, lineHeight: 1.35 }}>
              {clip(l, 46)}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", borderTop: `2px solid ${C.ink}`, paddingTop: 22, fontSize: 24, fontWeight: 600, color: C.sub }}>
          <span>{foot}</span>
          <span style={{ color: C.accent }}>출처: GenRank.com</span>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "P", data: semi, weight: 600, style: "normal" },
        { name: "P", data: extra, weight: 800, style: "normal" },
      ],
    },
  );
}
