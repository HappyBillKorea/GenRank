import { SOURCE_LABEL } from "@/config/site";

/** GenRank 수치를 보여주는 모든 곳에 붙이는 출처·기준 주차 표기 */
export function SourceNote({ weekStart, national = false, className = "" }: { weekStart: string | null; national?: boolean; className?: string }) {
  return (
    <p className={`text-xs text-sub ${className}`}>
      출처: {SOURCE_LABEL} · {weekStart ? `${weekStart} 주 기준` : "최신 집계 기준"}
      {national ? " · 전국 기준 순위" : ""}
    </p>
  );
}
