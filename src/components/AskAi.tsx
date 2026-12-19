"use client";

import { useEffect, useMemo, useState } from "react";
import { Bot, MessageCircle, RotateCcw } from "lucide-react";
import type { AnswerDemo } from "@/lib/fun";
import { SOURCE_LABEL } from "@/config/site";

const Q_MS = 45;
const A_MS = 30;

/**
 * "AI에게 직접 물어보기" 체험. 누르면 질문과 답변이 한 글자씩 타이핑되듯 나타난다.
 * 실제 AI 를 부르지 않는다. 답변 문장은 서버가 저장된 전국 순위 자료로 미리 만들어 넘긴다(demo).
 * 사장님 가게 이름은 순위에 있을 때만 문장에 들어 있다. 없으면 없는 그대로 보여 준다.
 */
export function AskAi({ demo, shopName, weekStart }: { demo: AnswerDemo; shopName: string; weekStart: string | null }) {
  const q = useMemo(() => Array.from(demo.question), [demo.question]);
  const a = useMemo(() => Array.from(demo.answer), [demo.answer]);
  // n: 지금까지 나타난 글자 수(질문 + 답변). -1 이면 아직 시작 전.
  const [n, setN] = useState(-1);
  const total = q.length + a.length;
  const started = n >= 0;
  const done = n >= total;

  useEffect(() => {
    if (!started || done) return;
    // 질문을 다 치고 나면 AI가 답을 고르는 듯 잠깐 쉰다.
    const delay = n < q.length ? Q_MS : n === q.length ? 700 : A_MS;
    const t = setTimeout(() => setN((v) => v + 1), delay);
    return () => clearTimeout(t);
  }, [n, started, done, q.length]);

  const start = () => {
    const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setN(still ? total : 0);
  };

  if (!started)
    return (
      <button type="button" className="btn btn-secondary w-full" onClick={start}>
        <MessageCircle size={20} aria-hidden />
        AI에게 직접 물어보기
      </button>
    );

  const typedQ = q.slice(0, Math.min(n, q.length)).join("");
  const typedA = a.slice(0, Math.max(0, n - q.length)).join("");
  const answering = n >= q.length;

  return (
    <div className="rounded-[20px] bg-white p-4 shadow-card" data-ask-ai={done ? "done" : "typing"}>
      <div className="flex justify-end pl-8">
        <p className="rounded-[20px] rounded-br-md bg-brand px-4 py-3 text-base font-semibold text-white" aria-label={demo.question}>
          <span aria-hidden>{typedQ}</span>
          {!answering && <span className="typing-caret" aria-hidden />}
        </p>
      </div>
      {answering && (
        <div className="mt-3 flex items-start gap-2 pr-4">
          <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
            <Bot size={20} aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="mb-1 inline-block rounded-full bg-point-soft px-2 py-0.5 text-[11px] font-bold text-point-dark">AI 답변 예시</p>
            <p className="rounded-[20px] rounded-tl-md bg-canvas px-4 py-3 text-base leading-relaxed text-ink" aria-label={demo.answer}>
              {typedA ? <span aria-hidden>{typedA}</span> : <span className="typing-dots" aria-hidden><i /><i /><i /></span>}
              {typedA && !done && <span className="typing-caret" aria-hidden />}
            </p>
          </div>
        </div>
      )}
      {done && (
        <div className="mt-4 animate-rise">
          <p className={`rounded-2xl px-4 py-3 text-[15px] font-bold ${demo.mentioned ? "bg-brand-soft text-brand-dark" : "border-2 border-dashed border-mute text-ink"}`} data-ask-ai-result={demo.mentioned ? "in" : "out"}>
            {demo.mentioned ? `이 답변에 ‘${shopName}’ 이름이 들어 있어요.` : `이 답변에 ‘${shopName}’ 이름은 아직 없어요.`}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-sub">
            지금 AI에게 실제로 물어본 것이 아니라, 전국 순위 자료의 상위 가게 이름으로 만든 예시 문장이에요. 출처: {SOURCE_LABEL} ·{" "}
            {weekStart ? `기준 주차 ${weekStart} 주` : "기준 주차 최신 집계"}
          </p>
          <button type="button" className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand" onClick={() => setN(0)}>
            <RotateCcw size={16} aria-hidden />
            다시 보기
          </button>
        </div>
      )}
    </div>
  );
}
