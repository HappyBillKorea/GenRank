import Link from "next/link";
import type { DangolView } from "@/lib/dangol-core";
import { AiBadge } from "@/components/dangol/AiBadge";

/**
 * 단골집 목록 한 벌. numbered: 순위 번호를 붙인다(단골 랭킹).
 * 순위 번호는 조회 횟수 순서일 뿐이고, AI 순위(전국 ○위)는 따로 적는다.
 */
export function ShopList({ shops, numbered = false }: { shops: DangolView[]; numbered?: boolean }) {
  return (
    <ol className="divide-y divide-line rounded-[20px] bg-white px-4 shadow-card" data-shop-list>
      {shops.map((v, i) => (
        <li key={v.id}>
          <Link href={`/dangol/shop/${v.id}`} className="flex items-center gap-3 py-3">
            {numbered && (
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-extrabold tabular-nums ${i < 3 ? "bg-brand text-white" : "bg-brand-soft text-brand-dark"}`} aria-label={`단골 ${i + 1}위`}>
                {i + 1}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[17px] font-extrabold text-ink">{v.name}</span>
              <span className="block truncate text-[13px] text-sub">
                {v.categoryName} · {v.regionName}
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-sub">
                <AiBadge status={v.status} />
                {v.rank != null && <span>전국 {v.rank}위</span>}
              </span>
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
