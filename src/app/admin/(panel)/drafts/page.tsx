import Link from "next/link";
import { BUSINESS_STATUS } from "@/config/labels";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Notice, fmtDate } from "@/components/admin/Notice";

// 시안 목록 (셀프서비스 + 영업용)
export default async function DraftsPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  await requireAdmin();
  const { notice } = await searchParams;
  const list = await prisma.business.findMany({ orderBy: { createdAt: "desc" }, take: 300, include: { prospects: { select: { id: true, permissionGranted: true } }, _count: { select: { applications: true } } } });
  return (
    <div className="space-y-4">
      <Notice text={notice} />
      <h1 className="text-xl font-bold text-ink">시안</h1>
      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-line bg-canvas text-xs text-sub">
            <tr>
              {["상호", "구분", "상태", "열람", "제작 신청", "만든 날"].map((h) => (
                <th key={h} className="px-3 py-2 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-sub">아직 만들어진 시안이 없습니다.</td>
              </tr>
            )}
            {list.map((b) => (
              <tr key={b.id}>
                <td className="px-3 py-2.5">
                  <Link href={`/admin/drafts/${b.id}`} className="font-semibold text-brand underline">{b.name}</Link>
                </td>
                <td className="px-3 py-2.5">{b.source === "admin" ? "영업용" : "셀프서비스"}</td>
                <td className="px-3 py-2.5">{BUSINESS_STATUS[b.status]}</td>
                <td className="px-3 py-2.5">{b.firstViewedAt ? `${b.viewCount}회 (첫 열람 ${fmtDate(b.firstViewedAt)})` : "미열람"}</td>
                <td className="px-3 py-2.5">{b._count.applications > 0 ? "신청함" : "-"}</td>
                <td className="px-3 py-2.5 text-sub">{fmtDate(b.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
