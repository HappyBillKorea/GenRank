"use client";

import { useEffect, useState } from "react";
import { bookmarklet } from "@/lib/product/bookmarklet";

type InstallEvent = Event & { prompt: () => Promise<void> };

/** 쇼핑 앱·PC 에서 더 쉽게 넣는 방법 */
export function ShareGuide() {
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [tip, setTip] = useState(false);
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", on);
    return () => window.removeEventListener("beforeinstallprompt", on);
  }, []);
  // React 는 javascript: 주소를 막으므로 북마크용 주소는 화면에 붙은 뒤 직접 넣는다.
  const setHref = (a: HTMLAnchorElement | null) => a?.setAttribute("href", bookmarklet(window.location.origin));

  return (
    <section className="border-t border-line">
      <div className="wrap grid gap-6 py-10">
        <h2 className="h-section">쿠팡·네이버에서 바로 넣는 방법</h2>
        <div className="grid gap-6 sm:grid-cols-3">
          <div className="grid content-start gap-2">
            <h3 className="text-[17px] font-bold">안드로이드</h3>
            <p className="text-[15px] leading-relaxed text-sub">크롬 메뉴에서 이 사이트를 ‘홈 화면에 추가’해 두면, 쇼핑 앱에서 ‘공유’를 눌렀을 때 목록에 ‘구매 후회 방지’가 나와요. 고르면 바로 확인해요.</p>
            {install && (
              <button type="button" className="btn btn-quiet w-fit" onClick={() => { void install.prompt(); setInstall(null); }}>
                홈 화면에 추가
              </button>
            )}
          </div>
          <div className="grid content-start gap-2">
            <h3 className="text-[17px] font-bold">아이폰</h3>
            <p className="text-[15px] leading-relaxed text-sub">쇼핑 앱에서 ‘공유’ → ‘복사’를 누르고, 위 칸에 문구를 통째로 붙여 넣으세요.</p>
          </div>
          <div className="grid content-start gap-2">
            <h3 className="text-[17px] font-bold">PC</h3>
            <p className="text-[15px] leading-relaxed text-sub">아래 버튼을 북마크바로 끌어다 놓으세요. 상품 페이지에서 그 북마크를 누르면 화면에 보이는 이름과 가격을 읽어 와요.</p>
            <a ref={setHref} data-bookmarklet draggable className="btn btn-quiet w-fit cursor-grab" onClick={(e) => { e.preventDefault(); setTip(true); }}>
              후회 위험도 보기
            </a>
            {tip && <p role="status" className="note">누르지 말고 북마크바로 끌어다 놓으세요. 북마크바는 Ctrl+Shift+B(맥은 ⌘+Shift+B)로 열어요.</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
