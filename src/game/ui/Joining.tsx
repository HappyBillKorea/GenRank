"use client";

import { useEffect, useState } from "react";
import type { Challenge } from "../challenge";
import { api } from "./account";
import { StateScreen } from "./StateScreen";

/** 도전 주소로 들어왔을 때: 경기 조건을 받아 바로 시작한다. */
export function Joining({ id, onReady, onHome }: { id: string; onReady: (c: Challenge) => void; onHome: () => void }) {
  const [fail, setFail] = useState<"gone" | "error" | null>(null), [ready] = useState(() => onReady);
  useEffect(() => {
    let alive = true;
    void api.challenge(id).then((r) => { if (alive) { if (r.ok) ready(r.data); else setFail(r.status === 404 ? "gone" : "error"); } });
    return () => { alive = false; };
  }, [id, ready]);
  if (fail === "error") return <main className="splash"><StateScreen state="error" /></main>;
  return (
    <main className="splash" role="status" data-joining>
      <h1 className="title-s">{fail ? "기간이 지난 도전이에요" : "같은 조건을 불러오고 있어요"}</h1>
      <p>{fail ? "결과 주소는 90일 동안 열려요. 두 브랜드를 골라 새로 붙어 보세요." : "두 팀의 선수와 난수를 보낸 사람의 경기와 똑같이 맞춰요."}</p>
      {fail && <button className="btn btn-xl" onClick={onHome}>첫 화면으로</button>}
    </main>
  );
}
