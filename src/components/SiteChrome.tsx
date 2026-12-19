import Link from "next/link";
import { Store } from "lucide-react";
import { SITE, SOURCE_LABEL } from "@/config/site";

export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center px-5 pb-1 pt-4">
      <Link href="/" className="flex items-center gap-2 text-base font-extrabold text-brand">
        <Store size={20} strokeWidth={2.2} aria-hidden />
        {SITE.name}
      </Link>
      <Link href="/dangol" className="ml-auto flex min-h-11 items-center rounded-full px-2 text-sm font-bold text-brand hover:underline">
        단골집 지도
      </Link>
    </header>
  );
}

/** 하단 고정 CTA 가 있는 화면은 withCta 로 아래 여백을 확보한다. */
export function SiteFooter({ withCta = false }: { withCta?: boolean }) {
  return (
    <footer className={`mt-auto border-t border-line ${withCta ? "pb-28" : ""}`}>
      <div className="mx-auto max-w-5xl space-y-2 px-5 py-8 text-[13px] leading-relaxed text-sub">
        <p>
          순위·질문·참고 사이트 자료 출처: {SOURCE_LABEL}. 이 서비스는 {SOURCE_LABEL}의 공개 자료를 활용하며, {SOURCE_LABEL}이 운영하거나 보증하는 서비스가
          아닙니다.
        </p>
        <p>결과는 측정 시점의 AI 답변을 모은 참고 자료이며, 홈페이지 제작이 특정 순위나 노출을 보장하지 않습니다.</p>
        <p>
          <Link href="/privacy" className="link">
            개인정보 처리 안내
          </Link>
          {SITE.contact ? ` · 문의 ${SITE.contact}` : ""}
        </p>
      </div>
    </footer>
  );
}
