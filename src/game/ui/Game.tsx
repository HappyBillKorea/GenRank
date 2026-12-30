"use client";

import { useEffect, useState } from "react";
import { GAME_NAME } from "../config";
import type { Snapshot } from "../stats";
import { Landing, type First } from "./Landing";

type AppType = typeof import("./App").default;

/** 서버는 첫 화면을 내용까지 그려 보낸다. 저장 기록은 브라우저에만 있어, 게임은 코드가 도착한 뒤 이어받는다. */
export function Game({ snapshot, first }: { snapshot: Snapshot | null; first: First }) {
  const [App, setApp] = useState<AppType | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    import("./App").then((m) => setApp(() => m.default), () => { delete document.documentElement.dataset.played; setFailed(true); });
  }, []);
  if (App) return <App snapshot={snapshot} first={first} />;
  if (failed)
    return (
      <main className="splash" role="alert">
        <h1 className="title-s">게임을 불러오지 못했어요</h1>
        <p>인터넷 연결을 확인하고 다시 불러와 주세요. 저장된 기록은 그대로예요.</p>
        <button className="btn btn-xl" onClick={() => window.location.reload()}>다시 불러오기</button>
      </main>
    );
  if (snapshot) return <Landing snap={snapshot} first={first} />;
  return (
    <main className="splash" role="status">
      <h1 className="title">{GAME_NAME}</h1>
      <p className="lead">이번 주 팀 자료를 불러오고 있어요</p>
      <p>GenRank.com 측정 자료를 아직 읽지 못했어요. 이 기기에 남은 마지막 자료가 있으면 그것으로 시작해요.</p>
    </main>
  );
}
