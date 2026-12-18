import Link from "next/link";
import { setApplicationStatus, setLeadStatus } from "@/app/admin/actions";
import { LEAD_STATUS, LEAD_TYPE } from "@/config/labels";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/components/admin/Notice";
import { AutoSubmitSelect } from "@/components/admin/ui";

const Th = ({ cols }: { cols: string[] }) => (
  <thead className="border-b border-line bg-canvas text-xs text-sub">
    <tr>
      {cols.map((h) => (
        <th key={h} className="px-3 py-2 font-semibold">{h}</th>
      ))}
    </tr>
  </thead>
);

// B3. 신청·리드 관리
export default async function LeadsPage() {
  await requireAdmin();
  const [applications, leads] = await Promise.all([
    prisma.application.findMany({ orderBy: { createdAt: "desc" }, take: 300, include: { business: true } }),
    prisma.lead.findMany({ where: { type: { in: ["diagnosis_detail", "draft"] } }, orderBy: { createdAt: "desc" }, take: 500 }),
  ]);
  const cats = await prisma.category.findMany({ where: { key: { in: leads.map((l) => l.categoryKey).filter((k): k is string => !!k) } } });
  const catName = new Map(cats.map((c) => [c.key, c.nameKo]));
  const draftSlugs = leads.filter((l) => l.type === "draft" && l.refId).map((l) => l.refId!);
  const businesses = await prisma.business.findMany({ where: { slug: { in: draftSlugs } }, select: { id: true, slug: true, status: true } });
  const bySlug = new Map(businesses.map((b) => [b.slug, b]));

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-xl font-bold text-ink">제작 신청</h1>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[760px] text-left text-sm">
            <Th cols={["신청자", "연락처", "상호", "상태", "시안", "신청일"]} />
            <tbody className="divide-y divide-line">
              {applications.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-sub">아직 제작 신청이 없습니다.</td>
                </tr>
              )}
              {applications.map((a) => (
                <tr key={a.id}>
                  <td className="px-3 py-2.5 font-semibold text-ink">{a.applicantName}</td>
                  <td className="px-3 py-2.5">{a.contact}</td>
                  <td className="px-3 py-2.5">{a.business.name}</td>
                  <td className="px-3 py-2.5">
                    <form action={setApplicationStatus}>
                      <input type="hidden" name="id" value={a.id} />
                      <AutoSubmitSelect name="status" value={a.status} options={LEAD_STATUS} label="제작 신청 상태" />
                    </form>
                  </td>
                  <td className="px-3 py-2.5">
                    <Link href={`/admin/drafts/${a.business.id}`} className="text-brand underline">관리</Link>
                    {a.business.status !== "deleted" && (
                      <a href={a.business.status === "published" ? `/site/${a.business.slug}` : `/draft/${a.business.slug}`} target="_blank" className="ml-3 text-brand underline">미리보기</a>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-sub">{fmtDate(a.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-sub">‘계약’으로 바꾼 신청은 전환·운영 화면에서 실제 홈페이지로 전환할 수 있습니다.</p>
      </section>

      <section>
        <h2 className="text-xl font-bold text-ink">셀프서비스 리드</h2>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[820px] text-left text-sm">
            <Th cols={["유형", "이름", "연락처", "상호 · 업종", "상태", "바로가기", "접수일"]} />
            <tbody className="divide-y divide-line">
              {leads.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sub">아직 접수된 리드가 없습니다.</td>
                </tr>
              )}
              {leads.map((l) => {
                const b = l.type === "draft" && l.refId ? bySlug.get(l.refId) : null;
                return (
                  <tr key={l.id}>
                    <td className="px-3 py-2.5">{LEAD_TYPE[l.type] ?? l.type}</td>
                    <td className="px-3 py-2.5">{l.name ?? "-"}</td>
                    <td className="px-3 py-2.5 font-semibold text-ink">{l.contact}</td>
                    <td className="px-3 py-2.5">
                      {l.businessName}
                      <div className="text-xs text-sub">{l.categoryKey ? catName.get(l.categoryKey) : ""}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <form action={setLeadStatus}>
                        <input type="hidden" name="id" value={l.id} />
                        <AutoSubmitSelect name="status" value={l.status} options={LEAD_STATUS} label="리드 상태" />
                      </form>
                    </td>
                    <td className="px-3 py-2.5">
                      {l.type === "diagnosis_detail" && l.refId && <a href={`/diagnosis/${l.refId}`} target="_blank" className="text-brand underline">확인 결과</a>}
                      {b && (
                        <>
                          <Link href={`/admin/drafts/${b.id}`} className="text-brand underline">관리</Link>
                          {b.status !== "deleted" && <a href={b.status === "published" ? `/site/${b.slug}` : `/draft/${b.slug}`} target="_blank" className="ml-3 text-brand underline">시안 미리보기</a>}
                        </>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-sub">{fmtDate(l.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
