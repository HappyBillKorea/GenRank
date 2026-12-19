"use client";

import { useCallback, useSyncExternalStore } from "react";
import { ArrowRight, Check } from "lucide-react";
import { MISSIONS, missionStorageKey, type MissionId } from "@/lib/fun";

const EVENT = "missions-changed";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
};
const read = (key: string) => {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
};

/**
 * 미션 체크리스트(퀘스트 3단계). 완료 여부는 사장님이 직접 체크한다.
 * 체크 상태는 이 기기에만 저장한다(가게 이름+업종 기준). 서버로 보내지 않는다.
 * 1번 미션은 기존 시안 신청 화면(draftHref)으로 이어진다.
 */
export function Missions({ shopName, categoryKey, draftHref }: { shopName: string; categoryKey: string; draftHref: string }) {
  const key = missionStorageKey(shopName, categoryKey);
  const raw = useSyncExternalStore(subscribe, () => read(key), () => "");
  const done = new Set(raw.split(",").filter(Boolean));
  const count = MISSIONS.filter((m) => done.has(m.id)).length;
  const pct = Math.round((count / MISSIONS.length) * 100);

  const toggle = useCallback(
    (id: MissionId) => {
      const cur = new Set(read(key).split(",").filter(Boolean));
      if (cur.has(id)) cur.delete(id);
      else cur.add(id);
      try {
        window.localStorage.setItem(key, [...cur].join(","));
      } catch {
        // 저장이 막힌 브라우저에서는 체크가 유지되지 않을 뿐, 화면은 그대로 쓴다.
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );

  return (
    <div className="card p-4">
      <div className="flex items-end justify-between gap-3">
        <p className="text-base font-extrabold text-ink">
          {count === MISSIONS.length ? "미션을 모두 마쳤어요!" : count === 0 ? "첫 미션부터 시작해 보세요" : "잘하고 있어요!"}
        </p>
        <p className="shrink-0 text-sm font-bold text-sub" data-mission-count={count}>
          <span className="text-xl font-extrabold text-brand">{count}</span> / {MISSIONS.length} 완료
        </p>
      </div>
      <div className="mt-2 h-3.5 overflow-hidden rounded-full bg-brand-soft" role="progressbar" aria-label="미션 진행" aria-valuemin={0} aria-valuemax={MISSIONS.length} aria-valuenow={count}>
        <div className="h-full rounded-full bg-brand transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} data-mission-gauge={pct} />
      </div>
      <ol className="mt-4 space-y-2.5">
        {MISSIONS.map((m, i) => {
          const checked = done.has(m.id);
          const body = (
            <>
              <span className={`block text-[17px] font-extrabold leading-snug ${checked ? "text-sub line-through decoration-mute" : "text-ink"}`}>
                {i + 1}. {m.title}
              </span>
              <span className="mt-0.5 block text-sm text-sub">{m.hint}</span>
            </>
          );
          return (
            <li key={m.id} className={`flex items-stretch gap-3 rounded-2xl p-3 ${checked ? "bg-brand-soft" : "bg-canvas"}`}>
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                aria-label={`${m.title} 완료 표시`}
                onClick={() => toggle(m.id)}
                className={`flex h-12 w-12 shrink-0 items-center justify-center self-center rounded-full transition ${checked ? "bg-brand text-white" : "border-2 border-dashed border-mute bg-white text-transparent"}`}
              >
                <Check size={24} strokeWidth={3} aria-hidden />
              </button>
              {m.id === "homepage" ? (
                <a href={draftHref} className="flex min-w-0 flex-1 items-center gap-2" data-mission-link>
                  <span className="min-w-0 flex-1">{body}</span>
                  <span className="flex shrink-0 items-center gap-0.5 text-sm font-bold text-brand">
                    시안 받기
                    <ArrowRight size={16} aria-hidden />
                  </span>
                </a>
              ) : (
                <div className="min-w-0 flex-1 self-center">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-[13px] leading-relaxed text-sub">
        AI는 온라인에 적힌 정보를 보고 답해요. 정보가 없으면 가게 이름이 나오지 않아요. 미션을 마친다고 순위가 정해지는 것은 아니에요.
      </p>
    </div>
  );
}
