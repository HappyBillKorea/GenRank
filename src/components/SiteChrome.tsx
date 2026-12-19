import Link from "next/link";
import { Map as MapIcon, Store } from "lucide-react";
import { MAIN_NAME, SITE, SOURCE_LABEL } from "@/config/site";

/**
 * 머리말. 메인은 단골집 지도이므로 기본 머리말은 "단골집 지도"만 보여 준다(사장님용 입구는 화면 아래쪽에 둔다).
 * owner: 사장님용 가게 확인 화면들. 서비스 이름과 함께 단골집 지도로 돌아가는 길을 둔다.
 */
export function SiteHeader({ owner = false }: { owner?: boolean }) {
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center px-5 pb-1 pt-4">
      {owner ? (
        <>
          <Link href="/owner" className="flex items-center gap-2 text-base font-extrabold text-brand">
            <Store size={20} strokeWidth={2.2} aria-hidden />
            {SITE.name}
          </Link>
          <Link href="/" className="ml-auto flex min-h-11 items-center rounded-full px-2 text-sm font-bold text-brand hover:underline">
            단골집 지도
          </Link>
        </>
      ) : (
        <Link href="/" className="flex min-h-11 items-center gap-2 text-base font-extrabold text-brand">
          <MapIcon size={20} strokeWidth={2.2} aria-hidden />
          {MAIN_NAME}
        </Link>
      )}
    </header>
  );
}

/**
 * 꼬리말. 하단 고정 CTA 가 있는 화면은 withCta 로 아래 여백을 확보한다.
 * owner: 사장님용 화면들은 기존 꼬리말 그대로 둔다. 그 밖의 화면에는 사장님용 확인으로 가는 길을 꼬리말에도 둔다.
 */
export function SiteFooter({ withCta = false, owner = false }: { withCta?: boolean; owner?: boolean }) {
  return (
    <footer className={`mt-auto border-t border-line ${withCta ? "pb-28" : ""}`}>
      <div className="mx-auto max-w-5xl space-y-2 px-5 py-8 text-[13px] leading-relaxed text-sub">
        <p>
          순위·질문·참고 사이트 자료 출처: {SOURCE_LABEL}. 이 서비스는 {SOURCE_LABEL}의 공개 자료를 활용하며, {SOURCE_LABEL}이 운영하거나 보증하는 서비스가
          아닙니다.
        </p>
        <p>결과는 측정 시점의 AI 답변을 모은 참고 자료이며, 홈페이지 제작이 특정 순위나 노출을 보장하지 않습니다.</p>
        {owner ? (
          <p>
            <Link href="/privacy" className="link">
              개인정보 처리 안내
            </Link>
            {SITE.contact ? ` · 문의 ${SITE.contact}` : ""}
          </p>
        ) : (
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/owner" className="link" data-footer-owner>
              가게 사장님용 확인
            </Link>
            <Link href="/privacy" className="link">
              개인정보 처리 안내
            </Link>
            {SITE.contact ? <span>문의 {SITE.contact}</span> : null}
          </p>
        )}
      </div>
    </footer>
  );
}
