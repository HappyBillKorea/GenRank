import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DISCLAIMER, GAME_NAME, SOURCE, TAGLINE } from "@/game/config";

export const alt = `${GAME_NAME} — ${TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const file = (p: string) => readFile(join(process.cwd(), p));
const FONT = "node_modules/@fontsource/black-han-sans/files/black-han-sans";

// 제목은 그림에 그려 넣지 않고 여기서 얹는다: GAME_NAME 만 바꾸면 대표 이미지도 바뀐다.
export default async function Image() {
  const [ko, latin, art] = await Promise.all([file(`${FONT}-korean-400-normal.woff`), file(`${FONT}-latin-400-normal.woff`), file("src/app/og-art.jpg")]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0a120e", color: "#fff", fontFamily: "K, L" }}>
        <img src={`data:image/jpeg;base64,${art.toString("base64")}`} alt="" width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 64px", width: 700 }}>
          <div style={{ fontSize: 116, lineHeight: 1.1 }}>{GAME_NAME}</div>
          <div style={{ fontSize: 42, marginTop: 14, color: "#e2b13c" }}>{TAGLINE}</div>
          <div style={{ fontSize: 23, marginTop: 56, color: "#c3cfc8" }}>{`${SOURCE} · ${DISCLAIMER}`}</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "K", data: ko }, { name: "L", data: latin }] },
  );
}
