"use client";

import { useEffect, useRef, useState } from "react";
import { Check, MessageCircle } from "lucide-react";
import { SOURCE_LABEL } from "@/config/site";

const STEPS = 10;
const STEP_MS = 200; // 10칸 = 2초. 서버 처리 시간과 무관하게 이 속도로 찬다. 마지막 화면을 잠깐 보여 준 뒤(아래) 넘어가면 2~3초다.

/**
 * 확인하는 동안 보여 주는 화면. 말풍선 10개가 하나씩 차오르고, 그동안 찾은 가게 수가 올라간다.
 * - 말풍선이 차는 속도는 실제 처리와 무관한 연출이다.
 * - 가게 수(found)는 저장된 순위 자료의 실제 값이다. 자료가 없으면 숫자를 보여 주지 않는다.
 * - 사장님 가게가 몇 번 나왔는지는 이 단계에서 알 수 없으므로 여기서 말하지 않는다.
 * result 가 오고 10칸이 다 차면 onDone 을 부른다(서버가 더 느리면 마지막 화면에서 기다린다).
 */
export function CheckingOverlay({ categoryName, result, onDone }: { categoryName?: string; result: { found?: number } | null; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; }, [onDone]);

  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(STEPS, s + 1)), STEP_MS);
    return () => clearInterval(t);
  }, []);

  const finished = step >= STEPS && !!result;
  useEffect(() => {
    if (!finished) return;
    const t = setTimeout(() => done.current(), 350);
    return () => clearTimeout(t);
  }, [finished]);

  const found = result?.found;
  const shown = found != null ? Math.round((found * step) / STEPS) : null;

  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-canvas px-6 text-center">
      {categoryName && <p className="eyebrow">{categoryName}</p>}
      <p className="mt-1 text-[26px] font-extrabold leading-snug text-ink">
        AI 답변 10개 확인 중…
      </p>
      <ol className="mt-7 grid grid-cols-5 gap-2.5" aria-hidden>
        {Array.from({ length: STEPS }, (_, i) => {
          const state = i < step ? "done" : i === step ? "now" : "todo";
          return (
            <li
              key={i}
              className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-all duration-200 ${
                state === "done" ? "scale-100 bg-brand text-white" : state === "now" ? "checking-now bg-point-soft text-point-dark" : "border-2 border-dashed border-mute text-mute"
              }`}
            >
              {state === "done" ? <Check size={22} strokeWidth={3} /> : <MessageCircle size={20} />}
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-sm font-bold text-sub">
        <span className="text-lg text-ink">{step}</span> / {STEPS}
      </p>
      <p className="mt-6 min-h-8 text-[22px] font-extrabold leading-snug text-ink">
        {shown != null ? (
          <>
            가게 이름 <span className="text-point-dark">{shown.toLocaleString("ko-KR")}곳</span> 발견
          </>
        ) : (
          "가게 이름을 찾고 있어요"
        )}
      </p>
      <p className="mt-1 text-base text-sub">{finished ? "이제 결과를 보여 드릴게요." : "사장님 가게도 그 안에 있을까요?"}</p>
      {shown != null && <p className="mt-6 text-xs text-sub">가게 수 출처: {SOURCE_LABEL} · 전국 기준 순위 자료</p>}
    </div>
  );
}
