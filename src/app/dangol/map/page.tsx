import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight, Users } from "lucide-react";
import { dangolStats, hiddenGems, sggShops } from "@/lib/dangol";
import { EMPTY_DONG, FIND_HREF } from "@/lib/dangol-core";
import { nationTiles, sidoTiles, sigunguDongTiles } from "@/lib/dangol-map";
import { DONG_TOTAL, findSido, findSigungu, MAP_ATTRIBUTION, regionChoices, sigunguLabel } from "@/lib/regions";
import { DangolNav } from "@/components/dangol/DangolNav";
import { GemBlock } from "@/components/dangol/PeopleBoard";
import { ShopList } from "@/components/dangol/ShopList";
import { DongTileMap, RegionTileMap } from "@/components/dangol/TileMap";
import { TownPicker } from "@/components/dangol/TownPicker";
import { ShareCard } from "@/components/ShareCard";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { SourceNote } from "@/components/SourceNote";
import { StickyCta } from "@/components/StickyCta";

// 행정구역 경계(정적 자료)와 저장된 단골집 수만 읽는다. GenRank 호출 0건, 지도 서비스 키도 쓰지 않는다.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "우리 동네에 찍힌 단골집",
  description: "동네마다 찍힌 단골집을 지도로 보여 드려요. 색이 진할수록 단골집이 많이 찍힌 동네예요.",
  robots: { index: false, follow: true }, // 방문자가 입력한 가게 이름이 보이는 화면
};

/** 동네 페이지에 보여 줄 단골 목록의 길이 */
const TOWN_LIST = 20;

/**
 * 단골집 지도. r 로 보는 범위를 정한다: 없음 = 전국(시도 타일), 2자리 = 시도(시군구 타일), 5자리 = 시군구(동 타일).
 * 시군구까지 들어오면 "동네 페이지"다: 동네 지도 + 단골 목록 + 숨은 보석 + 동네 지도 공유 카드.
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
  // 동네 페이지에서만 읽는다: 그 동네의 단골 목록과 숨은 보석
  const [townShops, townGems] = sgg && dong ? await Promise.all([sggShops(sgg.code, TOWN_LIST), hiddenGems(10, sgg.code)]) : [[], []];
  const stamped = dong ? dong.tiles.filter((t) => t.count > 0).length : 0;

  return (
    <>
      <SiteHeader />
      <DangolNav current="map" />
      <main className="mx-auto w-full max-w-xl px-5 pb-10 pt-5">
        <p className="eyebrow">단골집 지도</p>
        <h1 className="mt-0.5 text-[26px] font-extrabold leading-snug tracking-tight text-ink">{here} 단골집 지도</h1>
        {dong ? (
          <p className="mt-1.5 text-[15px] text-sub" data-town-stats={dong.shops}>
            {dong.shops > 0
              ? `단골집 ${dong.shops.toLocaleString("ko-KR")}곳이 찍혔어요. ${dong.tiles.length}개 동 가운데 ${stamped}곳에 찍혔고, 나머지는 ‘${EMPTY_DONG}’예요.`
              : `${dong.tiles.length}개 동이 모두 ‘${EMPTY_DONG}’예요. 이 동네 첫 단골집을 찍어 보세요.`}
          </p>
        ) : (
          <p className="mt-1.5 text-[15px] text-sub" data-map-stats>
            {stats.shops > 0
              ? `전국 ${DONG_TOTAL.toLocaleString("ko-KR")}개 동 가운데 ${stats.dongs.toLocaleString("ko-KR")}곳에 단골집이 찍혔어요. 나머지 ${empty.toLocaleString("ko-KR")}개 동은 ‘${EMPTY_DONG}’예요.`
              : `전국 ${DONG_TOTAL.toLocaleString("ko-KR")}개 동이 모두 ‘${EMPTY_DONG}’예요. 우리 동네 첫 단골집을 찍어 보세요.`}
          </p>
        )}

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

        <div className="mt-3">
          <TownPicker regions={regionChoices()} current={sgg && dong ? sgg.code : null} sido={sido?.code ?? null} href="/dangol/map?r={code}" />
        </div>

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

        {dong && sgg && (
          <>
            {/* 동네 단골 목록 */}
            <section className="mt-9" aria-labelledby="town-list-title" data-town-list={townShops.length}>
              <h2 id="town-list-title" className="flex items-center gap-2 text-[22px] font-extrabold leading-snug tracking-tight text-ink">
                <Users size={21} className="shrink-0 text-brand" aria-hidden />
                {here} 단골 목록
              </h2>
              {townShops.length > 0 ? (
                <>
                  <p className="mt-0.5 text-[15px] text-sub">
                    이 동네에서 많이 찍힌 순서예요.{dong.shops > townShops.length ? ` ${dong.shops}곳 가운데 ${townShops.length}곳을 보여 드려요.` : ""}
                  </p>
                  <div className="mt-3">
                    <ShopList shops={townShops} />
                  </div>
                </>
              ) : (
                <p className="mt-3 rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-4 text-center text-[15px] text-sub" data-town-list-empty>
                  이 동네는 아직 단골 목록이 비어 있어요. 지금 찍으면 이 동네 첫 단골집이에요.
                </p>
              )}
            </section>

            {/* 동네 숨은 보석 */}
            <div className="mt-9">
              <GemBlock gems={townGems} level={2} where={here} />
            </div>

            {/* 동네 지도 공유 카드 */}
            <section id="share" className="mt-9 scroll-mt-4" aria-labelledby="town-share-title" data-town-share>
              <h2 id="town-share-title" className="text-[22px] font-extrabold leading-snug tracking-tight text-ink">
                우리 동네 지도 자랑하기
              </h2>
              <p className="mb-3 mt-0.5 text-[15px] text-sub">{here} 단골집 지도를 카드 한 장으로 보내 보세요.</p>
              <ShareCard
                sharePath={`/dangol/map?r=${sgg.code}`}
                imagePath={`/dangol/map/card?r=${sgg.code}`}
                title={`${here} 단골집 지도`}
                text="우리 동네 단골집 지도예요. AI는 내 단골집을 알까?"
                fileName="dangol-town-card.png"
              />
            </section>
          </>
        )}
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
