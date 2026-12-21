import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { foodCategory } from "@/config/food";
import { MAIN_NAME } from "@/config/site";
import { EMPTY_DONG, mapTitle, shopWord, tileLevel } from "@/lib/dangol-core";
import { sigunguDongTiles } from "@/lib/dangol-map";
import { findSigungu, sigunguLabel } from "@/lib/regions";

export const dynamic = "force-dynamic";

// 글꼴은 한 번만 읽어 둔다. (화면과 같은 Pretendard. ImageResponse 는 otf/ttf/woff 만 읽는다)
const font = (file: string) => readFile(join(process.cwd(), "node_modules/pretendard/dist/public/static", file));
let fonts: Promise<[Buffer, Buffer]> | null = null;
const loadFonts = () => (fonts ??= Promise.all([font("Pretendard-SemiBold.otf"), font("Pretendard-ExtraBold.otf")]).catch((e) => { fonts = null; throw e; }));

const C = { canvas: "#faf8f5", brand: "#17503c", brandSoft: "#e6f0ea", ink: "#1e2521", sub: "#5e6661", mute: "#c9c4bb" };
const FILL = ["#f3f0ea", "#c5dfd0", "#8fc0a6", "#3f8a6b", "#17503c"];
const clip = (s: string, n: number) => (Array.from(s).length > n ? Array.from(s).slice(0, n - 1).join("") + "…" : s);

/**
 * 동네 지도 공유 카드("우리 동네 단골집 지도"). r = 시·군·구 코드. c = 음식 종류(그 종류의 단골집만 센다: "우리 동네 치킨 단골 지도").
 * 저장된 단골집 수와 행정구역 경계(정적 자료)로만 그린다. GenRank 호출 0건, GenRank 수치도 싣지 않는다.
 * 동마다 찍힌 단골집 수를 색으로 보여 주고, 많이 찍힌 동 세 곳에만 이름표를 붙인다. 가게 위치는 표시하지 않는다(동 단위).
 * 아무도 안 찍은 동네는 빈 지도 그대로 보여 준다(가짜 숫자를 넣지 않는다).
 * 기본은 정사각형(1080×1080), ?wide=1 이면 링크 미리보기용(1200×630).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const sgg = findSigungu(url.searchParams.get("r"));
  if (!sgg) return new Response("Not found", { status: 404 });
  const wide = url.searchParams.get("wide") === "1";
  const food = foodCategory(url.searchParams.get("c"));
  const word = shopWord(food?.key); // "치킨 단골집" / "단골집"
  const [[semi, extra], map] = await Promise.all([loadFonts(), sigunguDongTiles(sgg, food?.key)]);
  if (!map) return new Response("Not found", { status: 404 });

  const here = sigunguLabel(sgg);
  const stamped = map.tiles.filter((t) => t.count > 0);
  const busiest = [...stamped].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko"));
  const k = wide ? 0.6 : 1;
  const px = (n: number) => Math.round(n * k);

  // 지도: 상자 안에 비율을 지켜 넣는다. 이름표를 얹을 수 있게 화면 좌표도 같이 계산한다.
  const mapW = wide ? 520 : 912;
  const mapH = wide ? 400 : 420;
  const [x0, y0, x1, y1] = map.box;
  const pad = Math.max(x1 - x0, y1 - y0) * 0.04;
  const vw = x1 - x0 + pad * 2, vh = y1 - y0 + pad * 2;
  const scale = Math.min(mapW / vw, mapH / vh);
  const offX = (mapW - vw * scale) / 2, offY = (mapH - vh * scale) / 2;
  const unit = 1 / scale;
  const at = (c: [number, number]) => ({ x: (c[0] - (x0 - pad)) * scale + offX, y: (c[1] - (y0 - pad)) * scale + offY });
  // 빈 동(점선)을 먼저, 찍힌 동(흰 테두리)을 나중에 그린다
  const order = [...map.tiles].sort((a, b) => Number(a.count > 0) - Number(b.count > 0));
  // 이름표: 많이 찍힌 동부터 세 곳까지. 서로 겹치는 이름표는 건너뛴다.
  const tagFont = wide ? 20 : 30;
  const tagH = tagFont * 1.9;
  const tags: { code: string; text: string; left: number; top: number; width: number }[] = [];
  for (const t of busiest.slice(0, 8)) {
    if (tags.length >= 3) break;
    const text = `${t.name} ${t.count}곳`;
    const width = (Array.from(text).length - 1) * tagFont * 0.92 + tagFont * 1.6;
    const p = at(t.c);
    const left = Math.max(0, Math.min(mapW - width, p.x - width / 2));
    const top = Math.max(0, Math.min(mapH - tagH, p.y - tagH / 2));
    if (tags.some((q) => left < q.left + q.width + 8 && left + width + 8 > q.left && top < q.top + tagH + 6 && top + tagH + 6 > q.top)) continue;
    tags.push({ code: t.code, text, left, top, width });
  }

  const mapBox = (
    <div style={{ display: "flex", position: "relative", width: mapW, height: mapH }}>
      <svg width={mapW} height={mapH} viewBox={`${x0 - pad} ${y0 - pad} ${vw} ${vh}`}>
        {order.map((t) => (
          <path
            key={t.code}
            d={t.d}
            fill={FILL[tileLevel(t.count)]}
            stroke={t.count > 0 ? "#ffffff" : C.mute}
            strokeWidth={unit * (t.count > 0 ? 2.5 : 1.5)}
            strokeDasharray={t.count > 0 ? undefined : `${unit * 6} ${unit * 5}`}
            strokeLinejoin="round"
          />
        ))}
      </svg>
      {tags.map((t) => (
        <div
          key={t.code}
          style={{
            display: "flex", position: "absolute", alignItems: "center", justifyContent: "center",
            left: t.left, top: t.top, width: t.width, height: tagH, borderRadius: 999,
            background: C.ink, color: "#ffffff", fontSize: tagFont, fontWeight: 800,
          }}
        >
          {t.text}
        </div>
      ))}
    </div>
  );

  const headline = map.shops > 0 ? `${word} ${map.shops.toLocaleString("ko-KR")}곳이 찍혔어요` : food ? `아직 ${word}이 없어요` : EMPTY_DONG;
  const detail = map.shops > 0
    ? `${map.tiles.length}개 동 가운데 ${stamped.length}곳 · 색이 진할수록 많이 찍힌 동`
    : food
      ? "아는 집이 있다면 첫 번째로 찍어 보세요"
      : `${map.tiles.length}개 동이 모두 비어 있어요 · 첫 단골집의 주인공이 되어 보세요`;

  const legend = (
    <div style={{ display: "flex", alignItems: "center", marginTop: px(18) }}>
      <div style={{ display: "flex", fontSize: px(24), color: C.sub, marginRight: px(12) }}>적음</div>
      {FILL.slice(1).map((f) => (
        <div key={f} style={{ display: "flex", width: px(44), height: px(26), marginRight: px(6), borderRadius: px(8), background: f }} />
      ))}
      <div style={{ display: "flex", fontSize: px(24), color: C.sub, marginLeft: px(6) }}>많음</div>
      <div style={{ display: "flex", width: px(44), height: px(26), marginLeft: px(28), marginRight: px(10), borderRadius: px(8), background: FILL[0], border: `${px(3)}px dashed ${C.mute}` }} />
      <div style={{ display: "flex", fontSize: px(24), color: C.sub }}>아직 없음</div>
    </div>
  );

  const words = (
    <div style={{ display: "flex", flexDirection: "column", flexShrink: 1 }}>
      <div style={{ display: "flex", fontSize: px(30), color: C.sub }}>{mapTitle("우리 동네", food?.key)}</div>
      <div style={{ display: "flex", marginTop: px(4), fontSize: px(Array.from(here).length > 9 ? 58 : 72), fontWeight: 800, lineHeight: 1.15, letterSpacing: "-0.02em", color: C.ink, wordBreak: "keep-all" }}>{clip(here, 16)}</div>
      <div style={{ display: "flex", marginTop: px(14), fontSize: px(42), fontWeight: 800, color: C.brand, wordBreak: "keep-all" }}>{headline}</div>
      <div style={{ display: "flex", marginTop: px(6), fontSize: px(27), color: C.sub, wordBreak: "keep-all" }}>{detail}</div>
      {legend}
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.canvas, padding: px(60), fontFamily: "Pretendard", fontWeight: 600 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: px(36), fontWeight: 800, color: C.brand }}>{MAIN_NAME}</div>
          <div style={{ display: "flex", fontSize: px(28), color: C.sub }}>{food ? `${food.name} · 동네 지도` : "동네 지도"}</div>
        </div>

        {wide ? (
          <div style={{ display: "flex", flexGrow: 1, alignItems: "center", marginTop: px(24), marginBottom: px(20) }}>
            <div style={{ display: "flex", padding: 16, borderRadius: 28, background: "#ffffff" }}>{mapBox}</div>
            <div style={{ display: "flex", flexGrow: 1, flexBasis: 0, marginLeft: 36 }}>{words}</div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, marginTop: 28, marginBottom: 24 }}>
            <div style={{ display: "flex", justifyContent: "center", padding: 24, borderRadius: 48, background: "#ffffff" }}>{mapBox}</div>
            <div style={{ display: "flex", marginTop: 30 }}>{words}</div>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: px(34), fontWeight: 800, color: C.brand }}>AI는 내 단골집을 알까?</div>
          <div style={{ display: "flex", marginTop: px(8), fontSize: px(22), color: C.sub }}>지도는 동 단위 표시예요. 가게의 정확한 위치는 아니에요. (경계: 통계청 SGIS·admdongkor)</div>
        </div>
      </div>
    ),
    {
      width: wide ? 1200 : 1080,
      height: wide ? 630 : 1080,
      fonts: [
        { name: "Pretendard", data: semi, weight: 600, style: "normal" },
        { name: "Pretendard", data: extra, weight: 800, style: "normal" },
      ],
      headers: { "Cache-Control": "public, max-age=120", "X-Robots-Tag": "noindex" },
    },
  );
}
