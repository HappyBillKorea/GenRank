import Link from "next/link";
import { moveDangolCategoryAction, setDangolHiddenAction } from "@/app/admin/actions";
import { FOOD_CATEGORIES } from "@/config/food";
import { requireAdmin } from "@/lib/auth";
import { adminDangolList, legacyShopCount } from "@/lib/dangol";
import { rankText, statusLabel } from "@/lib/dangol-core";
import { Notice } from "@/components/admin/Notice";

// 단골집 관리: 방문자들이 찍은 단골집 목록. 저장된 자료만 읽는다(GenRank 호출 0건).
// - 기본 목록은 "단골 조회가 많은데 AI가 모르는 음식점"이다.
// - 장난·광고성 항목은 숨긴다. 숨긴 항목은 피드·랭킹·지도·비교 카드에서 빠지고, 결과 화면과 공유 카드도 열리지 않는다.
// - 음식 카테고리(10가지)가 아닌 예전 단골집은 지우지 않고 공개 화면에서만 뺐다. 이 화면에서만 보인다("음식점이 아닌 기존 가게").
//   그중 음식점인 가게(예전 '식당' 카테고리 등)는 맞는 음식 카테고리를 골라 옮기면 공개 화면에 다시 나온다.
export default async function AdminDangolPage({ searchParams }: { searchParams: Promise<{ view?: string; notice?: string }> }) {
  await requireAdmin();
  const { view, notice } = await searchParams;
  const mode = view === "all" ? "all" : view === "legacy" ? "legacy" : "targets";
  const all = mode === "all";
  const [rows, legacy] = await Promise.all([adminDangolList(mode), legacyShopCount()]);
  const back = mode === "targets" ? "/admin/dangol" : `/admin/dangol?view=${mode}`;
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
          방문자들이 ‘단골집 지도’에서 찍은 가게입니다. 가게 이름·음식 종류·동·조회 횟수만 저장하며, 누가 조회했는지는 저장하지 않습니다. 장난이나 광고로 보이는 항목은 숨길
          수 있습니다.
        </p>
        <p className="mt-1 text-sm text-sub" data-legacy-count={legacy}>
          단골집 지도는 음식 카테고리 10가지만 다룹니다. 그 밖의 카테고리로 찍혀 있던 기존 단골집 <strong className="font-bold text-ink">{legacy}곳</strong>은 지우지 않고 공개 화면(피드·랭킹·지도·결과
          화면)에서만 뺐습니다. 이 화면에서만 볼 수 있습니다.
          {legacy > 0 && " 그중 음식점인 가게는 ‘음식점이 아닌 기존 가게’ 목록에서 맞는 음식 카테고리로 옮기면 공개 화면에 다시 나옵니다."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        {tab("/admin/dangol", "단골 조회가 많은데 AI가 모르는 음식점", mode === "targets")}
        {tab("/admin/dangol?view=all", "전체", all)}
        {tab("/admin/dangol?view=legacy", `음식점이 아닌 기존 가게 (${legacy})`, mode === "legacy")}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[760px] text-left text-sm" data-admin-dangol>
          <thead className="border-b border-line bg-canvas text-xs text-sub">
            <tr>
              {["가게 이름", "카테고리", "동", "AI 인식 상태", "조회", "최근 조회", "공개"].map((h) => (
                <th key={h} className="px-3 py-2 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-sub">
                  {all ? "아직 찍힌 단골집이 없습니다." : mode === "legacy" ? "음식 카테고리가 아닌 기존 단골집이 없습니다." : "조건에 맞는 가게가 아직 없습니다."}
                </td>
              </tr>
            )}
            {rows.map((v) => (
              <tr key={v.id} className={v.hidden || !v.food ? "bg-canvas text-sub" : ""} data-row={v.id} data-hidden={v.hidden ? "1" : "0"} data-food={v.food ? "1" : "0"}>
                <td className="px-3 py-2.5 font-semibold text-ink">
                  {v.hidden || !v.food ? v.name : <a href={`/dangol/shop/${v.id}`} target="_blank" className="hover:underline">{v.name}</a>}
                  {v.firstInDong && <span className="ml-1.5 rounded-full bg-brand-soft px-1.5 py-0.5 text-[11px] font-semibold text-brand-dark">동 첫 등록</span>}
                </td>
                <td className="px-3 py-2.5">
                  {v.categoryName}
                  {!v.food && <span className="ml-1.5 rounded-full border border-dashed border-mute px-1.5 py-0.5 text-[11px] font-semibold text-sub">음식 카테고리 아님</span>}
                </td>
                <td className="px-3 py-2.5">{v.regionName}</td>
                <td className="px-3 py-2.5">
                  {statusLabel(v)}
                  {v.rank != null ? ` · ${rankText(v)}` : ""}
                </td>
                <td className="px-3 py-2.5 font-bold tabular-nums text-ink">{v.lookups}</td>
                <td className="px-3 py-2.5 whitespace-nowrap">{v.lastSeenAt.slice(0, 10)}</td>
                <td className="px-3 py-2.5">
                  {v.food ? (
                    <form action={setDangolHiddenAction}>
                      <input type="hidden" name="id" value={v.id} />
                      <input type="hidden" name="hidden" value={v.hidden ? "0" : "1"} />
                      <input type="hidden" name="back" value={back} />
                      <button type="submit" className="btn btn-ghost btn-sm" data-hide-toggle>
                        {v.hidden ? "숨김 해제" : "숨기기"}
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-1.5">
                      <span className="block text-xs text-sub" data-legacy-hidden>공개 화면에서 뺌</span>
                      <form action={moveDangolCategoryAction} className="flex items-center gap-1.5" data-move-form>
                        <input type="hidden" name="id" value={v.id} />
                        <select name="category" required defaultValue="" className="h-9 rounded-xl border border-line bg-white px-2 text-sm text-ink focus:border-brand focus:outline-none" aria-label={`${v.name}을(를) 옮길 음식 카테고리`}>
                          <option value="" disabled>
                            음식 카테고리 고르기
                          </option>
                          {FOOD_CATEGORIES.map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <button type="submit" className="btn btn-ghost btn-sm whitespace-nowrap" data-move-submit>
                          옮기기
                        </button>
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-sub">
        AI 인식 상태와 순위의 출처: GenRank.com (전국 기준 순위. 순위 앞의 이름은 순위를 가져온 GenRank 카테고리입니다). 조회 횟수는 같은 기기가 24시간 안에 다시 조회한 것을 빼고 센 값입니다.
      </p>
    </div>
  );
}
