"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, Share2, Bookmark } from "lucide-react";
import { saveCheckAction } from "@/app/actions";
import { rememberCheck } from "@/components/saved-store";

/** 검증 결과 저장 → 공유·투표 링크 만들기. 저장한 검증은 이 브라우저 목록(저장한 검증)에도 남긴다. */
export function ShareBox({ categoryKey, categoryName, query, pickedId, pickedName }: { categoryKey: string; categoryName: string; query: string; pickedId: string | null; pickedName: string | null }) {
  const [state, setState] = useState<{ id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const url = state ? `${typeof window === "undefined" ? "" : window.location.origin}/v/${state.id}` : "";

  const save = async () => {
    setBusy(true);
    setNote(null);
    try {
      const r = await saveCheckAction(categoryKey, query, pickedId);
      if ("error" in r && r.error) setNote(r.error);
      else if ("id" in r && r.id) {
        rememberCheck({ id: r.id, owner: r.owner!, title: `${categoryName}${pickedName ? ` · ${pickedName}` : ""}`, at: new Date().toISOString() });
        setState({ id: r.id });
      }
    } catch {
      setNote("저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    setNote(null);
    const text = `${pickedName ?? categoryName}, 사도 될까? 후회 위험도 확인하고 의견 남겨 줘`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "이 제품, 사도 될까?", text, url });
        return;
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return;
      }
    }
    await copy();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setNote("링크를 복사했어요. 가족 대화방에 붙여 넣어 보내 주세요.");
    } catch {
      setNote(`이 주소를 복사해 보내 주세요: ${url}`);
    }
  };

  if (!state)
    return (
      <div className="grid gap-2">
        <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={save} disabled={busy} data-save>
          <Bookmark size={18} aria-hidden />
          {busy ? "저장하는 중…" : "저장하고 ‘사도 될까?’ 투표 링크 만들기"}
        </button>
        <p className="note">저장하면 다음 주 GenRank 순위가 바뀌었을 때 위험도가 어떻게 달라졌는지 다시 볼 수 있어요. 입력한 조건이 링크에 함께 보여요.</p>
        {note && <p role="alert" className="text-[14px] font-semibold text-accent-strong">{note}</p>}
      </div>
    );
  return (
    <div className="grid gap-3" data-shared={state.id}>
      <p className="font-bold">투표 링크를 만들었어요</p>
      <p className="rounded-xl border border-line bg-paper px-4 py-3 text-[14px] break-all">{url}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={share}>
          <Share2 size={18} aria-hidden /> 가족·친구에게 보내기
        </button>
        <button type="button" className="btn btn-quiet" onClick={copy}>
          <Copy size={18} aria-hidden /> 링크 복사
        </button>
        <Link className="btn btn-quiet" href={`/v/${state.id}`}>
          투표 화면 열기
        </Link>
      </div>
      {note && <p role="status" className="text-[14px] text-sub">{note}</p>}
    </div>
  );
}
