import Link from "next/link";
import { ArrowRight, Store } from "lucide-react";
import { OWNER_HREF } from "@/lib/dangol-core";

/**
 * 사장님 진입 카드. 메인(단골집 지도) 맨 아래에 둔다.
 * 사장님용 가게 확인의 첫 문장(셀링포인트)을 그대로 살린다. 화면의 주 버튼(아래 고정)은 단골집 조회이므로 여기는 보조 버튼이다.
 */
export function OwnerEntryCard() {
  return (
    <section id="owner" className="mt-10 scroll-mt-4 rounded-[20px] bg-white p-5 shadow-card" aria-labelledby="owner-title" data-owner-entry>
      <p className="flex items-center gap-2 text-[17px] font-extrabold text-brand">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-brand-soft">
          <Store size={20} aria-hidden />
        </span>
        가게 사장님이신가요?
      </p>
      <h2 id="owner-title" className="mt-3 text-[22px] font-extrabold leading-[1.35] tracking-tight text-ink">
        AI에게 추천을 물으면, 사장님 가게 대신 <span className="text-point">다른 가게 이름</span>이 나옵니다.
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-sub">ChatGPT가 추천하는 가게들 사이에 사장님 가게가 있는지, 무료로 확인해 보세요.</p>
      <Link href={OWNER_HREF} className="btn btn-secondary mt-4 w-full" data-owner-start>
        내 가게 무료로 확인하기
        <ArrowRight size={19} aria-hidden />
      </Link>
    </section>
  );
}
