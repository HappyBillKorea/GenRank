import Link from "next/link";
import { DIFFERENCE, SERVICE_NAME } from "@/config/site";
import { genrankHome } from "@/lib/sim/links";

/** 영수증에 확인 표시를 한 모양. 서비스 표시로 쓴다. */
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden fill="none">
      <path d="M7 3h18v26l-3-2-3 2-3-2-3 2-3-2-3 2V3z" fill="#fffdf9" stroke="#23211d" strokeWidth="2" strokeLinejoin="round" />
      <path d="M11 10h10M11 14h7" stroke="#8e887e" strokeWidth="2" strokeLinecap="round" />
      <path d="m11.5 20 3 3 6-6.5" stroke="#a84b14" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <div className="wrap flex min-h-14 items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2 font-extrabold tracking-[-0.02em] whitespace-nowrap">
          <Mark size={24} />
          <span className="text-[15px] sm:text-[16px]">{SERVICE_NAME}</span>
        </Link>
        <nav className="flex items-center text-[13px] font-semibold whitespace-nowrap text-sub sm:gap-1 sm:text-[14px]">
          <Link href="/saved" className="rounded-lg px-2 py-2 hover:bg-card hover:text-ink sm:px-2.5">
            <span className="sm:hidden">저장</span>
            <span className="hidden sm:inline">저장한 검증</span>
          </Link>
          <Link href="/how" className="rounded-lg px-2 py-2 hover:bg-card hover:text-ink sm:px-2.5">
            계산 방식
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="wrap grid gap-3 py-8 text-[13px] leading-relaxed text-sub">
        <p className="font-semibold text-ink">
          출처: <a className="link" href={genrankHome} target="_blank" rel="noopener">GenRank.com</a>
        </p>
        <p>
          후보·순위·AI별 추천 기록·질문은 모두 GenRank.com API 로 받은 자료예요. 자료가 없는 곳은 지어내지 않고 “아직 측정 데이터가 없어요”라고 알려 드려요.
        </p>
        <p>
          {DIFFERENCE.first} {DIFFERENCE.second}
        </p>
        <p>
          <Link href="/how" className="link">
            후회 위험도 계산 방식
          </Link>
          {" · "}
          <Link href="/privacy" className="link">
            저장하는 정보
          </Link>
        </p>
      </div>
    </footer>
  );
}
