import { Gem, Trophy } from "lucide-react";
import { GEM_MIN_LOOKUPS, RANKING_MIN_SHOPS } from "@/config/dangol";
import type { DangolView } from "@/lib/dangol-core";
import type { FeedData } from "@/lib/dangol-feed";
import { LiveFeed } from "@/components/dangol/LiveFeed";
import { ShopList } from "@/components/dangol/ShopList";

/**
 * "다른 사람들 단골집": 실시간 피드 · 단골 랭킹 · 숨은 보석. 메인 화면과 "다른 사람들 단골집" 화면이 함께 쓴다.
 * 저장된 단골집만 보여 준다. 예시나 가짜 항목은 넣지 않고, 비어 있으면 비어 있다고 보여 준다.
 * 단골집이 RANKING_MIN_SHOPS 곳보다 적으면 랭킹 대신 "지금 막 등록된 단골집"(피드)만 보여 준다.
 * level: 소제목의 단계 (메인에서는 h3, 단독 화면에서는 h2)
 */
export function PeopleBoard({ feed, top, gems, feedTake, level, ctaHref }: { feed: FeedData; top: DangolView[]; gems: DangolView[]; feedTake: number; level: 2 | 3; ctaHref: string }) {
  const H = level === 2 ? "h2" : "h3";
  const title = level === 2 ? "text-xl" : "text-lg";
  const hasRanking = feed.shops >= RANKING_MIN_SHOPS;
  const empty = feed.shops === 0;
  // 단골집이 적을 때는 순위를 매기지 않는다. 피드가 곧 "지금 막 등록된 단골집" 목록이다.
  const fresh = !hasRanking && !empty;

  return (
    <>
      <section className="mt-5" aria-labelledby="feed-title" data-people="feed" data-fresh={fresh ? "1" : "0"}>
        <H id="feed-title" className={`${title} font-extrabold text-ink`}>
          {fresh ? "지금 막 등록된 단골집" : "방금 찍힌 단골집"}
        </H>
        <p className="mt-0.5 text-[15px] text-sub">누가 찍었는지는 저장하지 않아요. 가게 이름과 동네만 보여요.</p>
        <div className="mt-3">
          <LiveFeed initial={feed} take={feedTake} ctaHref={ctaHref} />
        </div>
      </section>

      <section className="mt-8" aria-labelledby="rank-title" data-ranking={hasRanking ? "rank" : fresh ? "fresh" : "empty"}>
        <H id="rank-title" className={`flex items-center gap-2 ${title} font-extrabold text-ink`}>
          <Trophy size={20} className="text-brand" aria-hidden />
          단골 랭킹
        </H>
        {hasRanking ? (
          <>
            <p className="mt-0.5 text-[15px] text-sub">사람들이 가장 많이 찍은 단골집이에요. (AI 순위와는 다른, 찍힌 횟수 순서예요)</p>
            <div className="mt-3">
              <ShopList shops={top} numbered />
            </div>
          </>
        ) : (
          <p className="mt-2 rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-4 text-center text-[15px] text-sub" data-ranking-note>
            {empty
              ? `아직 1위 자리가 비어 있어요. 지금 찍으면 첫 번째 주인공이에요. ${RANKING_MIN_SHOPS}곳이 모이면 랭킹이 시작돼요.`
              : `아직 ${feed.shops}곳이라 순위는 매기지 않았어요. ${RANKING_MIN_SHOPS}곳이 모이면 랭킹이 시작돼요. 그때까지는 위의 ‘지금 막 등록된 단골집’을 보여 드려요.`}
          </p>
        )}
      </section>

      <section className="mt-8" aria-labelledby="gem-title" data-gems={gems.length}>
        <H id="gem-title" className={`flex items-center gap-2 ${title} font-extrabold text-ink`}>
          <Gem size={20} className="text-brand" aria-hidden />
          숨은 보석
        </H>
        <p className="mt-0.5 text-[15px] text-sub">AI는 아직 모르는데, 단골들이 여러 번 찍은 집이에요.</p>
        {gems.length > 0 ? (
          <div className="mt-3">
            <ShopList shops={gems} />
          </div>
        ) : (
          <p className="mt-2 rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-4 text-center text-[15px] text-sub">
            아직 숨은 보석이 없어요. AI가 모르는 집이 {GEM_MIN_LOOKUPS}번 이상 찍히면 여기에 올라와요.
          </p>
        )}
      </section>
    </>
  );
}
