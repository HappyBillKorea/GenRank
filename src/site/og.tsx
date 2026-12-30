// 화면마다 다른 공유 그림. 글과 숫자만으로 만든다(로고 없음).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { DISCLAIMER, GAME_NAME, SOURCE } from "@/game/config";

export const size = { width: 1200, height: 630 };
const font = (p: string) => readFile(join(process.cwd(), "node_modules", p));
let fonts: Promise<Buffer[]> | null = null;

export async function picture({ top, title, big, note }: { top: string; title: string; big: string; note: string }) {
  const [ko, la, body] = await (fonts ??= Promise.all([font("@fontsource/black-han-sans/files/black-han-sans-korean-400-normal.woff"), font("@fontsource/black-han-sans/files/black-han-sans-latin-400-normal.woff"), font("pretendard/dist/web/static/woff/Pretendard-Bold.woff")]));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 64px 48px", background: "#0c1a13", color: "#eef3ef", fontFamily: "La, Ko, Body" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 38 }}><span>{GAME_NAME}</span><span style={{ color: "#e2b13c" }}>{top}</span></div>
        <div style={{ display: "flex", flexDirection: "column" }}><span style={{ fontSize: title.length > 16 ? 62 : 80, lineHeight: 1.15 }}>{title}</span><span style={{ fontSize: 124, lineHeight: 1.2, color: "#e2b13c" }}>{big}</span><span style={{ fontFamily: "Body", fontSize: 34, color: "#c3cfc8", marginTop: 10 }}>{note}</span></div>
        <span style={{ fontFamily: "Body", fontSize: 24, color: "#93a39a" }}>{`${SOURCE} · ${DISCLAIMER}`}</span>
      </div>
    ),
    { ...size, fonts: [{ name: "Ko", data: ko }, { name: "La", data: la }, { name: "Body", data: body }], headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
  );
}
