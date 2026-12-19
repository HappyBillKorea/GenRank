import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, Eye } from "lucide-react";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getCategoryView } from "@/lib/categories";
import { getDetailView } from "@/lib/diagnosis";
import { recordView } from "@/lib/drafts";
import { issueFormToken } from "@/lib/ratelimit";
import { ApplyForm } from "@/components/ApplyForm";
import { BusinessSections } from "@/components/BusinessSections";
import { MyShopStatus } from "@/components/MyShopStatus";
import { Podium } from "@/components/Podium";
import { PricingBlock } from "@/components/PricingBlock";
import { SiteFooter } from "@/components/SiteChrome";
import { SourceNote } from "@/components/SourceNote";
import { StickyCta } from "@/components/StickyCta";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

// 시안 페이지는 검색에 노출하지 않는다.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const b = await prisma.business.findUnique({ where: { slug }, select: { name: true, status: true } });
  return { title: b && b.status === "draft" ? `${b.name} 홈페이지 시안` : "시안", robots: { index: false, follow: false } };
}

export default async function DraftPage({ params }: Props) {
  const { slug } = await params;
  const b = await prisma.business.findUnique({
    where: { slug },
    include: { faqItems: { orderBy: { sortOrder: "asc" } }, applications: { select: { id: true }, take: 1 }, diagnoses: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!b || b.status === "deleted") notFound(); // 삭제(비공개) 처리된 시안
  if (b.status === "published") redirect(`/site/${b.slug}`);

  // 열람 기록 (운영자 본인의 미리보기는 세지 않는다)
  if (!(await isAdmin())) await recordView(b.id);

  const d = b.diagnoses[0] ?? null;
  const categoryKey = d?.categoryKey ?? b.categoryKey;
  const view = categoryKey ? await getCategoryView(categoryKey) : null;
  const detail = d ? await getDetailView(d) : null;
  const stored = (d?.topCompetitors as { rank: number; name: string }[] | null) ?? [];
  const top3 = stored.length > 0 ? stored : (view?.top3 ?? []);
  const weekStart = d?.weekStart ?? view?.weekStart ?? null;
  const applied = b.applications.length > 0;

  // 질문 미리보기 3~5개: 시안에 담긴 질문을 먼저 보여주고, 3개가 안 되면 업종 질문 자료로 채운다.
  const preview: { question: string; answer: string }[] = b.faqItems.slice(0, 5).map((f) => ({ question: f.question, answer: f.answer }));
  for (const q of view?.questions ?? []) {
    if (preview.length >= 3) break;
    if (q.intent !== "compare" && !preview.some((p) => p.question === q.text)) preview.push({ question: q.text, answer: "" });
  }

  return (
    <>
      <p className="flex items-center justify-center gap-1.5 bg-brand-soft px-5 py-2 text-center text-[13px] font-semibold text-brand-dark">
        <Eye size={15} aria-hidden />
        시안 미리보기 · 검색에는 나오지 않아요
      </p>

      {/* 위쪽: 실제 가게 홈페이지처럼 보이는 부분 */}
      <main>
        <BusinessSections b={b} categoryHint={view?.name} />
      </main>

      {/* 아래쪽: 홈페이지 본문과 분리한 안내 영역 (AI 추천 점검 · 질문 구성 · 가격 · 신청) */}
      <aside aria-label="제작 안내" className="mt-6 border-t-2 border-dashed border-mute">
        <p className="mx-auto -mt-3.5 w-fit rounded-full bg-canvas px-4 text-[13px] font-bold text-sub">여기까지가 홈페이지 시안이에요</p>

        {view && top3.length > 0 && (
          <section aria-labelledby="sec-ai" className="mt-8 bg-brand-soft py-10">
            <div className="mx-auto w-full max-w-xl px-5">
              <p className="eyebrow">AI 추천 점검</p>
              <h2 id="sec-ai" className="mt-0.5 text-[22px] font-extrabold leading-snug text-ink">
                “{view.name} 추천해 줘”라고 물으면
                <br />
                AI는 지금 이 가게들을 말해요
              </h2>
              <div className="mt-4">
                <Podium rows={top3} />
              </div>
              <h3 className="mb-2.5 mt-7 text-lg font-extrabold text-ink">그리고 사장님 가게는</h3>
              <MyShopStatus name={b.name} categoryName={view.name} stage={d?.stage ?? 1} detail={detail} />
              <SourceNote weekStart={weekStart} national className="mt-3" />
            </div>
          </section>
        )}

        <div className="mx-auto w-full max-w-xl space-y-12 px-5 py-10">
          {preview.length > 0 && (
            <section aria-labelledby="sec-faq">
              <p className="eyebrow">홈페이지에 담는 내용</p>
              <h2 id="sec-faq" className="mt-0.5 text-[22px] font-extrabold leading-snug text-ink">
                손님이 AI에게 묻는 질문에
                <br />
                홈페이지가 직접 답해요
              </h2>
              <ul className="mt-4 space-y-3">
                {preview.map((f, i) => (
                  <li key={i} className="card !p-4">
                    <p className="flex gap-2 text-[17px] font-bold leading-snug text-ink">
                      <span className="text-brand">Q</span>
                      {f.question}
                    </p>
                    {f.answer ? (
                      <p className="mt-2 whitespace-pre-line pl-6 text-base text-ink/85">{f.answer}</p>
                    ) : (
                      <p className="mt-2 pl-6 text-[15px] text-sub">답변은 제작 상담 때 사장님께 확인해서 채워요.</p>
                    )}
                  </li>
                ))}
              </ul>
              {view && view.questions.length > 0 && <SourceNote weekStart={weekStart} className="mt-2.5" />}
            </section>
          )}

          <section aria-labelledby="sec-price">
            <h2 id="sec-price" className="mb-3 text-[22px] font-extrabold text-ink">
              제작 비용
            </h2>
            <PricingBlock />
          </section>

          <section aria-labelledby="sec-apply" id="apply" className="scroll-mt-6">
            <h2 id="sec-apply" className="mb-3 text-[22px] font-extrabold text-ink">
              제작 신청
            </h2>
            <ApplyForm slug={b.slug} token={issueFormToken()} applied={applied} />
          </section>
        </div>
      </aside>
      <SiteFooter withCta={!applied} owner />

      {!applied && (
        <StickyCta hideWhenVisible="#apply">
          <a href="#apply" className="btn btn-primary w-full">
            이 시안으로 제작 신청하기
            <ArrowRight size={20} aria-hidden />
          </a>
        </StickyCta>
      )}
    </>
  );
}
