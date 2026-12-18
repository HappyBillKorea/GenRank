import Link from "next/link";
import { setProspectStatus } from "@/app/admin/actions";
import { PROSPECT_STATUS } from "@/config/labels";
import { requireAdmin } from "@/lib/auth";
import { searchCategoryOptions } from "@/lib/categories";
import { prisma } from "@/lib/db";
import { Notice, fmtDay } from "@/components/admin/Notice";
import { ProspectForm } from "@/components/admin/ProspectForm";
import { AutoSubmitSelect, CopyLink } from "@/components/admin/ui";

// B1. 영업 대상 관리
export default async function ProspectsPage({ searchParams }: { searchParams: Promise<{ status?: string; notice?: string }> }) {
  await requireAdmin();
  const { status, notice } = await searchParams;
  const [prospects, presets, counts] = await Promise.all([
    prisma.prospect.findMany({ where: status && status in PROSPECT_STATUS ? { status } : {}, orderBy: { createdAt: "desc" }, include: { business: true } }),
    searchCategoryOptions(""),
    prisma.prospect.groupBy({ by: ["status"], _count: true }),
  ]);
  const cats = await prisma.category.findMany({ where: { key: { in: prospects.map((p) => p.categoryKey).filter((k): k is string => !!k) } } });
  const catName = new Map(cats.map((c) => [c.key, c.nameKo]));
  const countOf = new Map(counts.map((c) => [c.status, c._count]));

  return (
    <div className="space-y-6">
      <Notice text={notice} />
      <div>
        <h1 className="text-xl font-bold text-ink">영업 대상</h1>
        <p className="mt-1 text-sm text-sub">
          시안 링크는 허락을 받은 대상에게만 직접 전달합니다. 이 도구에는 대량 메일·문자 발송 기능이 없으며, 링크 복사와 상태 기록만 제공합니다.
        </p>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <Link href="/admin" className={`rounded-full border px-3 py-1 ${!status ? "border-brand bg-brand-soft font-semibold text-brand" : "border-mute bg-white"}`}>
          전체
        </Link>
        {Object.entries(PROSPECT_STATUS).map(([k, v]) => (
          <Link key={k} href={`/admin?status=${k}`} className={`rounded-full border px-3 py-1 ${status === k ? "border-brand bg-brand-soft font-semibold text-brand" : "border-mute bg-white"}`}>
            {v} {countOf.get(k) ?? 0}
          </Link>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="border-b border-line bg-canvas text-xs text-sub">
            <tr>
              {["상호", "업종 · 지역", "주소 · 연락처", "링크", "홈페이지", "허락", "상태", "시안", "메모"].map((h) => (
                <th key={h} className="px-3 py-2 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {prospects.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-sub">등록된 영업 대상이 없습니다. 아래에서 등록해 주세요.</td>
              </tr>
            )}
            {prospects.map((p) => (
              <tr key={p.id} className="align-top">
                <td className="px-3 py-2.5">
                  <Link href={`/admin/prospects/${p.id}`} className="font-semibold text-brand underline">{p.name}</Link>
                </td>
                <td className="px-3 py-2.5 text-ink">
                  {(p.categoryKey && catName.get(p.categoryKey)) || "-"}
                  <div className="text-xs text-sub">{p.region}</div>
                </td>
                <td className="px-3 py-2.5 text-ink">
                  {p.address || "-"}
                  <div className="text-xs text-sub">{p.phone}</div>
                </td>
                <td className="max-w-40 truncate px-3 py-2.5">
                  {p.sourceUrl ? <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-brand underline">{p.sourceUrl.replace(/^https?:\/\//, "")}</a> : "-"}
                </td>
                <td className="px-3 py-2.5">{p.hasHomepage ? "있음" : "없음"}</td>
                <td className="px-3 py-2.5">
                  {p.permissionGranted ? <span className="font-semibold text-brand">허락 {fmtDay(p.permissionDate)}</span> : <span className="text-sub">미허락</span>}
                </td>
                <td className="px-3 py-2.5">
                  <form action={setProspectStatus}>
                    <input type="hidden" name="id" value={p.id} />
                    <AutoSubmitSelect name="status" value={p.status} options={PROSPECT_STATUS} label={`${p.name} 상태`} />
                  </form>
                </td>
                <td className="px-3 py-2.5">
                  {p.business ? (
                    <div className="space-y-1">
                      <div className="text-xs text-sub">
                        {p.business.status === "deleted" ? "비공개" : p.business.firstViewedAt ? `열람 ${p.business.viewCount}회` : "미열람"}
                      </div>
                      {p.business.status !== "deleted" && (
                        <CopyLink path={`/draft/${p.business.slug}`} disabled={!p.permissionGranted} disabledReason="허락 후 전달 가능" />
                      )}
                    </div>
                  ) : (
                    <Link href={`/admin/prospects/${p.id}#draft`} className="text-brand underline">만들기</Link>
                  )}
                </td>
                <td className="max-w-48 whitespace-pre-line px-3 py-2.5 text-xs text-sub">{p.memo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section>
        <h2 className="mb-3 text-lg font-bold text-ink">영업 대상 등록</h2>
        <ProspectForm
          values={{ name: "", region: "", address: "", phone: "", sourceUrl: "", hasHomepage: false, permissionGranted: false, permissionDate: "", status: "candidate", memo: "" }}
          category={null}
          presets={presets}
        />
      </section>
    </div>
  );
}
