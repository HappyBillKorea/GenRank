"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { forgetCheck, readSaved, type SavedCheck } from "./saved-store";

function useSaved() {
  const [list, setList] = useState<SavedCheck[] | null>(null);
  useEffect(() => {
    // 브라우저 저장소는 화면을 그린 뒤에만 읽을 수 있다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setList(readSaved());
  }, []);
  return [list, setList] as const;
}

/** 첫 화면: 저장한 검증이 있으면 "다시 확인" 줄을 보여 준다. */
export function SavedPreview() {
  const [list] = useSaved();
  if (!list || list.length === 0) return null;
  return (
    <div className="grid gap-2 border-t border-line pt-5">
      <p className="text-[15px] font-bold">저장한 검증 {list.length}개 · 이번 주 GenRank 자료로 위험도가 어떻게 달라졌는지 다시 확인해 보세요</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[15px]">
        {list.slice(0, 4).map((c) => (
          <li key={c.id}>
            <Link className="link" href={`/v/${c.id}`}>
              {c.title}
            </Link>
          </li>
        ))}
        {list.length > 4 && (
          <li>
            <Link className="link" href="/saved">
              모두 보기
            </Link>
          </li>
        )}
      </ul>
    </div>
  );
}

/** 저장한 검증 목록: 서버에서 이번 주 자료로 다시 계산한 위험도를 함께 보여 준다. */
export function SavedList() {
  const [list, setList] = useSaved();
  const [now, setNow] = useState<Record<string, { title: string; week: string | null; thenWeek: string | null; changes: { name: string; then: number | null; now: number | null; grade: string }[] }> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!list || list.length === 0) return;
    fetch(`/api/checks?ids=${list.map((c) => c.id).join(",")}`)
      .then((r) => r.json())
      .then((j) => setNow(j.checks ?? {}))
      .catch(() => setError("지금 위험도를 다시 계산하지 못했어요. 잠시 뒤 다시 열어 주세요."));
  }, [list]);

  if (!list) return <p className="text-sub">불러오는 중…</p>;
  if (list.length === 0)
    return (
      <div className="panel grid gap-2 p-5">
        <p className="font-bold">이 브라우저에 저장한 검증이 없어요</p>
        <p className="text-sub">결과 화면에서 ‘저장하고 투표 링크 만들기’를 누르면 여기에 남아요. 다음 주 GenRank 순위가 바뀌면 여기서 위험도 변화를 다시 볼 수 있어요.</p>
        <Link href="/" className="link w-fit">
          검증하러 가기
        </Link>
      </div>
    );
  return (
    <div className="grid gap-3">
      {error && <p role="alert" className="text-accent-strong">{error}</p>}
      <ul className="grid gap-3">
        {list.map((c) => {
          const n = now?.[c.id];
          return (
            <li key={c.id} className="panel grid gap-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <Link href={`/v/${c.id}`} className="text-[17px] font-bold hover:underline">
                  {c.title}
                </Link>
                <button
                  type="button"
                  className="shrink-0 text-[13px] font-semibold text-sub hover:text-ink"
                  onClick={() => {
                    forgetCheck(c.id);
                    setList(readSaved());
                  }}
                >
                  목록에서 빼기
                </button>
              </div>
              <p className="text-[13px] text-sub">저장 {new Date(c.at).toLocaleDateString("ko-KR")}</p>
              {n === undefined && now !== null && <p className="text-[14px] text-sub">이 검증을 찾지 못했어요.</p>}
              {n && (
                <div className="grid gap-1 text-[14px]">
                  <p className="text-sub">
                    저장할 때 {n.thenWeek ?? "?"} 주 측정 → 지금 {n.week ?? "?"} 주 측정{n.thenWeek === n.week ? " (아직 같은 주예요)" : ""}
                  </p>
                  {n.changes.map((x) => (
                    <p key={x.name}>
                      <b>{x.name}</b> {x.then ?? "–"}점 → {x.now ?? "–"}점 {x.grade}
                    </p>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
