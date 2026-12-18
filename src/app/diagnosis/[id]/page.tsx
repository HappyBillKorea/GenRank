import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ArrowRight, BookOpen, Globe, Landmark, MapPinned, MessagesSquare, Newspaper, RotateCw, ShoppingBag, Store, Users, type LucideIcon,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCategoryView } from "@/lib/categories";
import { isKeywordKey, keywordOf } from "@/lib/category-key";
import { fillDiagnosisFromCache, getDetailView } from "@/lib/diagnosis";
import { canSpend, getBudget } from "@/lib/genrank/budget";
import { issueFormToken } from "@/lib/ratelimit";
import { DetailRequest } from "@/components/DetailRequest";
import { MyShopStatus, outOfTen } from "@/components/MyShopStatus";
import { Podium } from "@/components/Podium";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { SourceNote } from "@/components/SourceNote";
import { StickyCta } from "@/components/StickyCta";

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
  const [view, detail, pendingLead, budget] = await Promise.all([
    getCategoryView(d.categoryKey),
    getDetailView(d),
    d.stage === 1 ? prisma.lead.findFirst({ where: { type: "diagnosis_detail", refId: d.id } }) : null,
    d.stage === 1 ? getBudget() : null,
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

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl space-y-12 px-5 pb-10 pt-3">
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
        </section>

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
            <MyShopStatus name={d.searchName} categoryName={categoryName} stage={d.stage} detail={detail} deferred={!!pendingLead} dataPending={!ready}>
              {d.stage === 1 && !pendingLead ? <DetailRequest diagnosisId={d.id} token={issueFormToken()} instant={instant} /> : null}
            </MyShopStatus>
          </div>
          {ready && <SourceNote weekStart={weekStart} className="mt-3" />}
        </section>

        <section className="rounded-[20px] bg-brand-soft p-5">
          <h2 className="text-xl font-extrabold leading-snug text-brand-dark">AI가 받는 질문에 답하는 홈페이지, 시안부터 받아보세요.</h2>
          <p className="mt-1.5 text-[15px] text-brand-dark/80">블로그나 기존 홈페이지 링크만 있으면 문구를 자동으로 정리해 드려요. 시안은 무료입니다.</p>
        </section>
      </main>
      <SiteFooter withCta />
      <StickyCta>
        <a href={`/draft/new?d=${d.id}`} className="btn btn-primary w-full">
          내 가게 홈페이지 시안 만들어 보기
          <ArrowRight size={20} aria-hidden />
        </a>
      </StickyCta>
    </>
  );
}
