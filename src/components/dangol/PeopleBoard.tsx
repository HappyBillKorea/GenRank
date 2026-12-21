import Link from "next/link";
import { Bot, Gem, Heart, Trophy } from "lucide-react";
import { GEM_MIN_LOOKUPS, RANKING_MIN_SHOPS } from "@/config/dangol";
import { eun, FOOD_CATEGORIES, iga, type FoodCategory } from "@/config/food";
import type { ByCategory, CategoryDuel } from "@/lib/dangol";
import { gemTitle, type DangolView } from "@/lib/dangol-core";
import type { FeedData } from "@/lib/dangol-feed";
import { CategoryTabs } from "@/components/dangol/CategoryTabs";
import { LiveFeed } from "@/components/dangol/LiveFeed";
import { ShopList } from "@/components/dangol/ShopList";
import { SourceNote } from "@/components/SourceNote";

// "다른 사람들 단골집"의 조각들: 실시간 피드 · 숨은 보석 · 단골 랭킹 · AI 1위와 단골 1위.
// 메인 화면, "다른 사람들 단골집" 화면, 동네 페이지가 함께 쓴다.
// 저장된 단골집만 보여 준다. 예시나 가짜 항목은 넣지 않고, 비어 있으면 비어 있다고 보여 준다.
// 숨은 보석과 단골 랭킹은 음식 종류(10가지)별로 나눠 보여 준다.

type Level = 2 | 3;
const sizes = (level: Level) => ({
  H: (level === 2 ? "h2" : "h3") as "h2" | "h3",
  Sub: (level === 2 ? "h3" : "h4") as "h3" | "h4",
  title: level === 2 ? "text-[22px]" : "text-lg",
});
const EMPTY_BOX = "rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-4 text-center text-[15px] text-sub";
const SUB_TITLE = "text-[17px] font-extrabold leading-snug text-ink";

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

/**
 * 숨은 보석: AI가 이름을 모르는데 단골들이 여러 번 찍은 집. 음식 종류별로 나눠, 많이 찍힌 순으로 10곳까지 보여 준다.
 * 예: "AI가 모르는 치킨집 TOP 10". where: 동네 페이지에서는 그 동네 이름. initial: 처음 보여 줄 음식 종류.
 */
export function GemBlock({ gems, level, where, id, initial }: { gems: ByCategory; level: Level; where?: string; id?: string; initial?: string | null }) {
  const { H, Sub, title } = sizes(level);
  const total = FOOD_CATEGORIES.reduce((n, c) => n + (gems[c.key]?.length ?? 0), 0);
  // 처음에는 고른 종류(동네 지도에서 고른 음식), 없으면 보석이 있는 첫 종류를 보여 준다
  const first = FOOD_CATEGORIES.find((c) => c.key === initial) ?? FOOD_CATEGORIES.find((c) => (gems[c.key]?.length ?? 0) > 0) ?? FOOD_CATEGORIES[0];
  const panel = (c: FoodCategory) => {
    const list = gems[c.key] ?? [];
    return (
      <div data-gem-panel={c.key} data-gem-count={list.length}>
        <Sub id="gem-title" className={SUB_TITLE}>
          {gemTitle(c.key)}
        </Sub>
        {list.length > 0 ? (
          <div className="mt-2">
            <ShopList shops={list} />
          </div>
        ) : (
          <p className={`mt-2 ${EMPTY_BOX}`} data-gems-empty>
            아직 여기에 오른 {iga(c.noun)} 없어요. AI가 모르는 {iga(c.noun)} {GEM_MIN_LOOKUPS}번 이상 찍히면 올라와요.
          </p>
        )}
      </div>
    );
  };
  return (
    <section id={id} className="scroll-mt-4" aria-labelledby="gems-title" data-gems={total}>
      <H id="gems-title" className={`flex items-center gap-2 ${title} font-extrabold leading-snug tracking-tight text-ink`}>
        <Gem size={21} className="shrink-0 text-brand" aria-hidden />
        {where ? `${where} 숨은 보석` : "숨은 보석"}
      </H>
      <p className="mb-3 mt-0.5 text-[15px] text-sub">AI는 아직 이름을 모르는데, 단골들이 {GEM_MIN_LOOKUPS}번 이상 찍은 집이에요. 음식 종류를 골라 보세요.</p>
      <CategoryTabs
        key={initial ?? ""}
        name="gems"
        label="숨은 보석의 음식 종류"
        initial={first.key}
        tabs={FOOD_CATEGORIES.map((c) => ({ key: c.key, label: c.name, has: (gems[c.key]?.length ?? 0) > 0, panel: panel(c) }))}
      />
    </section>
  );
}

/**
 * 단골 랭킹: 가장 많이 찍힌 단골집. "전체" 랭킹과 음식 종류별 랭킹을 탭으로 나눈다.
 * 단골 순위 옆에 AI 순위를 나란히 적는다(AI 순위는 GenRank 카테고리의 전국 순위이고, 확인된 가게에만 적는다).
 * shops: 지금까지 찍힌 단골집 수. RANKING_MIN_SHOPS 곳이 모이기 전에는 순위를 매기지 않는다.
 */
export function RankingBlock({ top, byCategory, shops, level, id }: { top: DangolView[]; byCategory: ByCategory; shops: number; level: Level; id?: string }) {
  const { H, Sub, title } = sizes(level);
  const hasRanking = shops >= RANKING_MIN_SHOPS;
  const waiting = (
    <p className={EMPTY_BOX} data-ranking-note>
      {shops === 0
        ? `아직 1위 자리가 비어 있어요. 지금 찍으면 첫 번째 주인공이에요. ${RANKING_MIN_SHOPS}곳이 모이면 랭킹이 시작돼요.`
        : `아직 ${shops}곳이라 순위는 매기지 않았어요. ${RANKING_MIN_SHOPS}곳이 모이면 랭킹이 시작돼요. 그때까지는 ‘지금 막 등록된 단골집’을 보여 드려요.`}
    </p>
  );
  // AI 순위 숫자가 하나라도 적힌 목록 아래에는 출처와 기준 주차를 적는다(가장 최근에 확인한 주차)
  const source = (list: DangolView[]) => {
    const ranked = list.filter((v) => v.rank != null);
    if (ranked.length === 0) return null;
    const week = ranked.map((v) => v.weekStart).filter((w): w is string => !!w).sort().at(-1) ?? null;
    return (
      <div data-rank-source>
        <SourceNote weekStart={week} national className="mt-1" />
      </div>
    );
  };
  const all = hasRanking ? (
    <div data-rank-panel="all">
      <Sub className={SUB_TITLE}>전체 단골 랭킹</Sub>
      <div className="mt-2">
        <ShopList shops={top} numbered />
      </div>
      <p className="mt-2 text-[13px] leading-snug text-sub">단골 순위는 찍힌 횟수 순서예요. AI 순위는 GenRank의 카테고리별 전국 순위이고, 확인된 가게에만 적어요.</p>
      {source(top)}
    </div>
  ) : (
    <div data-rank-panel="all">{waiting}</div>
  );
  const one = (c: FoodCategory) => {
    const list = byCategory[c.key] ?? [];
    if (!hasRanking) return <div data-rank-panel={c.key}>{waiting}</div>;
    return (
      <div data-rank-panel={c.key} data-rank-count={list.length}>
        <Sub className={SUB_TITLE}>{c.name} 단골 랭킹</Sub>
        {list.length > 0 ? (
          <>
            <div className="mt-2">
              <ShopList shops={list} numbered />
            </div>
            <p className="mt-2 text-[13px] leading-snug text-sub" data-rank-basis>
              단골 순위는 {c.name} 안에서 찍힌 횟수 순서예요.{" "}
              {!c.genrank
                ? `${eun(c.name)} AI 전국 순위 자료가 아직 없어서, AI 순위는 적지 않았어요.`
                : c.broader
                  ? `${c.name}만 따로 모은 AI 순위는 없어서, 더 넓은 ‘${list[0].rankCategory ?? c.genrankName}’ 전국 순위를 적었어요.`
                  : `AI 순위는 GenRank ‘${list[0].rankCategory ?? c.genrankName}’ 전국 순위이고, 확인된 가게에만 적어요.`}
            </p>
            {source(list)}
          </>
        ) : (
          <p className={`mt-2 ${EMPTY_BOX}`} data-rank-empty>
            아직 찍힌 {iga(c.noun)} 없어요. 지금 찍으면 {c.name} 단골 1위예요.
          </p>
        )}
      </div>
    );
  };
  return (
    <section id={id} className="scroll-mt-4" aria-labelledby="rank-title" data-ranking={hasRanking ? "rank" : shops > 0 ? "fresh" : "empty"}>
      <H id="rank-title" className={`flex items-center gap-2 ${title} font-extrabold leading-snug tracking-tight text-ink`}>
        <Trophy size={21} className="shrink-0 text-brand" aria-hidden />
        단골 랭킹
      </H>
      <p className="mb-3 mt-0.5 text-[15px] text-sub">사람들이 가장 많이 찍은 단골집이에요. 전체로도, 음식 종류별로도 볼 수 있어요.</p>
      <CategoryTabs
        name="ranking"
        label="단골 랭킹의 음식 종류"
        initial="all"
        tabs={[
          { key: "all", label: "전체", has: shops > 0, panel: all },
          ...FOOD_CATEGORIES.map((c) => ({ key: c.key, label: c.name, has: (byCategory[c.key]?.length ?? 0) > 0, panel: one(c) })),
        ]}
      />
    </section>
  );
}

/**
 * 비교 카드: 음식 종류별 "AI 1위 vs 단골 1위". AI 1위는 저장된 GenRank 전국 순위의 1위, 단골 1위는 그 종류에서 가장 많이 찍힌 단골집.
 * GenRank 카테고리와 딱 맞는 종류만 나온다(어느 GenRank 카테고리의 순위인지 카드에 적는다).
 */
export function DuelCards({ duels, level }: { duels: CategoryDuel[]; level: Level }) {
  const { H, title } = sizes(level);
  return (
    <section aria-labelledby="duel-title" data-duels={duels.length}>
      <H id="duel-title" className={`${title} font-extrabold leading-snug tracking-tight text-ink`}>
        AI 1위 vs 단골 1위
      </H>
      <p className="mt-0.5 text-[15px] text-sub">AI가 가장 먼저 꼽는 집과, 사람들이 가장 많이 찍은 단골집을 음식 종류별로 나란히 놓았어요.</p>
      {duels.length === 0 ? (
        <p className={`mt-3 ${EMPTY_BOX}`}>순위 자료를 준비하고 있어요.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {duels.map((d) => (
            <li key={d.categoryKey} className="card !p-4" data-duel={d.categoryKey} data-duel-dangol={d.dangol ? "1" : "0"}>
              <p className="text-[15px] font-extrabold text-brand">{d.categoryName}</p>
              <p className="text-[13px] text-sub" data-duel-basis>
                AI 순위는 GenRank ‘{d.rankCategory}’ 기준이에요.
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-brand-soft p-3">
                  <p className="flex items-center gap-1.5 text-[13px] font-bold text-brand-dark">
                    <Bot size={15} aria-hidden />
                    AI 1위
                  </p>
                  <p className="mt-1 break-keep text-[17px] font-extrabold leading-snug text-ink">{d.ai.name}</p>
                  <p className="mt-0.5 text-[12px] text-sub">{d.rankCategory} 전국 1위</p>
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
