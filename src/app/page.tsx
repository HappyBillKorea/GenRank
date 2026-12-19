import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDown, ArrowRight, Users } from "lucide-react";
import { MAIN_NAME } from "@/config/site";
import { searchCategoryOptions } from "@/lib/categories";
import { hiddenGems, topDangol, topSigungus } from "@/lib/dangol";
import { EMPTY_DONG } from "@/lib/dangol-core";
import { feedItems } from "@/lib/dangol-feed";
import { nationTiles, sigunguDongTiles } from "@/lib/dangol-map";
import { DONG_TOTAL, findSigungu, MAP_ATTRIBUTION, regionChoices, sigunguLabel } from "@/lib/regions";
import { dongChoices, findDong } from "@/lib/regions-dong";
import { issueFormToken } from "@/lib/ratelimit";
import { DangolForm } from "@/components/dangol/DangolForm";
import { OwnerEntryCard } from "@/components/dangol/OwnerEntryCard";
import { PeopleBoard } from "@/components/dangol/PeopleBoard";
import { DongTileMap, RegionTileMap } from "@/components/dangol/TileMap";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { SourceNote } from "@/components/SourceNote";

// 메인 화면 = 단골집 지도. 일반 방문자가 단골집을 조회하고, 다른 사람들 단골집을 구경하고, 지도에서 동네를 본다.
// 사장님용 가게 확인(/owner)은 이 화면 맨 아래의 카드와 단골집 결과 화면의 링크로 들어간다.
// 화면은 항상 DB에 저장된 자료와 행정구역 경계(정적 자료)로 그린다. 방문만으로는 GenRank 를 부르지 않는다.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: `${MAIN_NAME} — AI는 내 단골집을 알까?` },
  description: "내 단골집 이름을 넣으면 AI가 아는 집인지 바로 알려 드려요. 다른 사람들 단골집과, 단골집이 모여 있는 동네도 지도로 구경해 보세요.",
};

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/**
 * dong: 지도에서 "이 동에 단골집 찍기"로 들어온 동 코드(입력칸의 지역을 미리 고르고, 지도도 그 동네를 보여 준다)
 * g: 지도에 보여 줄 시군구 코드. 없으면 단골집이 가장 많이 찍힌 시군구, 아무도 안 찍었으면 전국.
 */
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  // 예전 주소(/?name=…&cat=…#check): 사장님용 확인 화면은 /owner 로 옮겼다
  const oldName = one(sp.name);
  if (oldName) redirect(`/owner?name=${encodeURIComponent(oldName)}${one(sp.cat) ? `&cat=${encodeURIComponent(one(sp.cat)!)}` : ""}`);

  const [presets, feed, top, gems, dong, hot] = await Promise.all([searchCategoryOptions(""), feedItems(5), topDangol(5), hiddenGems(5), findDong(one(sp.dong)), topSigungus(7)]);
  const initial = dong ? { sido: dong.sido.code, sgg: dong.sigungu.code, dong: dong.code, dongs: await dongChoices(dong.sigungu.code) } : null;
  // 순위 자료가 있는 업종만 고르기 쉽게 앞에 보여 준다(없는 업종도 검색해서 고를 수 있다)
  const withData = presets.filter((p) => p.weekStart);

  // 지도에 보여 줄 동네
  const asked = dong?.sigungu ?? findSigungu(one(sp.g));
  const focus = asked ?? (hot[0] ? findSigungu(hot[0].code) : null);
  const dongMap = focus ? await sigunguDongTiles(focus) : null;
  const nation = dongMap ? null : await nationTiles();
  // 처음부터 골라 둘 동: 찍으러 온 동, 없으면 그 시군구에서 단골집이 가장 많이 찍힌 동
  const busiestDong = dongMap?.tiles.reduce<{ code: string; count: number } | null>((best, t) => (t.count > (best?.count ?? 0) ? t : best), null) ?? null;
  const preselect = dong && dongMap?.tiles.some((t) => t.code === dong.code) ? dong.code : (busiestDong?.code ?? null);
  const others = hot
    .filter((h) => h.code !== focus?.code)
    .map((h) => ({ ...h, sgg: findSigungu(h.code) }))
    .filter((h) => h.sgg);
  const total = DONG_TOTAL.toLocaleString("ko-KR");

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl px-5 pb-10 pt-1">
        {/* 1. AI는 내 단골집을 알까? 뭐라고 알까? */}
        <h1 className="text-[28px] font-extrabold leading-[1.25] tracking-tight text-ink">
          AI는 <span className="text-point">내 단골집</span>을 알까?
        </h1>
        <p className="mt-1 text-[15px] leading-snug text-sub" data-main-sub>
          {dong ? `지금 ${dong.label}에 찍으려는 중이에요.` : "안다면 뭐라고 알까? 이름만 넣어 보세요."}
        </p>

        <section id="find" className="mt-3 scroll-mt-4" aria-label="내 단골집 조회">
          <DangolForm presets={withData.length > 0 ? withData : presets} regions={regionChoices()} token={issueFormToken()} initial={initial} />
        </section>

        {/* 첫 화면에서 세 질문이 모두 보이게: 1은 위의 제목, 2는 이 줄, 3은 바로 아래 지도의 제목 */}
        <nav aria-label="다른 사람들 단골집으로 가기" className="mt-3" data-questions>
          <a href="#people" className="flex min-h-12 items-center gap-2.5 rounded-2xl bg-white px-4 shadow-card">
            <Users size={19} className="shrink-0 text-brand" aria-hidden />
            <span className="min-w-0 flex-1 text-[16px] font-extrabold text-ink">다른 사람들 단골집은 어디일까?</span>
            <ArrowDown size={18} className="shrink-0 text-brand" aria-hidden />
          </a>
        </nav>

        {/* 2. 단골집 지도 (동 단위 타일. 가게 위치에 점을 찍지 않는다) */}
        <section id="map" className="mt-5 scroll-mt-4" aria-labelledby="map-title" data-main-map={dongMap && focus ? focus.code : "nation"}>
          <h2 id="map-title" className="text-[22px] font-extrabold leading-snug tracking-tight text-ink">
            단골집은 어디에 모여 있을까?
          </h2>
          {dongMap && focus ? (
            <>
              <p className="text-[15px] text-sub" data-main-map-note>
                {asked ? `${sigunguLabel(focus)} · 동을 눌러 보세요` : `지금 가장 많이 찍힌 동네 · ${sigunguLabel(focus)}`}
              </p>
              <div className="mt-2.5" data-map-level="dong">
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
            </>
          ) : (
            nation && (
              <>
                <p className="text-[15px] text-sub" data-main-map-note>
                  {feed.shops > 0 ? "시·도를 누르면 동네 지도로 들어가요" : `전국 ${total}개 동 · ${EMPTY_DONG}`}
                </p>
                <div className="mt-2.5" data-map-level="sido">
                  <RegionTileMap box={nation.box} tiles={nation.tiles} label="전국 단골집 지도" listTitle="시·도를 골라 우리 동네를 찾아보세요" headingLevel={3} />
                </div>
                {feed.shops === 0 && (
                  <p className="mt-4 rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-4 text-center text-[15px] text-sub" data-main-map-empty>
                    우리 동네 첫 단골집을 찍으면 ‘○○동 첫 단골 등록’ 배지를 받아요.
                  </p>
                )}
              </>
            )
          )}
          <Link href={focus && dongMap ? `/dangol/map?r=${focus.code}` : "/dangol/map"} className="link mt-3 inline-flex min-h-11 items-center gap-1 text-[15px]" data-main-map-more>
            큰 지도에서 다른 동네 보기
            <ArrowRight size={16} aria-hidden />
          </Link>
          <p className="mt-1 text-xs leading-relaxed text-sub">{MAP_ATTRIBUTION}</p>
        </section>

        {/* 3. 다른 사람들 단골집 */}
        <section id="people" className="mt-10 scroll-mt-4" aria-labelledby="people-title">
          <h2 id="people-title" className="text-[22px] font-extrabold leading-snug tracking-tight text-ink">
            다른 사람들 단골집은 어디일까?
          </h2>
          <p className="mt-0.5 text-[15px] font-bold text-brand-dark" data-dangol-stats>
            {feed.shops > 0 ? `지금까지 ${feed.shops.toLocaleString("ko-KR")}곳 · ${feed.dongs.toLocaleString("ko-KR")}개 동에 찍혔어요` : `전국 ${total}개 동이 아직 비어 있어요`}
          </p>
          <PeopleBoard feed={feed} top={top} gems={gems} feedTake={5} level={3} ctaHref="#find" />
          <Link href="/dangol/people" className="link mt-5 inline-flex min-h-11 items-center gap-1 text-[15px]" data-people-more>
            다른 사람들 단골집 더 보기 · AI 1위와 단골 1위
            <ArrowRight size={16} aria-hidden />
          </Link>
        </section>

        {/* 4. 사장님 진입 카드 */}
        <OwnerEntryCard />
      </main>
      <SiteFooter withCta />
    </>
  );
}
