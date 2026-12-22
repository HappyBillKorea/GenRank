"use client";

import { useEffect, useState } from "react";
import { EyeOff } from "lucide-react";
import { hideCommentAction, voteAction } from "@/app/actions";
import { ownerOf } from "./saved-store";

type Choice = "buy" | "wait" | "skip";
type Summary = { counts: Record<Choice, number>; total: number; comments: { id: string; choice: Choice; comment: string; at: string }[] };
const CHOICES: { key: Choice; label: string }[] = [
  { key: "buy", label: "사도 돼요" },
  { key: "wait", label: "조금 더 알아봐요" },
  { key: "skip", label: "다른 걸 사요" },
];
const label = (k: Choice) => CHOICES.find((c) => c.key === k)?.label ?? k;

/** "이 제품, 사도 될까?" 투표와 한 줄 의견 */
export function VoteBox({ checkId, initial, question }: { checkId: string; initial: Summary; question: string }) {
  const [summary, setSummary] = useState(initial);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [owner, setOwner] = useState<string | null>(null);

  useEffect(() => {
    // 이 검증을 만든 브라우저인지(저장할 때 받은 열쇠)는 브라우저 저장소에서만 알 수 있다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOwner(ownerOf(checkId));
  }, [checkId]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!choice) return setNote("먼저 답을 골라 주세요.");
    setBusy(true);
    setNote(null);
    try {
      const r = await voteAction(checkId, choice, comment);
      if ("error" in r && r.error) setNote(r.error);
      else if ("summary" in r && r.summary) {
        setSummary(r.summary as Summary);
        setNote("의견을 남겼어요. 다시 누르면 바꿀 수 있어요.");
      }
    } catch {
      setNote("보내지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  };
  const hide = async (voteId: string) => {
    if (!owner) return;
    const r = await hideCommentAction(checkId, owner, voteId);
    if ("summary" in r && r.summary) setSummary(r.summary as Summary);
  };

  return (
    <div className="grid gap-5">
      <form onSubmit={send} className="grid gap-3">
        <p className="text-[18px] font-extrabold">{question}</p>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="내 의견">
          {CHOICES.map((c) => (
            <button type="button" key={c.key} role="radio" aria-checked={choice === c.key} className="chip justify-center py-3 text-[16px]" onClick={() => setChoice(c.key)} data-vote={c.key}>
              {c.label}
            </button>
          ))}
        </div>
        <input className="field" maxLength={80} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="한 줄 의견 (선택, 링크는 못 넣어요)" aria-label="한 줄 의견" />
        <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={busy}>
          {busy ? "보내는 중…" : "의견 남기기"}
        </button>
        {note && <p role="status" className="text-[14px] font-semibold text-sub">{note}</p>}
      </form>

      <div className="grid gap-2" aria-live="polite">
        <p className="font-bold">지금까지 {summary.total}명</p>
        <ul className="grid gap-1.5">
          {CHOICES.map((c) => {
            const n = summary.counts[c.key];
            const pct = summary.total ? Math.round((n / summary.total) * 100) : 0;
            return (
              <li key={c.key} className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-2 text-[14px]">
                <span>{c.label}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-line/70">
                  <span className="block h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
                </span>
                <span className="text-right tabular-nums">{n}명</span>
              </li>
            );
          })}
        </ul>
      </div>

      {summary.comments.length > 0 && (
        <ul className="grid gap-2">
          {summary.comments.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-3 border-b border-line pb-2 text-[15px]">
              <span>
                <b className="mr-1.5 text-[13px] text-sub">{label(c.choice)}</b>
                {c.comment}
              </span>
              {owner && (
                <button type="button" className="inline-flex shrink-0 items-center gap-1 text-[12.5px] text-sub hover:text-ink" onClick={() => hide(c.id)} aria-label="이 의견 숨기기">
                  <EyeOff size={14} aria-hidden /> 숨기기
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
