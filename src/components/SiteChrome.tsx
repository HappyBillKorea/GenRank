import Link from "next/link";
import { Map as MapIcon } from "lucide-react";
import { MAIN_NAME, SITE, SOURCE_LABEL } from "@/config/site";

/** 머리말. 어느 화면에서든 단골집 지도 첫 화면으로 돌아간다. */
export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center px-5 pb-1 pt-4">
      <Link href="/" className="flex min-h-11 items-center gap-2 text-base font-extrabold text-brand">
        <MapIcon size={20} strokeWidth={2.2} aria-hidden />
        {MAIN_NAME}
      </Link>
    </header>
  );
}

/** 꼬리말. 하단 고정 CTA 가 있는 화면은 withCta 로 아래 여백을 확보한다. */
export function SiteFooter({ withCta = false }: { withCta?: boolean }) {
  return (
    <footer className={`mt-auto border-t border-line ${withCta ? "pb-28" : ""}`}>
      <div className="mx-auto max-w-5xl space-y-2 px-5 py-8 text-[13px] leading-relaxed text-sub">
        <p>
          AI 순위 자료 출처: {SOURCE_LABEL}. 이 서비스는 {SOURCE_LABEL}의 공개 자료를 활용하며, {SOURCE_LABEL}이 운영하거나 보증하는 서비스가 아닙니다.
        </p>
        <p>순위는 전국 기준이며, 측정 시점의 AI 답변을 모은 참고 자료입니다.</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          <Link href="/privacy" className="link">
            개인정보 처리 안내
          </Link>
          {SITE.contact ? <span>문의 {SITE.contact}</span> : null}
        </p>
      </div>
    </footer>
  );
}
