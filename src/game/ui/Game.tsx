"use client";

import { useEffect, useState } from "react";
import { GAME_NAME } from "../config";
import type { Snapshot } from "../stats";
import type { DataState } from "../states";
import { StateScreen } from "./StateScreen";
import { Landing, type First } from "./Landing";

type AppType = typeof import("./App").default;

/** 서버는 첫 화면을 내용까지 그려 보낸다. 저장 기록은 브라우저에만 있어, 게임은 코드가 도착한 뒤 이어받는다. */
export function Game({ snapshot, first, state }: { snapshot: Snapshot | null; first: First; /** 자료가 없을 때 그 까닭 */ state: DataState }) {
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
    <main className="splash">
      <p className="title">{GAME_NAME}</p>
      <StateScreen state={state} />
    </main>
  );
}
