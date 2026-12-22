"use client";

import { useEffect, useState } from "react";
import { Check, ExternalLink, PartyPopper } from "lucide-react";
import type { CheckItem } from "@/lib/sim/checklist";
import { eul } from "@/lib/sim/ko";

/** 구매 전 체크리스트. 체크한 항목은 이 브라우저에만 저장한다. 다 체크하면 "구매 준비 완료" 카드를 보여 준다. */
export function Checklist({ items, storageKey, brand, children }: { items: CheckItem[]; storageKey: string; brand: string; children?: React.ReactNode }) {
  const [done, setDone] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);

  useEffect(() => {
    let saved: string[] = [];
    try {
      saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    } catch {
      /* 저장본 없음 */
    }
    // 브라우저 저장소에서 읽은 값으로 한 번 맞춘다(서버 화면에는 저장본이 없다).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDone(Array.isArray(saved) ? saved : []);
    setLoaded(storageKey);
  }, [storageKey]);

  const toggle = (id: string) =>
    setDone((d) => {
      const next = d.includes(id) ? d.filter((x) => x !== id) : [...d, id];
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* 저장 실패는 무시 */
      }
      return next;
    });

  const count = items.filter((i) => done.includes(i.id)).length;
  const pct = items.length ? Math.round((count / items.length) * 100) : 0;
  const ready = loaded === storageKey && items.length > 0 && count === items.length;

  return (
    <div className="grid gap-4">
      <div className="grid gap-2" aria-live="polite">
        <p className="flex items-baseline justify-between text-[15px]">
          <span className="font-bold">구매 준비 {pct}%</span>
          <span className="text-sub">
            {count} / {items.length}개 확인
          </span>
        </p>
        <div className="h-3 overflow-hidden rounded-full bg-line/70" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="구매 준비 진행률">
          <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <ul className="grid gap-2">
        {items.map((it) => {
          const on = done.includes(it.id);
          return (
            <li key={it.id}>
              <label className={`flex cursor-pointer gap-3 rounded-xl border px-4 py-3.5 transition-colors ${on ? "border-ink bg-card" : "border-line bg-card hover:border-faint"}`}>
                <input type="checkbox" className="peer sr-only" checked={on} onChange={() => toggle(it.id)} data-check={it.id} />
                <span className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border-2 peer-focus-visible:outline-3 peer-focus-visible:outline-accent ${on ? "border-ink bg-ink text-white" : "border-faint bg-card"}`} aria-hidden>
                  {on && <Check size={16} strokeWidth={3} />}
                </span>
                <span className="grid gap-0.5">
                  <span className={`text-[15px] font-semibold ${on ? "text-sub line-through decoration-faint" : ""}`}>{it.text}</span>
                  {it.detail && <span className="text-[13px] text-sub">{it.detail}</span>}
                  {it.link && (
                    <a href={it.link.href} target="_blank" rel="noopener" className="link inline-flex w-fit items-center gap-1 text-[13px]" onClick={(e) => e.stopPropagation()}>
                      {it.link.label} <ExternalLink size={13} aria-hidden />
                    </a>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {ready && (
        <div className="rounded-2xl border-2 border-ink bg-card p-5" role="status" data-ready>
          <p className="flex items-center gap-2 text-[19px] font-extrabold">
            <PartyPopper size={22} className="text-accent" aria-hidden /> 구매 준비 완료
          </p>
          <p className="mt-1.5 leading-relaxed text-sub">
            {eul(brand)} 사기 전에 확인할 것을 모두 확인했어요. 가족이나 친구에게 “이 제품, 사도 될까?”를 물어보고 결정해 보세요.
          </p>
          {children && <div className="mt-4">{children}</div>}
        </div>
      )}
    </div>
  );
}
