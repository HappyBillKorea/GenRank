import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE, SOURCE_LABEL } from "@/config/site";
import { getShareCard } from "@/lib/share";

export const dynamic = "force-dynamic";

// 글꼴은 한 번만 읽어 둔다. (화면과 같은 Pretendard. ImageResponse 는 otf/ttf/woff 만 읽는다)
const font = (file: string) => readFile(join(process.cwd(), "node_modules/pretendard/dist/public/static", file));
let fonts: Promise<[Buffer, Buffer]> | null = null;
const loadFonts = () => (fonts ??= Promise.all([font("Pretendard-SemiBold.otf"), font("Pretendard-ExtraBold.otf")]).catch((e) => { fonts = null; throw e; }));

const C = { canvas: "#faf8f5", brand: "#17503c", brandDark: "#0f3b2c", brandSoft: "#e6f0ea", point: "#ee6c2f", pointSoft: "#fdebdd", pointDark: "#a8430f", ink: "#1e2521", sub: "#5e6661", mute: "#c9c4bb" };
const clip = (s: string, n: number) => (Array.from(s).length > n ? Array.from(s).slice(0, n - 1).join("") + "…" : s);

/**
 * 공유용 이미지 카드. 저장된 확인 결과로만 그린다.
 * 기본은 정사각형(1080×1080, 사진으로 올리기 좋게), ?wide=1 이면 링크 미리보기용(1200×630).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await getShareCard(id);
  if (!card) return new Response("Not found", { status: 404 });
  const wide = new URL(req.url).searchParams.get("wide") === "1";
  const [semi, extra] = await loadFonts();

  const strong = card.tier === "regular";
  const box = strong
    ? { background: C.brand, color: "#ffffff" }
    : card.tier === "known"
      ? { background: C.brandSoft, color: C.brandDark }
      : { background: "#ffffff", color: C.ink, border: `6px dashed ${C.mute}` };
  const soft = strong ? "rgba(255,255,255,0.85)" : C.sub;
  const k = wide ? 0.62 : 1; // 가로형은 같은 구성을 줄여서 쓴다
  const px = (n: number) => Math.round(n * k);
  const week = card.weekStart ? `기준 주차 ${card.weekStart} 주` : "기준 주차 최신 집계";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.canvas, padding: px(64), fontFamily: "Pretendard", fontWeight: 600 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: px(34), fontWeight: 800, color: C.brand }}>{SITE.name}</div>
          <div style={{ display: "flex", fontSize: px(28), color: C.sub }}>AI 추천 확인 결과</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", marginTop: px(40), marginBottom: px(40), padding: px(64), borderRadius: px(56), ...box }}>
          <div style={{ display: "flex", fontSize: px(44), color: soft }}>{clip(card.shopName, 18)}</div>
          <div style={{ display: "flex", marginTop: px(12), fontSize: px(card.title.length > 9 ? 84 : 104), fontWeight: 800, lineHeight: 1.15, letterSpacing: "-0.02em" }}>{card.title}</div>
          <div style={{ display: "flex", marginTop: px(36) }}>
            <div style={{ display: "flex", padding: `${px(14)}px ${px(30)}px`, borderRadius: 999, fontSize: px(36), fontWeight: 800, background: card.standing.rank != null ? C.point : strong ? "rgba(255,255,255,0.15)" : C.brandSoft, color: card.standing.rank != null ? "#ffffff" : strong ? "#ffffff" : C.brandDark }}>
              {card.standing.rank != null ? `${clip(card.categoryName, 12)} · 전국 ${card.standing.rank}위` : `${clip(card.categoryName, 12)} · 전국 기준`}
            </div>
          </div>
          <div style={{ display: "flex", marginTop: px(36), fontSize: px(34), lineHeight: 1.45, color: soft, wordBreak: "keep-all" }}>{card.message}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: px(36), fontWeight: 800, color: C.brand }}>AI에게 추천을 물으면, 우리 가게 이름이 나올까요?</div>
          <div style={{ display: "flex", marginTop: px(10), fontSize: px(24), color: C.sub }}>
            출처: {SOURCE_LABEL} · {week} · 전국 기준 순위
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
      headers: { "Cache-Control": "public, max-age=300", "X-Robots-Tag": "noindex" },
    },
  );
}
