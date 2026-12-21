import Link from "next/link";
import { FOOD_CATEGORIES } from "@/config/food";
import { CHIP_ROW, chipClass } from "@/components/dangol/chips";

/**
 * 지도의 음식 종류 고르기: "전체" + 음식 10가지. 고르면 지도가 그 음식의 단골집만 센다.
 * 주소가 바뀌는 고르기라 링크로 둔다(공유한 주소를 열어도 같은 지도가 보인다).
 * hrefOf: 그 종류를 골랐을 때의 주소(null = 전체). counts: 종류마다 찍힌 단골집 수(없는 종류는 회색 점선).
 * keepScroll: 같은 화면 안에서 지도만 바뀔 때 화면 위치를 그대로 둔다(메인).
 */
export function FoodFilter({ current, hrefOf, counts, keepScroll = false }: {
  current: string | null;
  hrefOf: (categoryKey: string | null) => string;
  counts: Record<string, number>;
  keepScroll?: boolean;
}) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const items = [{ key: null as string | null, label: "전체", has: total > 0 }, ...FOOD_CATEGORIES.map((c) => ({ key: c.key as string | null, label: c.name, has: (counts[c.key] ?? 0) > 0 }))];
  return (
    <nav aria-label="지도에 보여 줄 음식 종류" data-food-filter={current ?? "all"}>
      <ul className={CHIP_ROW}>
        {items.map((it) => (
          <li key={it.key ?? "all"}>
            <Link href={hrefOf(it.key)} scroll={!keepScroll} aria-current={it.key === current ? "true" : undefined} className={chipClass(it.key === current, it.has)} data-filter={it.key ?? "all"} data-filter-has={it.has ? "1" : "0"}>
              {it.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
