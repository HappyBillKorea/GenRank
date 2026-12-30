"use client";

import Link from "next/link";
import { GAME_NAME } from "@/game/config";

/** 화면을 그리다 멈췄을 때 */
export default function ErrorScreen({ reset }: { reset: () => void }) {
  return (
    <main className="splash" role="alert">
      <h1 className="title-s">화면을 불러오지 못했어요</h1>
      <p>잠시 문제가 생겼어요. 저장된 게임 기록은 그대로예요.</p>
      <button className="btn btn-xl" onClick={reset}>다시 불러오기</button>
      <Link className="linkbtn" href="/">{GAME_NAME} 첫 화면으로</Link>
    </main>
  );
}
