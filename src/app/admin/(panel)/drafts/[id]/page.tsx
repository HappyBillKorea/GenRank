import Link from "next/link";
import { notFound } from "next/navigation";
import { adminSaveDraft, setBusinessSlug, setBusinessStatus } from "@/app/admin/actions";
import { BUSINESS_STATUS } from "@/config/labels";
import { requireAdmin } from "@/lib/auth";
import { faqCandidates, getCategoryOption, searchCategoryOptions } from "@/lib/categories";
import { prisma } from "@/lib/db";
import { toDraftContent } from "@/lib/drafts";
import { DraftEditor } from "@/components/DraftEditor";
import { Notice, fmtDate } from "@/components/admin/Notice";
import { ConfirmButton, CopyLink } from "@/components/admin/ui";

// B2. 시안 수정 · 링크 · 열람 확인 · 삭제(비공개) / B4. 홈페이지 전환
export default async function DraftAdminPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { notice } = await searchParams;
  const b = await prisma.business.findUnique({
    where: { id },
    include: { faqItems: { orderBy: { sortOrder: "asc" } }, prospects: true, applications: { orderBy: { createdAt: "desc" } } },
  });
  if (!b) notFound();
  const [category, presets, candidates] = await Promise.all([
    b.categoryKey ? getCategoryOption(b.categoryKey) : null,
    searchCategoryOptions(""),
    b.categoryKey ? faqCandidates(b.categoryKey) : [],
  ]);
  const prospect = b.prospects[0] ?? null;
  const canShare = !prospect || prospect.permissionGranted;
  const path = b.status === "published" ? `/site/${b.slug}` : `/draft/${b.slug}`;
  const answered = b.faqItems.filter((f) => f.answer.trim()).length;

  return (
    <div className="space-y-6">
      <Notice text={notice} />
      <h1 className="text-xl font-bold text-ink">
        <Link href="/admin/drafts" className="text-sub hover:underline">시안</Link> › {b.name}
      </h1>

      <section className="card space-y-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink">
          <span>상태: <b>{BUSINESS_STATUS[b.status]}</b></span>
          <span>구분: {b.source === "admin" ? "영업용" : "셀프서비스"}</span>
          <span>
            열람: <b>{b.viewCount}회</b>
            {b.firstViewedAt ? ` · 첫 열람 ${fmtDate(b.firstViewedAt)}` : " · 아직 열람 전"}
          </span>
          {prospect && (
            <span>
              영업 대상: <Link href={`/admin/prospects/${prospect.id}`} className="text-brand underline">{prospect.name}</Link>
              {prospect.permissionGranted ? " (허락받음)" : " (미허락)"}
            </span>
          )}
          {b.applications.length > 0 && <span className="font-semibold text-brand">제작 신청 {b.applications.length}건</span>}
        </div>

        {b.status !== "deleted" && (
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-lg bg-canvas px-2 py-1 text-sm">{path}</code>
            <a href={path} target="_blank" className="btn btn-ghost btn-sm">미리보기</a>
            <CopyLink path={path} disabled={!canShare} disabledReason="영업 대상의 허락을 기록한 뒤에 링크를 전달할 수 있습니다." />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          {b.status === "draft" && (
            <form action={setBusinessStatus}>
              <input type="hidden" name="id" value={b.id} />
              <input type="hidden" name="status" value="published" />
              <ConfirmButton message={`실제 홈페이지로 전환합니다.\n점검·가격·신청 블록이 빠지고, 답변이 있는 FAQ ${answered}개가 정식 반영되며, 검색 노출 차단(noindex)이 해제됩니다.`} className="btn btn-primary btn-sm">
                홈페이지로 전환
              </ConfirmButton>
            </form>
          )}
          {b.status !== "draft" && (
            <form action={setBusinessStatus}>
              <input type="hidden" name="id" value={b.id} />
              <input type="hidden" name="status" value="draft" />
              <button type="submit" className="btn btn-ghost btn-sm">{b.status === "deleted" ? "시안으로 복구" : "시안으로 되돌리기"}</button>
            </form>
          )}
          {b.status !== "deleted" && (
            <form action={setBusinessStatus}>
              <input type="hidden" name="id" value={b.id} />
              <input type="hidden" name="status" value="deleted" />
              <ConfirmButton message="시안을 비공개 처리합니다. 링크를 열어도 더 이상 보이지 않습니다." className="btn btn-ghost btn-sm text-point-dark">
                삭제(비공개) 처리
              </ConfirmButton>
            </form>
          )}
          <form action={setBusinessSlug} className="ml-auto flex items-center gap-2">
            <input type="hidden" name="id" value={b.id} />
            <label htmlFor="slug" className="text-sm text-sub">주소</label>
            <input id="slug" name="slug" defaultValue={b.slug} className="rounded-lg border border-mute px-2 py-1.5 text-sm" maxLength={50} />
            <button type="submit" className="btn btn-ghost btn-sm">변경</button>
          </form>
        </div>
        {b.status === "draft" && (
          <p className="text-xs text-sub">
            전환 시: 점검·가격·제작 신청 블록 제거, 답변이 있는 FAQ만 정식 FAQ 섹션으로 반영(현재 {answered}/{b.faqItems.length}개), 검색 노출 허용.
          </p>
        )}
      </section>

      <DraftEditor
        key={b.id}
        mode="admin-edit"
        initial={toDraftContent(b)}
        initialCategory={category}
        categoryPresets={presets}
        faqCandidates={candidates}
        token=""
        save={adminSaveDraft.bind(null, { businessId: b.id })}
      />
    </div>
  );
}
