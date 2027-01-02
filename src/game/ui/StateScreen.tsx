"use client";

import Link from "next/link";
import { useEffect } from "react";
import { GAME_NAME } from "../config";
import { STATES, type DataState } from "../states";

/** 자료가 비었거나 늦거나 오류가 났을 때의 화면. demo 면 ?state= 로 연 것이라 저절로 다시 불러오지 않는다. */
export function StateScreen({ state, demo }: { state: DataState; demo?: boolean }) {
  const s = STATES[state];
  useEffect(() => {
    if (demo || state !== "loading") return;
    const id = setTimeout(() => window.location.reload(), 10_000);
    return () => clearTimeout(id);
  }, [demo, state]);
  return (
    <section className={`state state-${state}`} role={state === "error" ? "alert" : "status"} data-waiting data-state={state}>
      <i aria-hidden />
      <h1 className="title-s">{s.title}</h1>
      <p>{s.text}</p>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- 새로 읽어야 자료를 다시 받는다 */}
      {demo ? <a className="btn btn-xl" href="/">{state === "error" ? "다시 불러오기" : "지금 다시 불러오기"}</a> : <button className="btn btn-xl" onClick={() => window.location.reload()}>{state === "error" ? "다시 불러오기" : "지금 다시 불러오기"}</button>}
      {!demo && <Link className="linkbtn" href="/">{GAME_NAME} 첫 화면으로</Link>}
      {demo && <p className="muted">이 주소는 안내 화면을 그대로 보여 주는 예시예요. 실제로 {s.when} 같은 화면이 나와요.</p>}
    </section>
  );
}
