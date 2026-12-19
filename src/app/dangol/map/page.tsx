import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { dangolStats } from "@/lib/dangol";
import { EMPTY_DONG, FIND_HREF } from "@/lib/dangol-core";
import { nationTiles, sidoTiles, sigunguDongTiles } from "@/lib/dangol-map";
import { DONG_TOTAL, findSido, findSigungu, MAP_ATTRIBUTION, sigunguLabel } from "@/lib/regions";
import { DangolNav } from "@/components/dangol/DangolNav";
import { DongTileMap, RegionTileMap } from "@/components/dangol/TileMap";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { SourceNote } from "@/components/SourceNote";
import { StickyCta } from "@/components/StickyCta";

// 행정구역 경계(정적 자료)와 저장된 단골집 수만 읽는다. GenRank 호출 0건, 지도 서비스 키도 쓰지 않는다.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "단골집 지도 · 우리 동네에 찍힌 단골집",
  description: "동네마다 찍힌 단골집을 지도로 보여 드려요. 색이 진할수록 단골집이 많이 찍힌 동네예요.",
  robots: { index: false, follow: true }, // 방문자가 입력한 가게 이름이 보이는 화면
};

/**
 * 단골집 지도. r 로 보는 범위를 정한다: 없음 = 전국(시도 타일), 2자리 = 시도(시군구 타일), 5자리 = 시군구(동 타일).
 * d = 처음부터 골라 둘 동 코드.
 */
export default async function DangolMap({ searchParams }: { searchParams: Promise<{ r?: string; d?: string }> }) {
  const sp = await searchParams;
  const sgg = findSigungu(sp.r);
  const sido = findSido(sgg ? sgg.sido : sp.r);
  const stats = await dangolStats();

  const crumbs: { href: string; label: string }[] = [{ href: "/dangol/map", label: "전국" }];
  if (sido) crumbs.push({ href: `/dangol/map?r=${sido.code}`, label: sido.short });
  if (sgg && sido && sigunguLabel(sgg) !== sido.short) crumbs.push({ href: `/dangol/map?r=${sgg.code}`, label: sgg.name });

  const dong = sgg ? await sigunguDongTiles(sgg) : null;
  const region = !dong ? (sido ? await sidoTiles(sido) : await nationTiles()) : null;
  const here = sgg && dong ? sigunguLabel(sgg) : sido ? sido.name : "전국";
  const empty = DONG_TOTAL - stats.dongs;

  return (
    <>
      <SiteHeader />
      <DangolNav current="map" />
      <main className="mx-auto w-full max-w-xl px-5 pb-10 pt-5">
        <p className="eyebrow">단골집 지도</p>
        <h1 className="mt-0.5 text-[26px] font-extrabold leading-snug tracking-tight text-ink">{here} 단골집 지도</h1>
        <p className="mt-1.5 text-[15px] text-sub" data-map-stats>
          {stats.shops > 0
            ? `전국 ${DONG_TOTAL.toLocaleString("ko-KR")}개 동 가운데 ${stats.dongs.toLocaleString("ko-KR")}곳에 단골집이 찍혔어요. 나머지 ${empty.toLocaleString("ko-KR")}개 동은 ‘${EMPTY_DONG}’예요.`
            : `전국 ${DONG_TOTAL.toLocaleString("ko-KR")}개 동이 모두 ‘${EMPTY_DONG}’예요. 우리 동네 첫 단골집을 찍어 보세요.`}
        </p>

        <nav aria-label="보고 있는 지역" className="mt-3 flex flex-wrap items-center gap-1 text-[15px] font-bold" data-map-crumbs>
          {crumbs.map((c, i) => (
            <span key={c.href} className="flex items-center gap-1">
              {i > 0 && <ChevronRight size={15} className="text-mute" aria-hidden />}
              {i === crumbs.length - 1 ? (
                <span className="rounded-full bg-ink px-3 py-1.5 text-white" aria-current="page">
                  {c.label}
                </span>
              ) : (
                <Link href={c.href} className="rounded-full bg-white px-3 py-1.5 text-brand shadow-card">
                  {c.label}
                </Link>
              )}
            </span>
          ))}
        </nav>

        <div className="mt-3" data-map-level={dong ? "dong" : sido ? "sigungu" : "sido"}>
          {dong && sgg ? (
            <>
              <DongTileMap
                key={sgg.code}
                box={dong.box}
                tiles={dong.tiles}
                label={`${here} 동별 단골집 지도`}
                initial={dong.tiles.some((t) => t.code === sp.d) ? sp.d : null}
              />
              {dong.shops > 0 && <SourceNote weekStart={dong.weekStart} national className="mt-3" />}
            </>
          ) : (
            region && (
              <RegionTileMap
                key={sido?.code ?? "kr"}
                box={region.box}
                tiles={region.tiles}
                label={`${here} 단골집 지도`}
                listTitle={sido ? "시·군·구를 골라 동네 지도로 들어가요" : "시·도를 골라 들어가요"}
              />
            )
          )}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-sub">{MAP_ATTRIBUTION}</p>
      </main>
      <SiteFooter withCta />
      <StickyCta>
        <Link href={FIND_HREF} className="btn btn-primary w-full">
          내 단골집 찍어보기
          <ArrowRight size={20} aria-hidden />
        </Link>
      </StickyCta>
    </>
  );
}
