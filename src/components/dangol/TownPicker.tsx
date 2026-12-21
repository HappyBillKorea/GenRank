"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import type { RegionChoice } from "@/lib/regions";

/**
 * 동네 고르기(시/도 → 시/군/구). 고르면 그 동네의 동 타일 지도를 보여 준다.
 * href: 고른 시·군·구로 갈 주소. "{code}" 자리에 시·군·구 코드를 넣는다.
 *   메인에서는 같은 화면의 지도만 바뀌고("/?g={code}#map"), 큰 지도에서는 동네 페이지로 간다("/dangol/map?r={code}").
 */
export function TownPicker({ regions, current, sido: sidoHint = null, href, keepScroll = false }: {
  regions: RegionChoice[];
  /** 지금 보고 있는 시·군·구 */
  current: string | null;
  /** 시·도까지만 골라 둔 경우(시·도 지도를 보는 중) */
  sido?: string | null;
  href: string;
  keepScroll?: boolean;
}) {
  const router = useRouter();
  const from = current ? current.slice(0, 2) : (sidoHint ?? "");
  const [sido, setSido] = useState(from);
  // 다른 동네 버튼이나 지도에서 범위가 바뀌면 선택 상자도 따라간다
  const [applied, setApplied] = useState(from);
  if (applied !== from) {
    setApplied(from);
    setSido(from);
  }
  const sidos = useMemo(() => regions.filter((r) => r.parent === null), [regions]);
  const sggs = useMemo(() => regions.filter((r) => r.parent === sido), [regions, sido]);
  const go = (code: string) => {
    if (code) router.push(href.replace("{code}", code), { scroll: !keepScroll });
  };
  const pickSido = (code: string) => {
    setSido(code);
    // 시군구가 하나뿐인 곳(세종)은 바로 보여 준다
    const only = regions.filter((r) => r.parent === code);
    if (only.length === 1) go(only[0].code);
  };
  const cls = "input pr-9";

  return (
    <div className="grid grid-cols-2 gap-2" data-town-picker>
      <div className="relative">
        <select className={cls} value={sido} onChange={(e) => pickSido(e.target.value)} aria-label="동네 고르기 (시/도)">
          <option value="">시/도</option>
          {sidos.map((r) => (
            <option key={r.code} value={r.code}>
              {r.name}
            </option>
          ))}
        </select>
        <ChevronDown size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sub" aria-hidden />
      </div>
      <div className="relative">
        <select className={cls} value={current && current.slice(0, 2) === sido ? current : ""} onChange={(e) => go(e.target.value)} disabled={sggs.length === 0} aria-label="동네 고르기 (시/군/구)">
          <option value="">시/군/구</option>
          {sggs.map((r) => (
            <option key={r.code} value={r.code}>
              {r.name}
            </option>
          ))}
        </select>
        <ChevronDown size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sub" aria-hidden />
      </div>
    </div>
  );
}
