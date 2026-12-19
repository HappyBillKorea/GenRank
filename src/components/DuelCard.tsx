import { Check, X } from "lucide-react";
import type { DuelCell } from "@/lib/fun";
import { SourceNote } from "./SourceNote";

export type DuelSide = { homepage: DuelCell; info: DuelCell; answers: DuelCell };

const ROWS: { key: keyof DuelSide; label: string; hint: string }[] = [
  { key: "homepage", label: "홈페이지", hint: "공개 자료에 홈페이지 주소가 있는지" },
  { key: "info", label: "온라인 정보량", hint: "AI가 이 가게를 답할 때 참고한 사이트 수" },
  { key: "answers", label: "AI 답변 등장 횟수", hint: "최근 4주, AI에게 10번 물었을 때" },
];

/** 한 칸: 확인됨(체크) / 확인했지만 없음(엑스, 빨강은 쓰지 않는다) / 확인 안 됨(회색 점선) */
function Cell({ cell }: { cell: DuelCell }) {
  return (
    <div data-mark={cell.mark} className={`flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-center ${cell.mark === "unknown" ? "border-2 border-dashed border-mute" : "bg-canvas"}`}>
      {cell.mark === "yes" ? (
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-white">
          <Check size={17} strokeWidth={3} aria-label="있음" />
        </span>
      ) : cell.mark === "no" ? (
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sub text-white">
          <X size={17} strokeWidth={3} aria-label="없음" />
        </span>
      ) : (
        <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-dashed border-mute text-sm font-extrabold text-sub" aria-hidden>
          ?
        </span>
      )}
      <span className={`text-sm font-bold leading-tight ${cell.mark === "unknown" ? "text-sub" : "text-ink"}`}>{cell.text}</span>
    </div>
  );
}

/**
 * "사장님 가게 vs 1위 가게" 대결 카드.
 * 두 가게의 칸은 모두 저장된 자료에서만 채운다. 자료가 없는 칸은 "확인 안 됨"으로 둔다.
 */
export function DuelCard({
  mineName, leaderName, mine, leader, weekStart, hint,
}: {
  mineName: string;
  leaderName: string;
  mine: DuelSide;
  leader: DuelSide;
  weekStart: string | null;
  /** 사장님 가게 칸이 비어 있을 때 덧붙이는 안내 */
  hint?: string;
}) {
  return (
    <div>
      <div className="card p-4">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
          <div className="min-w-0">
            <p className="text-xs font-bold text-brand">사장님 가게</p>
            <p className="text-base font-extrabold leading-snug text-ink">{mineName}</p>
          </div>
          <span className="rounded-full bg-point px-2.5 py-1 text-sm font-extrabold text-white" aria-hidden>
            VS
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-point-dark">전국 1위 가게</p>
            <p className="text-base font-extrabold leading-snug text-ink">{leaderName}</p>
          </div>
        </div>
        <dl>
          {ROWS.map((r) => (
            <div key={r.key} className="mt-3.5 border-t border-line pt-3" data-duel-row={r.key}>
              <dt className="text-center">
                <span className="block text-[15px] font-extrabold text-ink">{r.label}</span>
                <span className="block text-xs text-sub">{r.hint}</span>
              </dt>
              <dd className="mt-2 grid grid-cols-2 gap-2">
                <Cell cell={mine[r.key]} />
                <Cell cell={leader[r.key]} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {hint && <p className="mt-3 text-[15px] text-sub">{hint}</p>}
      <p className="mt-2 text-[13px] text-sub">‘확인 안 됨’은 공개 자료에서 확인하지 못했다는 뜻이에요. 없다는 뜻이 아니에요.</p>
      <SourceNote weekStart={weekStart} className="mt-1" />
    </div>
  );
}
