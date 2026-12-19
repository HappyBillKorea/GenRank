import Link from "next/link";
import { addDangolProspect, setDangolHiddenAction } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/auth";
import { adminDangolList } from "@/lib/dangol";
import { statusLabel } from "@/lib/dangol-core";
import { Notice } from "@/components/admin/Notice";

// 단골집 관리: 방문자들이 찍은 단골집 목록. 저장된 자료만 읽는다(GenRank 호출 0건).
// - 기본 목록은 "단골 조회가 많은데 AI가 모르는 가게"다. 영업 대상을 찾는 데 쓴다.
// - 장난·광고성 항목은 숨긴다. 숨긴 항목은 피드·랭킹·지도·비교 카드에서 빠지고, 결과 화면과 공유 카드도 열리지 않는다.
export default async function AdminDangolPage({ searchParams }: { searchParams: Promise<{ view?: string; notice?: string }> }) {
  await requireAdmin();
  const { view, notice } = await searchParams;
  const all = view === "all";
  const rows = await adminDangolList({ targetsOnly: !all });
  const tab = (href: string, label: string, on: boolean) => (
    <Link href={href} className={`rounded-full border px-3 py-1 ${on ? "border-brand bg-brand-soft font-semibold text-brand" : "border-mute bg-white"}`}>
      {label}
    </Link>
  );

  return (
    <div className="space-y-5">
      <Notice text={notice} />
      <div>
        <h1 className="text-xl font-bold text-ink">단골집</h1>
        <p className="mt-1 text-sm text-sub">
          방문자들이 ‘단골집 지도’에서 찍은 가게입니다. 가게 이름·업종·동·조회 횟수만 저장하며, 누가 조회했는지는 저장하지 않습니다. 조회가 많은데 AI가 모르는 가게는 영업
          대상으로 살펴볼 만합니다.
        </p>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        {tab("/admin/dangol", "AI가 모르는 가게 (영업 대상 확인용)", !all)}
        {tab("/admin/dangol?view=all", "전체", all)}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[860px] text-left text-sm" data-admin-dangol>
          <thead className="border-b border-line bg-canvas text-xs text-sub">
            <tr>
              {["가게 이름", "업종", "동", "AI 인식 상태", "조회", "최근 조회", "공개", ""].map((h) => (
                <th key={h} className="px-3 py-2 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-sub">
                  {all ? "아직 찍힌 단골집이 없습니다." : "조건에 맞는 가게가 아직 없습니다."}
                </td>
              </tr>
            )}
            {rows.map((v) => (
              <tr key={v.id} className={v.hidden ? "bg-canvas text-sub" : ""} data-row={v.id} data-hidden={v.hidden ? "1" : "0"}>
                <td className="px-3 py-2.5 font-semibold text-ink">
                  {v.hidden ? v.name : <a href={`/dangol/shop/${v.id}`} target="_blank" className="hover:underline">{v.name}</a>}
                  {v.firstInDong && <span className="ml-1.5 rounded-full bg-brand-soft px-1.5 py-0.5 text-[11px] font-semibold text-brand-dark">동 첫 등록</span>}
                </td>
                <td className="px-3 py-2.5">{v.categoryName}</td>
                <td className="px-3 py-2.5">{v.regionName}</td>
                <td className="px-3 py-2.5">
                  {statusLabel(v)}
                  {v.rank != null ? ` · 전국 ${v.rank}위` : ""}
                </td>
                <td className="px-3 py-2.5 font-bold tabular-nums text-ink">{v.lookups}</td>
                <td className="px-3 py-2.5 whitespace-nowrap">{v.lastSeenAt.slice(0, 10)}</td>
                <td className="px-3 py-2.5">
                  <form action={setDangolHiddenAction}>
                    <input type="hidden" name="id" value={v.id} />
                    <input type="hidden" name="hidden" value={v.hidden ? "0" : "1"} />
                    <input type="hidden" name="back" value={all ? "/admin/dangol?view=all" : "/admin/dangol"} />
                    <button type="submit" className="btn btn-ghost btn-sm" data-hide-toggle>
                      {v.hidden ? "숨김 해제" : "숨기기"}
                    </button>
                  </form>
                </td>
                <td className="px-3 py-2.5">
                  {!v.hidden && (
                    <form action={addDangolProspect}>
                      <input type="hidden" name="id" value={v.id} />
                      <button type="submit" className="btn btn-secondary btn-sm whitespace-nowrap">영업 대상에 추가</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-sub">AI 인식 상태와 순위의 출처: GenRank.com (전국 기준 순위). 조회 횟수는 같은 기기가 24시간 안에 다시 조회한 것을 빼고 센 값입니다.</p>
    </div>
  );
}
