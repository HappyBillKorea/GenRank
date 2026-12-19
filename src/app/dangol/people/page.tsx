import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bot, Gem, Heart, Trophy } from "lucide-react";
import { GEM_MIN_LOOKUPS, RANKING_MIN_SHOPS } from "@/config/dangol";
import { categoryDuels, hiddenGems, topDangol } from "@/lib/dangol";
import { feedItems } from "@/lib/dangol-feed";
import { DangolNav } from "@/components/dangol/DangolNav";
import { LiveFeed } from "@/components/dangol/LiveFeed";
import { ShopList } from "@/components/dangol/ShopList";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { SourceNote } from "@/components/SourceNote";
import { StickyCta } from "@/components/StickyCta";

// 저장된 단골집 자료만 읽는다(GenRank 호출 0건). 예시나 가짜 항목은 넣지 않는다. 비어 있으면 비어 있다고 보여 준다.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "다른 사람들 단골집 · 단골집 지도",
  description: "방금 찍힌 단골집, 가장 많이 찍힌 단골집, AI는 모르는 숨은 보석을 모아 보여 드려요.",
  robots: { index: false, follow: true }, // 방문자가 입력한 가게 이름이 보이는 화면
};

export default async function DangolPeople() {
  const [feed, top, gems, duels] = await Promise.all([feedItems(12), topDangol(10), hiddenGems(10), categoryDuels(6)]);
  const hasRanking = feed.shops >= RANKING_MIN_SHOPS;

  return (
    <>
      <SiteHeader />
      <DangolNav current="people" />
      <main className="mx-auto w-full max-w-xl px-5 pb-10 pt-5">
        <p className="eyebrow">단골집 지도</p>
        <h1 className="mt-0.5 text-[26px] font-extrabold leading-snug tracking-tight text-ink">다른 사람들 단골집은 어디일까요?</h1>
        <p className="mt-1.5 text-[15px] text-sub">누가 찍었는지는 저장하지 않아요. 가게 이름과 동네만 모여요.</p>

        <section className="mt-6" aria-labelledby="feed-title">
          <h2 id="feed-title" className="text-xl font-extrabold text-ink">
            방금 찍힌 단골집
          </h2>
          <div className="mt-3">
            <LiveFeed initial={feed} ctaHref="/dangol#find" />
          </div>
        </section>

        <section className="mt-9" aria-labelledby="rank-title" data-ranking={hasRanking ? "rank" : "list"}>
          <h2 id="rank-title" className="flex items-center gap-2 text-xl font-extrabold text-ink">
            <Trophy size={20} className="text-brand" aria-hidden />
            {hasRanking ? "단골 랭킹" : `지금까지 찍힌 단골집 ${feed.shops}곳`}
          </h2>
          <p className="mt-0.5 text-[15px] text-sub">
            {hasRanking
              ? "사람들이 가장 많이 찍은 단골집이에요. (AI 순위와는 다른, 찍힌 횟수 순서예요)"
              : feed.shops > 0
                ? `단골집이 ${RANKING_MIN_SHOPS}곳 모이면 랭킹이 시작돼요.`
                : `아직 1위 자리가 비어 있어요. 지금 찍으면 첫 번째 주인공이에요. ${RANKING_MIN_SHOPS}곳이 모이면 랭킹이 시작돼요.`}
          </p>
          {top.length > 0 && (
            <div className="mt-3">
              <ShopList shops={top} numbered={hasRanking} />
            </div>
          )}
        </section>

        <section className="mt-9" aria-labelledby="gem-title" data-gems={gems.length}>
          <h2 id="gem-title" className="flex items-center gap-2 text-xl font-extrabold text-ink">
            <Gem size={20} className="text-brand" aria-hidden />
            숨은 보석
          </h2>
          <p className="mt-0.5 text-[15px] text-sub">AI 순위권(전국 10위 안)에는 없는데, 단골들이 여러 번 찍은 집이에요.</p>
          {gems.length > 0 ? (
            <div className="mt-3">
              <ShopList shops={gems} />
            </div>
          ) : (
            <p className="mt-3 rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-4 text-center text-[15px] text-sub">
              아직 숨은 보석이 없어요. 같은 집을 {GEM_MIN_LOOKUPS}명 이상이 찍으면 여기에 올라와요.
            </p>
          )}
        </section>

        <section className="mt-9" aria-labelledby="duel-title">
          <h2 id="duel-title" className="text-xl font-extrabold text-ink">
            AI 1위 vs 단골 1위
          </h2>
          <p className="mt-0.5 text-[15px] text-sub">AI가 가장 먼저 추천하는 가게와, 사람들이 가장 많이 찍은 단골집을 업종별로 나란히 놓았어요.</p>
          {duels.length === 0 ? (
            <p className="mt-3 rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-4 text-center text-[15px] text-sub">순위 자료를 준비하고 있어요.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {duels.map((d) => (
                <li key={d.categoryKey} className="card !p-4" data-duel={d.categoryKey} data-duel-dangol={d.dangol ? "1" : "0"}>
                  <h3 className="text-[15px] font-extrabold text-brand">{d.categoryName}</h3>
                  <div className="mt-2 grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl bg-brand-soft p-3">
                      <p className="flex items-center gap-1.5 text-[13px] font-bold text-brand-dark">
                        <Bot size={15} aria-hidden />
                        AI 1위
                      </p>
                      <p className="mt-1 break-keep text-[17px] font-extrabold leading-snug text-ink">{d.ai.name}</p>
                      <p className="mt-0.5 text-[12px] text-sub">전국 1위</p>
                    </div>
                    {d.dangol ? (
                      <Link href={`/dangol/shop/${d.dangol.id}`} className="rounded-2xl bg-white p-3 ring-2 ring-brand/25">
                        <p className="flex items-center gap-1.5 text-[13px] font-bold text-brand-dark">
                          <Heart size={15} aria-hidden />
                          단골 1위
                        </p>
                        <p className="mt-1 break-keep text-[17px] font-extrabold leading-snug text-ink">{d.dangol.name}</p>
                        <p className="mt-0.5 text-[12px] text-sub">
                          {d.dangol.lookups}번 찍힘 · {d.dangol.regionName}
                        </p>
                      </Link>
                    ) : (
                      <div className="rounded-2xl border-2 border-dashed border-mute bg-white/60 p-3">
                        <p className="flex items-center gap-1.5 text-[13px] font-bold text-sub">
                          <Heart size={15} aria-hidden />
                          단골 1위
                        </p>
                        <p className="mt-1 text-[15px] font-bold leading-snug text-sub">사람들 단골 1위는 아직 정해지지 않았어요</p>
                      </div>
                    )}
                  </div>
                  {d.dangol && <p className="mt-2 text-[14px] font-bold text-ink">{d.same ? "AI도 단골도 같은 집을 골랐어요." : "AI와 단골의 선택이 달라요."}</p>}
                  <SourceNote weekStart={d.weekStart} national className="mt-2" />
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="mt-8 rounded-[20px] bg-brand-soft p-4 text-[16px] font-bold leading-snug">
          <Link href="/#check" className="link" data-owner-link>
            이 가게 사장님이신가요? AI가 모르는 단골집, 알리는 방법이 있어요
          </Link>
        </p>
      </main>
      <SiteFooter withCta />
      <StickyCta>
        <Link href="/dangol#find" className="btn btn-primary w-full">
          내 단골집 찍어보기
          <ArrowRight size={20} aria-hidden />
        </Link>
      </StickyCta>
    </>
  );
}
