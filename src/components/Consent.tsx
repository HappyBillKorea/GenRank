/** 개인정보 수집·이용 동의 체크박스 (필수) */
export function Consent({
  purpose,
  items,
  checked,
  onChange,
}: {
  purpose: string;
  items: string;
  checked?: boolean;
  onChange?: (v: boolean) => void;
}) {
  const controlled = onChange !== undefined;
  return (
    <div className="rounded-2xl bg-canvas p-4 text-[13px] leading-relaxed text-sub">
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          name="consent"
          required
          className="h-6 w-6 shrink-0 rounded-md accent-[#17503c]"
          {...(controlled ? { checked: !!checked, onChange: (e) => onChange!(e.target.checked) } : {})}
        />
        <span className="text-[15px] font-bold text-ink">[필수] 개인정보 수집·이용에 동의합니다.</span>
      </label>
      <ul className="mt-1 space-y-0.5 pl-9">
        <li>수집 항목: {items}</li>
        <li>수집 목적: {purpose}</li>
        <li>보유 기간: 상담 종료 후 1년 또는 삭제 요청 시까지</li>
        <li>
          동의하지 않으실 수 있으며, 이 경우 신청이 접수되지 않습니다.{" "}
          <a href="/privacy" target="_blank" className="link">
            자세히 보기
          </a>
        </li>
      </ul>
    </div>
  );
}
