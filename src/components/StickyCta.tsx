"use client";

import { useEffect, useState } from "react";

/**
 * 화면 하단 고정 CTA 바. 한 화면의 주 버튼은 여기에 하나만 둔다.
 * hideWhenVisible: 해당 요소(예: 신청 폼)가 화면에 보이는 동안에는 숨겨, 버튼이 둘로 겹치지 않게 한다.
 */
export function StickyCta({ children, hideWhenVisible }: { children: React.ReactNode; hideWhenVisible?: string }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (!hideWhenVisible) return;
    const el = document.querySelector(hideWhenVisible);
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setHidden(entry.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [hideWhenVisible]);

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/95 px-5 pt-3 backdrop-blur transition-transform duration-300 ${hidden ? "translate-y-full" : ""}`}
      style={{ paddingBottom: "calc(12px + env(safe-area-inset-bottom))" }}
      aria-hidden={hidden}
    >
      <div className="mx-auto flex max-w-xl flex-col">{children}</div>
    </div>
  );
}
