import Link from "next/link";
import { aiRankLabel, rankText, type DangolView } from "@/lib/dangol-core";
import { AiBadge } from "@/components/dangol/AiBadge";

/**
 * 단골집 목록 한 벌.
 * numbered: 단골 순위 번호를 붙이고(찍힌 횟수 순서), 그 옆에 AI 쪽 순위를 나란히 적어 비교한다.
 * 단골 순위는 찍힌 횟수 순서일 뿐이고, AI 순위는 GenRank 자료에서 확인된 경우에만 숫자로 적는다.
 * 순위에는 어느 GenRank 카테고리의 순위인지 함께 적는다("한식당 전국 2위").
 */
export function ShopList({ shops, numbered = false }: { shops: DangolView[]; numbered?: boolean }) {
  return (
    <ol className="divide-y divide-line rounded-[20px] bg-white px-4 shadow-card" data-shop-list>
      {shops.map((v, i) => (
        <li key={v.id} data-shop={v.id}>
          <Link href={`/dangol/shop/${v.id}`} className="flex items-center gap-3 py-3">
            {numbered && (
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-extrabold tabular-nums ${i < 3 ? "bg-brand text-white" : "bg-brand-soft text-brand-dark"}`} aria-hidden>
                {i + 1}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[17px] font-extrabold text-ink">{v.name}</span>
              <span className="block truncate text-[13px] text-sub">
                {v.categoryName} · {v.regionName}
              </span>
              {numbered ? (
                <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-bold" data-compare>
                  <span className="rounded-full bg-brand-soft px-2 py-0.5 text-brand-dark">단골 {i + 1}위</span>
                  <span className={`rounded-full px-2 py-0.5 ${v.rank != null ? "bg-point-soft text-point-dark" : "border border-dashed border-mute bg-white text-sub"}`} data-ai-rank={v.rank ?? ""}>
                    {aiRankLabel(v)}
                  </span>
                </span>
              ) : (
                <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-sub">
                  <AiBadge status={v.status} />
                  {v.rank != null ? <span>{rankText(v)}</span> : v.status === "known" && v.rankCategory ? <span>순위권 밖</span> : null}
                </span>
              )}
            </span>
            <span className="shrink-0 text-right text-[13px] font-bold text-brand-dark">
              <span className="block text-xl leading-none tabular-nums">{v.lookups}</span>번 찍힘
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
