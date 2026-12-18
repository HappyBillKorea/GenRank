import { CircleDashed, Crown, Store } from "lucide-react";

export type MineCard = {
  name: string;
  /** unknown: 아직 확인 전 / absent: AI 답변에 없음 / found: 순위 확인됨 */
  state: "unknown" | "absent" | "found";
  /** found 일 때 뱃지에 넣을 값 (예: "12위") */
  badge?: string;
  caption?: string;
};

const CAPTION: Record<MineCard["state"], string> = {
  unknown: "아직 확인 전이에요",
  absent: "아직 AI 답변에 없어요",
  found: "",
};

/** 내 가게 카드. "아직 없음"은 회색 점선으로 표현한다. */
export function MineRow({ mine, children }: { mine: MineCard; children?: React.ReactNode }) {
  const found = mine.state === "found";
  return (
    <div className={`rounded-[20px] p-4 ${found ? "border-2 border-brand bg-white shadow-card" : "border-2 border-dashed border-mute bg-white/60"}`}>
      <div className="flex items-center gap-3">
        <span
          className={`flex h-12 min-w-12 shrink-0 items-center justify-center rounded-full px-2 text-lg font-extrabold ${
            found ? "bg-brand text-white" : "border-2 border-dashed border-mute text-sub"
          }`}
        >
          {found ? mine.badge : mine.state === "absent" ? <CircleDashed size={22} aria-hidden /> : "?"}
        </span>
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-snug text-ink">{mine.name}</p>
          <p className={`text-sm font-semibold ${found ? "text-brand" : "text-sub"}`}>{mine.caption ?? CAPTION[mine.state]}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

/**
 * 경쟁 가게 실명 순위. 화면의 주인공이다.
 * 1위는 가장 큰 카드, 2·3위는 그 아래 나란히(시상대), 4위부터는 작은 줄로 보여준다.
 */
export function Podium({
  rows,
  mine,
  animated = false,
  emptyHint,
}: {
  rows: { rank: number; name: string }[];
  mine?: MineCard;
  animated?: boolean;
  /** 순위 자료가 없을 때 안내 문구 아래에 덧붙일 한 줄 */
  emptyHint?: string;
}) {
  if (rows.length === 0)
    return (
      <div className="flex items-center gap-3 rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-5 text-sub">
        <Store size={28} className="shrink-0 text-brand" aria-hidden />
        <div>
          <p className="text-base font-bold text-ink">순위 자료를 준비하고 있어요.</p>
          {emptyHint && <p className="mt-0.5 text-sm">{emptyHint}</p>}
        </div>
      </div>
    );
  const [first, ...rest] = rows;
  const sides = rest.slice(0, 2);
  const others = rest.slice(2);
  const rise = (i: number) => (animated ? { className: "animate-rise", style: { animationDelay: `${i * 90}ms` } } : { className: "" });

  return (
    <ol className="space-y-2.5">
      <li {...rise(0)}>
        <div className="flex items-center gap-4 rounded-[20px] bg-white p-5 shadow-card ring-2 ring-point/25">
          <span className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full bg-point text-white">
            <Crown size={18} strokeWidth={2.4} aria-hidden />
            <span className="text-xl font-extrabold leading-none">{first.rank}위</span>
          </span>
          <p className="min-w-0 text-[22px] font-extrabold leading-snug text-ink">{first.name}</p>
        </div>
      </li>
      {sides.length > 0 && (
        <li {...rise(1)}>
          <ol className="grid grid-cols-2 gap-2.5">
            {sides.map((r) => (
              <li key={`${r.rank}-${r.name}`} className="flex items-center gap-2.5 rounded-[20px] bg-white p-4 shadow-card">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-point-soft text-base font-extrabold text-point-dark">{r.rank}위</span>
                <p className="min-w-0 text-base font-bold leading-snug text-ink">{r.name}</p>
              </li>
            ))}
          </ol>
        </li>
      )}
      {others.map((r) => (
        <li key={`${r.rank}-${r.name}`} className="flex items-center gap-3 rounded-2xl bg-white/70 px-4 py-2.5">
          <span className="w-10 shrink-0 text-center text-sm font-bold text-sub">{r.rank}위</span>
          <p className="text-base font-semibold text-ink">{r.name}</p>
        </li>
      ))}
      {mine && (
        <li {...rise(2)}>
          <MineRow mine={mine} />
        </li>
      )}
    </ol>
  );
}
