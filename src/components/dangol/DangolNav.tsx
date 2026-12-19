import Link from "next/link";
import { Heart, Map, Users } from "lucide-react";

const TABS = [
  { key: "find", href: "/", label: "내 단골집", Icon: Heart },
  { key: "people", href: "/dangol/people", label: "다른 사람들", Icon: Users },
  { key: "map", href: "/dangol/map", label: "단골집 지도", Icon: Map },
] as const;

/** 단골집 지도의 세 화면을 오가는 탭 (메인 / 다른 사람들 단골집 / 큰 지도). 메인에서는 쓰지 않는다. */
export function DangolNav({ current }: { current: (typeof TABS)[number]["key"] | null }) {
  return (
    <nav aria-label="단골집 지도 메뉴" className="mx-auto w-full max-w-xl px-5 pt-1">
      <ul className="grid grid-cols-3 gap-1 rounded-2xl bg-white p-1 shadow-card">
        {TABS.map((t) => (
          <li key={t.key}>
            <Link
              href={t.href}
              aria-current={current === t.key ? "page" : undefined}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-1 text-sm font-bold ${current === t.key ? "bg-brand text-white" : "text-sub hover:text-brand"}`}
            >
              <t.Icon size={16} aria-hidden />
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
