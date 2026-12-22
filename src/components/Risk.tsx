import { CircleAlert, ShieldCheck, TriangleAlert, CircleHelp } from "lucide-react";
import { GRADE_LABEL } from "@/lib/sim/risk";
import type { Grade } from "@/lib/sim/types";

const tone: Record<Grade, string> = {
  high: "bg-accent text-white border-accent",
  mid: "bg-accent-soft text-accent-strong border-accent-soft",
  low: "bg-card text-ink border-ink",
  none: "bg-card text-sub border-dashed border-faint",
};
const icon = { high: TriangleAlert, mid: CircleAlert, low: ShieldCheck, none: CircleHelp };

/** 후회 위험 등급 표시: 색 + 아이콘 + 낱말 */
export function GradeChip({ grade, className = "" }: { grade: Grade; className?: string }) {
  const Icon = icon[grade];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[13px] font-bold whitespace-nowrap ${tone[grade]} ${className}`}>
      <Icon size={15} aria-hidden strokeWidth={2.4} />
      {grade === "none" ? GRADE_LABEL.none : `후회 위험 ${GRADE_LABEL[grade]}`}
    </span>
  );
}

const fill: Record<Grade, string> = { high: "bg-accent", mid: "bg-accent-mid", low: "bg-faint", none: "bg-transparent" };

/** 0~100 위험 막대. 35·60 에 등급 경계 눈금 */
export function Meter({ score, grade }: { score: number | null; grade: Grade }) {
  return (
    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-line/70" role="img" aria-label={score == null ? "점수 없음" : `후회 위험도 ${score}점`}>
      <div className={`h-full rounded-full transition-[width] duration-500 ${fill[grade]}`} style={{ width: `${score ?? 0}%` }} />
      <span className="absolute inset-y-0 left-[35%] w-px bg-paper" aria-hidden />
      <span className="absolute inset-y-0 left-[60%] w-px bg-paper" aria-hidden />
    </div>
  );
}
