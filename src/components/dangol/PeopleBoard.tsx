import Link from "next/link";
import { Bot, Gem, Heart, Trophy } from "lucide-react";
import { GEM_MIN_LOOKUPS, RANKED_MAX, RANKING_MIN_SHOPS } from "@/config/dangol";
import type { CategoryDuel } from "@/lib/dangol";
import type { DangolView } from "@/lib/dangol-core";
import type { FeedData } from "@/lib/dangol-feed";
import { LiveFeed } from "@/components/dangol/LiveFeed";
import { ShopList } from "@/components/dangol/ShopList";
import { SourceNote } from "@/components/SourceNote";

// "다른 사람들 단골집"의 조각들: 실시간 피드 · 숨은 보석 · 단골 랭킹 · AI 1위와 단골 1위.
// 메인 화면, "다른 사람들 단골집" 화면, 동네 페이지가 함께 쓴다.
// 저장된 단골집만 보여 준다. 예시나 가짜 항목은 넣지 않고, 비어 있으면 비어 있다고 보여 준다.

type Level = 2 | 3;
const sizes = (level: Level) => ({ H: (level === 2 ? "h2" : "h3") as "h2" | "h3", title: level === 2 ? "text-[22px]" : "text-lg" });
const EMPTY_BOX = "mt-3 rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-4 text-center text-[15px] text-sub";

/** 실시간 단골 피드. flow: 목록이 흘러간다(메인). */
export function FeedBlock({ feed, take, level, ctaHref, flow = false, id }: { feed: FeedData; take: number; level: Level; ctaHref: string; flow?: boolean; id?: string }) {
  const { H, title } = sizes(level);
  // 단골집이 적을 때는 순위를 매기지 않는다. 피드가 곧 "지금 막 등록된 단골집" 목록이다.
  const fresh = feed.shops > 0 && feed.shops < RANKING_MIN_SHOPS;
  return (
    <section id={id} className="scroll-mt-4" aria-labelledby="feed-title" data-people="feed" data-fresh={fresh ? "1" : "0"}>
      <H id="feed-title" className={`${title} font-extrabold leading-snug tracking-tight text-ink`}>
        {fresh ? "지금 막 등록된 단골집" : "방금 찍힌 단골집"}
      </H>
      <p className="mt-0.5 text-[15px] text-sub">누가 찍었는지는 저장하지 않아요. 가게 이름과 동네만 보여요.</p>
      <div className="mt-3">
        <LiveFeed initial={feed} take={take} ctaHref={ctaHref} flow={flow} />
      </div>
    </section>
  );
}

/** 숨은 보석: AI 순위권 밖인데 단골들이 여러 번 찍은 집 (많이 찍힌 순, 10곳까지). where: 동네 페이지에서는 그 동네 이름 */
export function GemBlock({ gems, level, where, id }: { gems: DangolView[]; level: Level; where?: string; id?: string }) {
  const { H, title } = sizes(level);
  return (
    <section id={id} className="scroll-mt-4" aria-labelledby="gem-title" data-gems={gems.length}>
      <H id="gem-title" className={`flex items-center gap-2 ${title} font-extrabold leading-snug tracking-tight text-ink`}>
        <Gem size={21} className="shrink-0 text-brand" aria-hidden />
        {where ? `${where} 숨은 보석` : "숨은 보석 TOP 10"}
      </H>
      <p className="mt-0.5 text-[15px] text-sub">AI 순위권(전국 {RANKED_MAX}위 안) 밖인데, 단골들이 여러 번 찍은 집이에요.</p>
      {gems.length > 0 ? (
        <div className="mt-3">
          <ShopList shops={gems} />
        </div>
      ) : (
        <p className={EMPTY_BOX} data-gems-empty>
          아직 숨은 보석이 없어요. AI 순위권 밖인 집이 {GEM_MIN_LOOKUPS}번 이상 찍히면 여기에 올라와요.
        </p>
      )}
    </section>
  );
}

/** 단골 랭킹: 가장 많이 찍힌 단골집. 단골 순위 옆에 AI 순위를 나란히 적는다. shops: 지금까지 찍힌 단골집 수 */
export function RankingBlock({ top, shops, level, id }: { top: DangolView[]; shops: number; level: Level; id?: string }) {
  const { H, title } = sizes(level);
  const hasRanking = shops >= RANKING_MIN_SHOPS;
  return (
    <section id={id} className="scroll-mt-4" aria-labelledby="rank-title" data-ranking={hasRanking ? "rank" : shops > 0 ? "fresh" : "empty"}>
      <H id="rank-title" className={`flex items-center gap-2 ${title} font-extrabold leading-snug tracking-tight text-ink`}>
        <Trophy size={21} className="shrink-0 text-brand" aria-hidden />
        단골 랭킹
      </H>
      {hasRanking ? (
        <>
          <p className="mt-0.5 text-[15px] text-sub">사람들이 가장 많이 찍은 단골집이에요. 단골 순위와 AI 순위를 나란히 놓았어요.</p>
          <div className="mt-3">
            <ShopList shops={top} numbered />
          </div>
          <p className="mt-2 text-[13px] leading-snug text-sub">단골 순위는 찍힌 횟수 순서예요. AI 순위는 GenRank의 업종별 전국 순위이고, 확인된 가게에만 적어요.</p>
        </>
      ) : (
        <p className={EMPTY_BOX} data-ranking-note>
          {shops === 0
            ? `아직 1위 자리가 비어 있어요. 지금 찍으면 첫 번째 주인공이에요. ${RANKING_MIN_SHOPS}곳이 모이면 랭킹이 시작돼요.`
            : `아직 ${shops}곳이라 순위는 매기지 않았어요. ${RANKING_MIN_SHOPS}곳이 모이면 랭킹이 시작돼요. 그때까지는 ‘지금 막 등록된 단골집’을 보여 드려요.`}
        </p>
      )}
    </section>
  );
}

/** 비교 카드: 업종별 "AI 1위 vs 단골 1위". AI 1위는 저장된 전국 순위의 1위, 단골 1위는 그 업종에서 가장 많이 찍힌 단골집. */
export function DuelCards({ duels, level }: { duels: CategoryDuel[]; level: Level }) {
  const { H, title } = sizes(level);
  return (
    <section aria-labelledby="duel-title" data-duels={duels.length}>
      <H id="duel-title" className={`${title} font-extrabold leading-snug tracking-tight text-ink`}>
        AI 1위 vs 단골 1위
      </H>
      <p className="mt-0.5 text-[15px] text-sub">AI가 가장 먼저 추천하는 가게와, 사람들이 가장 많이 찍은 단골집을 업종별로 나란히 놓았어요.</p>
      {duels.length === 0 ? (
        <p className={EMPTY_BOX}>순위 자료를 준비하고 있어요.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {duels.map((d) => (
            <li key={d.categoryKey} className="card !p-4" data-duel={d.categoryKey} data-duel-dangol={d.dangol ? "1" : "0"}>
              <p className="text-[15px] font-extrabold text-brand">{d.categoryName}</p>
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
  );
}
