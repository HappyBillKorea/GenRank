import Link from "next/link";
import { notFound } from "next/navigation";
import { adminFetchCategory, adminRunDiagnosis, adminSaveDraft, deleteProspect } from "@/app/admin/actions";
import { BUSINESS_STATUS } from "@/config/labels";
import { requireAdmin } from "@/lib/auth";
import { faqCandidates, getCategoryOption, getCategoryView, searchCategoryOptions } from "@/lib/categories";
import { prisma } from "@/lib/db";
import { getDetailView } from "@/lib/diagnosis";
import { emptyDraft } from "@/lib/draft-schema";
import { DraftEditor } from "@/components/DraftEditor";
import { MyShopStatus } from "@/components/MyShopStatus";
import { Podium } from "@/components/Podium";
import { SourceNote } from "@/components/SourceNote";
import { Notice, fmtDate, fmtDay } from "@/components/admin/Notice";
import { ProspectForm } from "@/components/admin/ProspectForm";
import { ConfirmButton, CopyLink } from "@/components/admin/ui";

// B1 상세 + B2. 시안 제작 (영업용)
export default async function ProspectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { notice } = await searchParams;
  const p = await prisma.prospect.findUnique({ where: { id }, include: { business: true } });
  if (!p) notFound();

  const [category, presets, view, candidates, diagnosis] = await Promise.all([
    p.categoryKey ? getCategoryOption(p.categoryKey) : null,
    searchCategoryOptions(""),
    p.categoryKey ? getCategoryView(p.categoryKey) : null,
    p.categoryKey ? faqCandidates(p.categoryKey) : [],
    p.categoryKey ? prisma.diagnosis.findFirst({ where: { searchName: p.name, categoryKey: p.categoryKey, stage: 2 }, orderBy: { createdAt: "desc" } }) : null,
  ]);
  const detail = diagnosis ? await getDetailView(diagnosis) : null;
  const back = `/admin/prospects/${p.id}`;

  return (
    <div className="space-y-8">
      <Notice text={notice} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-ink">
          <Link href="/admin" className="text-sub hover:underline">영업 대상</Link> › {p.name}
        </h1>
        <form action={deleteProspect}>
          <input type="hidden" name="id" value={p.id} />
          <ConfirmButton message="이 영업 대상 기록을 삭제하고 연결된 시안을 비공개 처리합니다. 계속할까요?" className="text-sm font-semibold text-point-dark underline">
            기록 삭제
          </ConfirmButton>
        </form>
      </div>

      <section>
        <h2 className="mb-3 text-lg font-bold text-ink">기본 정보</h2>
        <ProspectForm
          values={{
            id: p.id, name: p.name, region: p.region ?? "", address: p.address ?? "", phone: p.phone ?? "", sourceUrl: p.sourceUrl ?? "",
            hasHomepage: p.hasHomepage, permissionGranted: p.permissionGranted, permissionDate: fmtDay(p.permissionDate), status: p.status, memo: p.memo ?? "",
          }}
          category={category}
          presets={presets}
        />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-ink">AI 추천 점검 미리보기</h2>
        {!p.categoryKey || !view ? (
          <p className="card text-sm text-sub">업종을 선택해 저장하면 점검 자료를 볼 수 있습니다.</p>
        ) : (
          <div className="grid grid-cols-1 gap-6 rounded-[20px] bg-brand-soft p-5 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 font-bold text-ink">AI가 추천하는 {view.name} 상위 3곳</h3>
              <Podium rows={view.top3} />
              <SourceNote weekStart={view.weekStart} national className="mt-2" />
              {view.source === "leaders" && (
                <form action={adminFetchCategory} className="mt-3">
                  <input type="hidden" name="key" value={p.categoryKey} />
                  <input type="hidden" name="back" value={back} />
                  <p className="mb-2 text-xs text-sub">이 업종은 아직 주간 캐시(질문·참고 사이트)가 없습니다.</p>
                  <button type="submit" className="btn btn-ghost btn-sm">업종 자료 수집 (GenRank 최대 4회 호출)</button>
                </form>
              )}
            </div>
            <div>
              <h3 className="mb-2 font-bold text-ink">그리고 사장님 가게는</h3>
              <MyShopStatus name={p.name} categoryName={view.name} stage={diagnosis ? 2 : 1} detail={detail}>
                <form action={adminRunDiagnosis} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="prospectId" value={p.id} />
                  <button type="submit" className="btn btn-ghost btn-sm">{diagnosis ? "업체 다시 조회" : "업체 조회"} (7일 캐시 우선, 최대 2회 호출)</button>
                  {diagnosis && <span className="text-xs text-sub">최근 조회 {fmtDate(diagnosis.createdAt)}</span>}
                </form>
              </MyShopStatus>
              {diagnosis && <SourceNote weekStart={diagnosis.weekStart ?? view.weekStart} className="mt-2" />}
            </div>
          </div>
        )}
      </section>

      <section id="draft">
        <h2 className="mb-3 text-lg font-bold text-ink">시안</h2>
        {p.business ? (
          <div className="card space-y-3">
            <p className="text-sm text-ink">
              상태: <b>{BUSINESS_STATUS[p.business.status]}</b> · 열람 {p.business.viewCount}회
              {p.business.firstViewedAt ? ` (첫 열람 ${fmtDate(p.business.firstViewedAt)})` : " (아직 열람 전)"}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/admin/drafts/${p.business.id}`} className="btn btn-primary btn-sm">시안 수정·관리</Link>
              {p.business.status !== "deleted" && (
                <>
                  <a href={`/draft/${p.business.slug}`} target="_blank" className="btn btn-ghost btn-sm">미리보기</a>
                  <CopyLink path={`/draft/${p.business.slug}`} disabled={!p.permissionGranted} disabledReason="허락을 기록한 뒤에 링크를 전달할 수 있습니다." />
                </>
              )}
            </div>
          </div>
        ) : (
          <DraftEditor
            mode="admin-create"
            initial={{ ...emptyDraft(p.name), categoryKey: p.categoryKey, region: p.region, address: p.address ?? "", phone: p.phone ?? "", sourceUrl: p.sourceUrl }}
            initialCategory={category}
            categoryPresets={presets}
            faqCandidates={candidates}
            token=""
            save={adminSaveDraft.bind(null, { prospectId: p.id })}
          />
        )}
      </section>
    </div>
  );
}
