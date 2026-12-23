"use client";

import dynamic from "next/dynamic";
import { GAME_NAME, TAGLINE } from "../config";
import type { Snapshot } from "../stats";

function Splash() {
  return (
    <main className="splash">
      <h1 className="title">{GAME_NAME}</h1>
      <p className="lead">{TAGLINE}</p>
    </main>
  );
}
// 저장 기록이 브라우저에만 있어 게임은 브라우저에서만 그린다. 첫 HTML 에는 제목과 한 줄 소개가 들어 있다.
const App = dynamic(() => import("./App"), { ssr: false, loading: Splash });

export function Game({ snapshot }: { snapshot: Snapshot | null }) {
  return <App snapshot={snapshot} />;
}
