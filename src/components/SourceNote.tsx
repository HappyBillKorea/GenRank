import { SOURCE_LABEL } from "@/config/site";

/**
 * GenRank 수치를 보여주는 모든 곳에 붙이는 출처·기준 주차 표기.
 * 기준 주차는 GenRank 응답의 week_start(그 주가 시작하는 일요일)를 그대로 쓴다.
 */
export function SourceNote({ weekStart, national = false, className = "" }: { weekStart: string | null; national?: boolean; className?: string }) {
  return (
    <p className={`text-xs text-sub ${className}`}>
      출처: {SOURCE_LABEL} · {weekStart ? `기준 주차 ${weekStart} 주` : "기준 주차 최신 집계"}
      {national ? " · 전국 기준 순위" : ""}
    </p>
  );
}
