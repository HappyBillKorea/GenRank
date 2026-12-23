import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DISCLAIMER, GAME_NAME, RARITY_NAME, SOURCE, TAGLINE, type Rarity } from "@/game/config";

export const alt = `${GAME_NAME} — ${TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const CARDS: [Rarity, string, string, number][] = [["epic", "#6a3ad0", "#fff", -14], ["rare", "#1668c4", "#fff", 14], ["legend", "#f3b90a", "#2c2000", 0]];

export default async function Image() {
  const font = await readFile(join(process.cwd(), "node_modules/@fontsource/black-han-sans/files/black-han-sans-korean-400-normal.woff"));
  const latin = await readFile(join(process.cwd(), "node_modules/@fontsource/black-han-sans/files/black-han-sans-latin-400-normal.woff"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: "#0f6538", color: "#fff", fontFamily: "K, L", padding: "0 70px", position: "relative" }}>
        {[1, 3, 5].map((i) => <div key={i} style={{ position: "absolute", left: 0, top: i * 105, width: 1200, height: 105, background: "#12703f" }} />)}
        <div style={{ display: "flex", flexDirection: "column", width: 700 }}>
          <div style={{ fontSize: 132, color: "#ffd84a", lineHeight: 1.1 }}>{GAME_NAME}</div>
          <div style={{ fontSize: 46, marginTop: 14 }}>{TAGLINE}</div>
          <div style={{ fontSize: 26, marginTop: 60, color: "#d3ead9" }}>{`${SOURCE} · ${DISCLAIMER}`}</div>
        </div>
        <div style={{ display: "flex", position: "relative", width: 360, height: 430 }}>
          {CARDS.map(([r, bg, fg, deg]) => (
            <div key={r} style={{ position: "absolute", left: 60 + deg * 5, top: 50 + Math.abs(deg), width: 230, height: 330, borderRadius: 22, background: bg, color: fg, border: "6px solid #fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 72, transform: `rotate(${deg}deg)` }}>{deg === 0 ? RARITY_NAME[r] : ""}</div>
          ))}
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "K", data: font }, { name: "L", data: latin }] },
  );
}
