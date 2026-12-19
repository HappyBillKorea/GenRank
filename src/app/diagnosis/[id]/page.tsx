import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ArrowRight, BookOpen, Globe, Landmark, MapPinned, MessagesSquare, Newspaper, RotateCw, ShoppingBag, Store, Users, type LucideIcon,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCategoryView } from "@/lib/categories";
import { isKeywordKey, keywordOf } from "@/lib/category-key";
import { fillDiagnosisFromCache, getDetailView, getShopStanding } from "@/lib/diagnosis";
import { composeAnswer, duelCells, TITLE_LABEL, titleTier, type ShopFacts } from "@/lib/fun";
import { canSpend, getBudget } from "@/lib/genrank/budget";
import { issueFormToken } from "@/lib/ratelimit";
import { AskAi } from "@/components/AskAi";
import { DetailRequest } from "@/components/DetailRequest";
import { DuelCard } from "@/components/DuelCard";
import { Missions } from "@/components/Missions";
import { MyShopStatus, outOfTen } from "@/components/MyShopStatus";
import { Podium } from "@/components/Podium";
import { ShareCard } from "@/components/ShareCard";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { SourceNote } from "@/components/SourceNote";
import { StickyCta } from "@/components/StickyCta";
import { TitleHero } from "@/components/TitleHero";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "AI 추천 확인 결과", robots: { index: false, follow: false } };

const TYPE_ICON: Record<string, LucideIcon> = {
  portal: Globe, social: Users, community: MessagesSquare, directory: MapPinned, shopping: ShoppingBag,
  media: Newspaper, reference: BookOpen, public: Landmark, other: Store,
};

export default async function DiagnosisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await prisma.diagnosis.findUnique({ where: { id } });
  if (!found) notFound();
  // 순위 자료 없이 접수된 확인은, 그 사이 수집된 자료가 있으면 채운다(DB만 읽는다).
  const d = await fillDiagnosisFromCache(found);

  // 저장된 데이터만으로 그린다. 업종에 캐시가 없어도(예산 소진 등) 화면은 깨지지 않는다.
  const [view, detail, pendingLead, budget, shop] = await Promise.all([
    getCategoryView(d.categoryKey),
    getDetailView(d),
    d.stage === 1 ? prisma.lead.findFirst({ where: { type: "diagnosis_detail", refId: d.id } }) : null,
    d.stage === 1 ? getBudget() : null,
    getShopStanding(d),
  ]);
  const stored = (d.topCompetitors as { rank: number; name: string }[] | null) ?? [];
  const top3 = stored.length > 0 ? stored : (view?.top3 ?? []);
  const weekStart = d.weekStart ?? view?.weekStart ?? null;
  const categoryName = view?.name ?? (isKeywordKey(d.categoryKey) ? keywordOf(d.categoryKey) : "선택한 업종");
  const ready = top3.length > 0;
  const questions = (view?.questions ?? []).slice(0, 5);
  const sources = (view?.citations.types ?? []).slice(0, 4);
  const sourceWeek = view?.citations.weekStart ?? weekStart;
  const instant = ready && !!budget && !!process.env.GENRANK_API_KEY && canSpend(budget, "user", 2);

  // ── 재미 요소: 모두 저장된 자료로만 만든다(GenRank·AI 호출 0건). 근거 자료가 없으면 그 영역은 그리지 않는다. ──
  // 칭호: 확인된 순위로만 붙인다. 업체 조회로 확인한 순위는 그 순위가 매겨진 업종 이름으로 적는다.
  const standing = ready ? shop.standing : null;
  const rankCategoryName = (d.stage === 2 && detail?.overview?.categoryRank?.name) || categoryName;
  // 이 확인과 같은 주차의 순위 자료가 캐시에 남아 있을 때만, 4위 이하와 1위 가게 정보를 함께 쓴다.
  const sameWeek = view?.source === "cache" && view.weekStart === weekStart ? view : null;
  // AI 답변 예시: 상위 가게 이름으로 만든 문장. 사장님 가게는 순위에 있을 때만 들어간다.
  const demo = ready ? composeAnswer({ categoryName, region: d.region, top: sameWeek ? sameWeek.rankings : top3, shopName: d.searchName }) : null;
  // 대결 카드: 사장님 가게 칸은 업체 조회(자세히 보기) 결과가 있을 때만 채워진다.
  const leader = sameWeek?.leader && sameWeek.leader.name === top3[0]?.name ? sameWeek.leader : null;
  const myFacts: ShopFacts | null =
    d.stage === 2 && detail?.found
      ? { website: detail.website, sourceCount: detail.overview?.sourceCount ?? null, mentions4w: detail.mentions4w, trials4w: detail.trials4w }
      : null;
  const iAmFirst = standing?.rank === 1 && rankCategoryName === categoryName;
  const showDuel = ready && !!top3[0] && (!!leader || !!myFacts || d.stage === 2);
  const shareVersion = `${d.stage}-${standing?.rank ?? "x"}`;

  return (
    <>
      <SiteHeader owner />
      <main className="mx-auto w-full max-w-xl space-y-12 px-5 pb-10 pt-3">
        <div className="space-y-5">
        {standing && <TitleHero shopName={d.searchName} categoryName={rankCategoryName} standing={standing} change={shop.change} />}
        <section aria-labelledby="s1">
          <p className="eyebrow">
            {categoryName}
            {d.region ? ` · ${d.region}` : ""}
          </p>
          <h1 id="s1" className="mt-0.5 text-[26px] font-extrabold leading-snug tracking-tight text-ink">
            AI가 추천하는 가게들
          </h1>
          <div className="mt-4">
            <Podium rows={top3} animated emptyHint="잠시 후 다시 시도해 주세요. 아래에서 신청하시면 결과를 정리해 보내드려요." />
          </div>
          {ready ? (
            <SourceNote weekStart={weekStart} national className="mt-3" />
          ) : (
            <a href={`/diagnosis/${d.id}`} className="btn btn-ghost mt-3 w-full">
              <RotateCw size={18} aria-hidden />
              다시 불러오기
            </a>
          )}
          {demo && (
            <div className="mt-5">
              <AskAi demo={demo} shopName={d.searchName} weekStart={weekStart} />
            </div>
          )}
        </section>
        </div>

        {ready && (
          <>
        <section aria-labelledby="s2">
          <h2 id="s2" className="text-[22px] font-extrabold leading-snug text-ink">
            손님들은 AI에게
            <br />
            이렇게 물어봐요
          </h2>
          {questions.length > 0 ? (
            <>
              <ul className="mt-4 space-y-2.5">
                {questions.map((q, i) => (
                  <li key={q.id} className={`flex ${i % 2 ? "justify-start pr-10" : "justify-end pl-10"}`}>
                    <p className={`rounded-[20px] px-4 py-3 text-base font-semibold shadow-card ${i % 2 ? "rounded-bl-md bg-white text-ink" : "rounded-br-md bg-brand text-white"}`}>
                      {q.text}
                    </p>
                  </li>
                ))}
              </ul>
              <SourceNote weekStart={weekStart} className="mt-3" />
            </>
          ) : (
            <p className="card mt-4 text-sub">이 업종의 질문 자료는 준비하고 있어요.</p>
          )}
        </section>

        <section aria-labelledby="s3">
          <h2 id="s3" className="text-[22px] font-extrabold leading-snug text-ink">
            AI가 참고하는 사이트
          </h2>
          {sources.length > 0 ? (
            <>
              <p className="mt-1 text-[15px] text-sub">AI는 이런 곳에 적힌 내용을 보고 가게를 추천해요.</p>
              <ul className="mt-4 space-y-2.5">
                {sources.map((t) => {
                  const Icon = TYPE_ICON[t.type] ?? Store;
                  return (
                    <li key={t.type} className="flex items-center gap-3 rounded-[20px] bg-white p-4 shadow-card">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                        <Icon size={22} aria-hidden />
                      </span>
                      <p className="min-w-0 flex-1 text-base font-bold text-ink">{t.label}</p>
                      <p className="shrink-0 text-right text-sm text-sub">
                        답변 <b className="text-lg text-ink">{outOfTen(t.responses, t.answers)}</b>
                      </p>
                    </li>
                  );
                })}
              </ul>
              <SourceNote weekStart={sourceWeek} className="mt-3" />
            </>
          ) : (
            <p className="card mt-4 text-sub">이 업종의 참고 사이트 자료는 준비하고 있어요.</p>
          )}
        </section>

          </>
        )}

        <section aria-labelledby="s4">
          <h2 id="s4" className="text-[22px] font-extrabold leading-snug text-ink">
            그리고 사장님 가게는
          </h2>
          <div className="mt-4">
            <MyShopStatus name={d.searchName} categoryName={categoryName} stage={d.stage} detail={detail} deferred={!!pendingLead} dataPending={!ready} standing={standing}>
              {d.stage === 1 && !pendingLead ? <DetailRequest diagnosisId={d.id} token={issueFormToken()} instant={instant} /> : null}
            </MyShopStatus>
          </div>
          {ready && <SourceNote weekStart={weekStart} className="mt-3" />}
        </section>

        {showDuel && (
          <section aria-labelledby="s5">
            <h2 id="s5" className="text-[22px] font-extrabold leading-snug text-ink">
              사장님 가게 vs 1위 가게
            </h2>
            <div className="mt-4">
              {iAmFirst ? (
                <p className="card text-base font-bold text-ink">
                  지금 {categoryName} 전국 1위가 바로 사장님 가게예요. 겨룰 상대가 없어요.
                </p>
              ) : (
                <DuelCard
                  mineName={d.searchName}
                  leaderName={top3[0].name}
                  mine={duelCells(myFacts, { absent: d.stage === 2 && detail?.found === false && standing?.rank == null })}
                  leader={duelCells(leader?.facts ?? null)}
                  weekStart={weekStart}
                  hint={d.stage === 1 && !pendingLead ? "위의 ‘내 가게 순위 자세히 보기’로 확인하면 사장님 가게 칸이 채워져요." : undefined}
                />
              )}
            </div>
          </section>
        )}

        {ready && (
          <section aria-labelledby="s6">
            <h2 id="s6" className="text-[22px] font-extrabold leading-snug text-ink">
              오늘부터 하나씩,
              <br />
              미션 3가지
            </h2>
            <div className="mt-4">
              <Missions shopName={d.searchName} categoryKey={d.categoryKey} draftHref={`/draft/new?d=${d.id}`} />
            </div>
          </section>
        )}

        {standing && (
          <section aria-labelledby="s7">
            <h2 id="s7" className="text-[22px] font-extrabold leading-snug text-ink">
              결과를 카드로 공유해 보세요
            </h2>
            <div className="mt-4">
              <ShareCard
                sharePath={`/share/${d.id}`}
                imagePath={`/share/${d.id}/card?v=${shareVersion}`}
                title={`‘${d.searchName}’ · ${TITLE_LABEL[titleTier(standing.rank)]}`}
                text="AI에게 추천을 물으면, 우리 가게 이름이 나올까요? 무료로 확인해 보세요."
                fileName="ai-check-card.png"
              />
            </div>
          </section>
        )}

        <section className="rounded-[20px] bg-brand-soft p-5">
          <h2 className="text-xl font-extrabold leading-snug text-brand-dark">AI가 받는 질문에 답하는 홈페이지, 시안부터 받아보세요.</h2>
          <p className="mt-1.5 text-[15px] text-brand-dark/80">블로그나 기존 홈페이지 링크만 있으면 문구를 자동으로 정리해 드려요. 시안은 무료입니다.</p>
        </section>
      </main>
      <SiteFooter withCta owner />
      <StickyCta>
        <a href={`/draft/new?d=${d.id}`} className="btn btn-primary w-full">
          내 가게 홈페이지 시안 만들어 보기
          <ArrowRight size={20} aria-hidden />
        </a>
      </StickyCta>
    </>
  );
}
