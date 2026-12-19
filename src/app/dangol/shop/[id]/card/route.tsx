import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { MAIN_NAME, SOURCE_LABEL } from "@/config/site";
import { getDangol } from "@/lib/dangol";
import { dangolStory, dangolSummary, dangolTitle, firstBadge, tileLevel } from "@/lib/dangol-core";
import { sigunguDongTiles } from "@/lib/dangol-map";
import { findSigungu } from "@/lib/regions";

export const dynamic = "force-dynamic";

// 글꼴은 한 번만 읽어 둔다. (화면과 같은 Pretendard. ImageResponse 는 otf/ttf/woff 만 읽는다)
const font = (file: string) => readFile(join(process.cwd(), "node_modules/pretendard/dist/public/static", file));
let fonts: Promise<[Buffer, Buffer]> | null = null;
const loadFonts = () => (fonts ??= Promise.all([font("Pretendard-SemiBold.otf"), font("Pretendard-ExtraBold.otf")]).catch((e) => { fonts = null; throw e; }));

const C = { canvas: "#faf8f5", brand: "#17503c", brandDark: "#0f3b2c", brandSoft: "#e6f0ea", point: "#ee6c2f", ink: "#1e2521", sub: "#5e6661", mute: "#c9c4bb" };
const FILL = ["#f3f0ea", "#c5dfd0", "#8fc0a6", "#3f8a6b", "#17503c"];
const clip = (s: string, n: number) => (Array.from(s).length > n ? Array.from(s).slice(0, n - 1).join("") + "…" : s);

/**
 * 단골집 공유 카드("내 단골집이 지도에 떴어요"). 저장된 자료로만 그린다(GenRank 호출 0건).
 * 지도는 그 시군구의 동 타일이고, 내 단골집이 찍힌 동만 굵은 테두리로 표시한다(가게 위치에 점을 찍지 않는다).
 * 기본은 정사각형(1080×1080), ?wide=1 이면 링크 미리보기용(1200×630).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await getDangol(id);
  if (!v) return new Response("Not found", { status: 404 });
  const wide = new URL(req.url).searchParams.get("wide") === "1";
  const sgg = findSigungu(v.sggCode);
  const [[semi, extra], map] = await Promise.all([loadFonts(), sgg ? sigunguDongTiles(sgg) : null]);

  const story = dangolStory(v);
  const title = dangolTitle(v);
  const badge = firstBadge(v);
  const strong = v.status === "known" && v.rank != null && v.rank <= 3;
  const box = strong
    ? { background: C.brand, color: "#ffffff" }
    : v.status === "known"
      ? { background: C.brandSoft, color: C.brandDark }
      : v.status === "unknown"
        ? { background: "#ffffff", color: C.ink, border: `6px solid ${C.brand}` }
        : { background: "#ffffff", color: C.ink, border: `6px dashed ${C.mute}` };
  const soft = strong ? "rgba(255,255,255,0.85)" : C.sub;
  const k = wide ? 0.6 : 1; // 가로형은 같은 구성을 줄여서 쓴다
  const px = (n: number) => Math.round(n * k);
  const week = v.weekStart ? `기준 주차 ${v.weekStart} 주` : "기준 주차 최신 집계";

  // 작은 지도
  const mapW = wide ? 330 : 400;
  const mapH = wide ? 300 : 320;
  let mini: React.ReactNode = null;
  if (map) {
    const [x0, y0, x1, y1] = map.box;
    const pad = Math.max(x1 - x0, y1 - y0) * 0.04;
    const vw = x1 - x0 + pad * 2, vh = y1 - y0 + pad * 2;
    const unit = Math.max(vw / mapW, vh / mapH);
    const others = map.tiles.filter((t) => t.code !== v.regionCode);
    const mine = map.tiles.find((t) => t.code === v.regionCode);
    mini = (
      <svg width={mapW} height={mapH} viewBox={`${x0 - pad} ${y0 - pad} ${vw} ${vh}`}>
        {others.map((t) => (
          <path key={t.code} d={t.d} fill={FILL[tileLevel(t.count)]} stroke={t.count > 0 ? "#ffffff" : C.mute} strokeWidth={unit * 1.5} strokeLinejoin="round" />
        ))}
        {mine && <path d={mine.d} fill={FILL[Math.max(1, tileLevel(mine.count))]} stroke={C.ink} strokeWidth={unit * 6} strokeLinejoin="round" />}
      </svg>
    );
  }

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.canvas, padding: px(60), fontFamily: "Pretendard", fontWeight: 600 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: px(36), fontWeight: 800, color: C.brand }}>{MAIN_NAME}</div>
          <div style={{ display: "flex", fontSize: px(28), color: C.sub }}>{clip(v.categoryName, 14)}</div>
        </div>

        <div style={{ display: "flex", flexDirection: wide ? "row" : "column", flexGrow: 1, marginTop: px(32), marginBottom: px(28) }}>
          <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, flexBasis: 0, justifyContent: "center", padding: px(52), borderRadius: px(52), ...box }}>
            <div style={{ display: "flex", fontSize: px(40), color: soft }}>{clip(v.name, 18)}</div>
            <div style={{ display: "flex", marginTop: px(8), fontSize: px(title.length > 9 ? 76 : 96), fontWeight: 800, lineHeight: 1.15, letterSpacing: "-0.02em" }}>{title}</div>
            <div style={{ display: "flex", marginTop: px(18), fontSize: px(36), fontWeight: 800, lineHeight: 1.35, color: v.status === "unknown" ? C.brand : box.color, wordBreak: "keep-all" }}>
              {story.brag ?? story.headline}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", marginTop: px(22) }}>
              <div style={{ display: "flex", marginRight: px(14), marginTop: px(10), padding: `${px(12)}px ${px(26)}px`, borderRadius: 999, fontSize: px(30), fontWeight: 800, background: v.rank != null ? C.point : strong ? "rgba(255,255,255,0.15)" : C.brandSoft, color: v.rank != null ? "#ffffff" : strong ? "#ffffff" : C.brandDark }}>
                {clip(dangolSummary(v), 26)}
              </div>
              {badge && (
                <div data-first-badge style={{ display: "flex", marginTop: px(10), padding: `${px(12)}px ${px(26)}px`, borderRadius: 999, fontSize: px(30), fontWeight: 800, background: C.ink, color: "#ffffff" }}>
                  {clip(badge, 22)}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: wide ? "column" : "row", alignItems: "center", marginTop: wide ? 0 : px(24), marginLeft: wide ? px(28) : 0, padding: px(wide ? 28 : 24), borderRadius: px(44), background: "#ffffff" }}>
            <div style={{ display: "flex" }}>{mini}</div>
            <div style={{ display: "flex", flexDirection: "column", marginLeft: wide ? 0 : px(28), marginTop: wide ? px(16) : 0, flexShrink: 1 }}>
              <div style={{ display: "flex", fontSize: px(wide ? 40 : 42), fontWeight: 800, color: C.ink, lineHeight: 1.25, wordBreak: "keep-all" }}>내 단골집이 지도에 떴어요</div>
              <div style={{ display: "flex", marginTop: px(10), fontSize: px(32), color: C.brand, fontWeight: 800 }}>{clip(v.regionName, 20)}</div>
              <div style={{ display: "flex", marginTop: px(6), fontSize: px(26), color: C.sub }}>
                {clip(v.categoryName, 12)} · {v.lookups}번 찍힘
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: px(34), fontWeight: 800, color: C.brand }}>AI는 내 단골집을 알까?</div>
          <div style={{ display: "flex", marginTop: px(8), fontSize: px(22), color: C.sub }}>
            출처: {SOURCE_LABEL} · {week}
            {v.rank != null ? " · 전국 기준 순위" : ""} · 지도는 동 단위(경계: 통계청 SGIS·admdongkor)
          </div>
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
