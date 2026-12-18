export function Notice({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <p role="status" className="mb-4 rounded-xl bg-brand-soft px-4 py-3 text-sm font-medium text-brand-dark">
      {text}
    </p>
  );
}

export const fmtDate = (d: Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(d) : "-";
export const fmtDay = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");
