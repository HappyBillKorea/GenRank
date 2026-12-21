import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MapPinned } from "lucide-react";
import { MAIN_NAME, SOURCE_LABEL } from "@/config/site";
import { searchCategoryOptions } from "@/lib/categories";
import { categoryDuels, hiddenGems, topDangol, topSigungus } from "@/lib/dangol";
import { EMPTY_DONG, heroCaption, townHref } from "@/lib/dangol-core";
import { feedItems } from "@/lib/dangol-feed";
import { nationTiles, sigunguDongTiles } from "@/lib/dangol-map";
import { DONG_TOTAL, findSigungu, MAP_ATTRIBUTION, regionChoices, sigunguLabel } from "@/lib/regions";
import { dongChoices, findDong } from "@/lib/regions-dong";
import { issueFormToken } from "@/lib/ratelimit";
import { DangolStage } from "@/components/dangol/DangolStage";
import { DuelCards, FeedBlock, GemBlock, RankingBlock } from "@/components/dangol/PeopleBoard";
import { DongTileMap } from "@/components/dangol/TileMap";
import { TownPicker } from "@/components/dangol/TownPicker";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { SourceNote } from "@/components/SourceNote";

// 메인 화면 = 단골집 지도. "AI는 내 단골집을 알까? 지도에 찍어보세요."
// 위에서 아래로: ① 지도 + 가게 이름 입력(첫 화면) → 뒤집히는 결과 카드 ② 실시간 단골 피드 ③ 동네별 지도 ④ 숨은 보석 ⑤ 단골 랭킹.
// 화면은 항상 DB에 저장된 자료와 행정구역 경계(정적 자료)로 그린다. 방문만으로는 GenRank 를 부르지 않는다.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: `${MAIN_NAME} — AI는 내 단골집을 알까?` },
  description: "AI는 내 단골집을 알까? 지도에 찍어보세요. 단골집 이름만 넣으면 AI가 아는 집인지 알려 드리고, 다른 사람들 단골집과 단골집이 모여 있는 동네도 지도로 보여 드려요.",
};

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/**
 * dong: 지도에서 "이 동에 단골집 찍기"로 들어온 동 코드(조회 카드의 동네를 미리 고르고, 동네 지도도 그 동네를 보여 준다)
 * g: 동네 지도에 보여 줄 시군구 코드. 없으면 단골집이 가장 많이 찍힌 시군구. 아무도 안 찍었으면 고르라고 안내한다.
 */
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [presets, feed, top, gems, duels, dong, hot, nation] = await Promise.all([
    searchCategoryOptions(""), feedItems(12), topDangol(5), hiddenGems(10), categoryDuels(2), findDong(one(sp.dong)), topSigungus(7), nationTiles(),
  ]);
  const initial = dong ? { sido: dong.sido.code, sgg: dong.sigungu.code, dong: dong.code, dongs: await dongChoices(dong.sigungu.code), label: dong.label } : null;
  // 순위 자료가 있는 업종만 고르기 쉽게 앞에 보여 준다(없는 업종도 검색해서 고를 수 있다)
  const withData = presets.filter((p) => p.weekStart);
  // 방금 단골집이 찍힌 시·도 (첫 화면 지도에 물결로 표시한다)
  const pulse = [...new Set(feed.items.slice(0, 3).map((it) => it.regionCode.slice(0, 2)))];

  // 동네 지도에 보여 줄 동네
  const asked = dong?.sigungu ?? findSigungu(one(sp.g));
  const focus = asked ?? (hot[0] ? findSigungu(hot[0].code) : null);
  const dongMap = focus ? await sigunguDongTiles(focus) : null;
  // 처음부터 골라 둘 동: 찍으러 온 동, 없으면 그 시군구에서 단골집이 가장 많이 찍힌 동
  const busiestDong = dongMap?.tiles.reduce<{ code: string; count: number } | null>((best, t) => (t.count > (best?.count ?? 0) ? t : best), null) ?? null;
  const preselect = dong && dongMap?.tiles.some((t) => t.code === dong.code) ? dong.code : (busiestDong?.code ?? null);
  const others = hot
    .filter((h) => h.code !== focus?.code)
    .map((h) => ({ ...h, sgg: findSigungu(h.code) }))
    .filter((h) => h.sgg);
  const total = DONG_TOTAL.toLocaleString("ko-KR");
  const regions = regionChoices();

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl px-5 pb-10 pt-1">
        {/* 1·2. 첫 화면: 지도가 화면을 채우고, 그 위에 헤드라인과 가게 이름 입력칸 하나. 조회하면 결과 카드가 뒤집혀 나온다. */}
        <section id="find" className="flex min-h-[calc(100svh-4.25rem)] scroll-mt-4 flex-col pb-[5.75rem] has-[[data-result-card]]:min-h-0 has-[[data-result-card]]:pb-10" aria-label="내 단골집 조회">
          <h1 className="text-[28px] font-extrabold leading-[1.25] tracking-tight text-ink">
            AI는 <span className="text-point">내 단골집</span>을 알까?
          </h1>
          <p className="mt-0.5 text-[15px] leading-snug text-sub" data-main-sub>
            {dong ? `지금 ${dong.label}에 찍으려는 중이에요.` : "이름만 넣고, 지도에 찍어보세요."}
          </p>
          <div className="mt-2.5 flex min-h-0 flex-1 flex-col">
            <DangolStage
              presets={withData.length > 0 ? withData : presets}
              regions={regions}
              token={issueFormToken()}
              initial={initial}
              hero={{ box: nation.box, tiles: nation.tiles, pulse }}
              caption={heroCaption(feed.shops, feed.dongs, DONG_TOTAL)}
              sourceLabel={SOURCE_LABEL}
            />
          </div>
        </section>

        {/* 3. 실시간 단골 피드 */}
        <FeedBlock id="feed" feed={feed} take={12} level={2} ctaHref="#find" flow />

        {/* 4. 동네별 지도 (동 단위 타일. 가게 위치인 척하는 핀은 쓰지 않는다) */}
        <section id="map" className="mt-10 scroll-mt-4" aria-labelledby="map-title" data-main-map={dongMap && focus ? focus.code : "none"}>
          <h2 id="map-title" className="text-[22px] font-extrabold leading-snug tracking-tight text-ink">
            우리 동네 단골집은 어디에 모여 있을까?
          </h2>
          <p className="mt-0.5 text-[15px] text-sub" data-main-map-note>
            {dongMap && focus
              ? asked
                ? `${sigunguLabel(focus)} · 동을 눌러 보세요`
                : `지금 가장 많이 찍힌 동네 · ${sigunguLabel(focus)}`
              : "동네를 고르면 그 동네 단골집만 크게 보여 드려요."}
          </p>
          <div className="mt-2.5">
            <TownPicker regions={regions} current={focus?.code ?? null} href="/?g={code}#map" keepScroll />
          </div>
          {dongMap && focus ? (
            <>
              <div className="mt-3" data-map-level="dong">
                <DongTileMap key={focus.code} compact box={dongMap.box} tiles={dongMap.tiles} label={`${sigunguLabel(focus)} 동별 단골집 지도`} initial={preselect} />
              </div>
              {dongMap.shops > 0 && <SourceNote weekStart={dongMap.weekStart} national className="mt-3" />}
              {others.length > 0 && (
                <div className="mt-5" data-main-map-others>
                  <h3 className="text-[15px] font-extrabold text-ink">단골집이 찍힌 다른 동네</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {others.map((h) => (
                      <li key={h.code}>
                        <Link href={`/?g=${h.code}#map`} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-brand/30 bg-brand-soft px-3.5 text-sm font-bold text-brand-dark" data-main-map-other={h.code}>
                          {sigunguLabel(h.sgg!)}
                          <span className="tabular-nums">{h.count}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <Link href={townHref(focus.code)} className="link mt-3 inline-flex min-h-11 items-center gap-1 text-[15px]" data-main-map-more>
                {sigunguLabel(focus)} 동네 페이지 · 단골 목록과 숨은 보석
                <ArrowRight size={16} aria-hidden />
              </Link>
            </>
          ) : (
            <>
              <p className="mt-3 rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-5 text-center text-[15px] text-sub" data-main-map-empty>
                <MapPinned size={24} className="mx-auto mb-1.5 text-brand" aria-hidden />
                전국 {total}개 동이 모두 ‘{EMPTY_DONG}’예요.
                <br />
                우리 동네 첫 단골집을 찍으면 ‘○○동 첫 단골 등록’ 배지를 받아요.
              </p>
              <Link href="/dangol/map" className="link mt-3 inline-flex min-h-11 items-center gap-1 text-[15px]" data-main-map-more>
                전국 지도에서 동네 고르기
                <ArrowRight size={16} aria-hidden />
              </Link>
            </>
          )}
          <p className="mt-1 text-xs leading-relaxed text-sub">{MAP_ATTRIBUTION}</p>
        </section>

        {/* 5. 숨은 보석 */}
        <div className="mt-10">
          <GemBlock id="gems" gems={gems} level={2} />
        </div>

        {/* 6. 단골 랭킹 + AI 순위 비교 */}
        <div className="mt-10" data-dangol-stats={feed.shops}>
          <RankingBlock id="ranking" top={top} shops={feed.shops} level={2} />
          <div className="mt-6">
            <DuelCards duels={duels} level={3} />
          </div>
          <Link href="/dangol/people" className="link mt-4 inline-flex min-h-11 items-center gap-1 text-[15px]" data-people-more>
            단골 랭킹 · 비교 카드 더 보기
            <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
      </main>
      <SiteFooter withCta />
    </>
  );
}
