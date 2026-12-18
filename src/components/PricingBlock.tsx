import { ShieldCheck } from "lucide-react";
import { PRICING, won } from "@/config/site";

/** 가격: 총액을 가장 크게, 월 환산을 그 아래, 내역은 작게. */
export function PricingBlock() {
  const monthly = Math.round(PRICING.total / 24);
  return (
    <div className="card">
      <p className="text-sm font-bold text-sub">홈페이지 제작 + 2년 호스팅</p>
      <p className="mt-1 text-[40px] font-extrabold leading-tight tracking-tight text-ink">{won(PRICING.total)}</p>
      <p className="text-lg font-bold text-brand">한 달 {won(monthly)}꼴</p>
      <p className="mt-3 flex items-center gap-2 rounded-2xl bg-brand-soft px-4 py-3 text-sm font-bold text-brand-dark">
        <ShieldCheck size={18} className="shrink-0" aria-hidden />
        2년 동안 이 가격 그대로예요. 글·사진 수정은 무료입니다.
      </p>
      <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm text-sub">
        <div className="flex justify-between gap-4">
          <dt>AI 추천 점검</dt>
          <dd className="font-semibold text-ink">무료</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>홈페이지 제작비 (시안 수정·업그레이드 무료)</dt>
          <dd className="shrink-0 font-semibold text-ink">{won(PRICING.production)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>호스팅 2년</dt>
          <dd className="font-semibold text-ink">{won(PRICING.hosting2y)}</dd>
        </div>
      </dl>
      <ul className="mt-3 space-y-0.5 text-xs text-sub">
        <li>· VAT 별도, 도메인 구입비 별도</li>
        <li>· 텍스트 수정, 이미지 추가·삭제 무료 / 기능 개발은 유료</li>
      </ul>
    </div>
  );
}
