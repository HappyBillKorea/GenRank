import { statusLabel, type AiStatus } from "@/lib/dangol-core";

/**
 * AI 인식 상태 표시: "AI가 아는 집 / AI가 아직 모르는 집 / 아직 확인 전인 집".
 * 색만으로 구분하지 않도록 늘 글자로 적는다. 모르는 집은 "아직 없음"과 같은 회색 점선으로 둔다(빨간색을 쓰지 않는다).
 */
export function AiBadge({ status, className = "" }: { status: AiStatus; className?: string }) {
  return (
    <span
      data-ai={status}
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${status === "known" ? "bg-brand-soft text-brand-dark" : "border border-dashed border-mute bg-white text-sub"} ${className}`}
    >
      {statusLabel({ status })}
    </span>
  );
}
