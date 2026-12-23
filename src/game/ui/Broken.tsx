"use client";

import { useState } from "react";
import { GAME_NAME } from "../config";

/** 저장 데이터를 읽지 못할 때. 사용자가 고르기 전에는 원본을 지우거나 덮어쓰지 않는다. */
export function Broken({ raw, onReset }: { raw: string; onReset: () => void }) {
  const [sure, setSure] = useState(false);
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
    a.download = "rankmon-save-backup.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  return (
    <main className="splash" role="alert" data-broken>
      <h1 className="title-s">{GAME_NAME} 저장 데이터를 읽지 못했어요</h1>
      <p>이 기기에 저장된 데이터가 손상됐어요. 아직 아무것도 지우지 않았어요.</p>
      <button className="btn btn-sub" onClick={download}>손상된 데이터 파일로 받아 두기</button>
      <button className="btn btn-sub" onClick={() => window.location.reload()}>다시 읽어 보기</button>
      {!sure ? <button className="btn btn-xl" onClick={() => setSure(true)}>처음부터 새로 시작</button> : (
        <div className="box danger" data-confirm-broken>
          <p><b>새로 시작하면 이 기기의 기록이 모두 지워져요.</b></p>
          <p>지워지는 것: 내 팀, 해금한 팀, 임대 선수, 코인, 리그 등급, 모든 경기 기록</p>
          <div className="two">
            <button className="btn btn-sub" onClick={() => setSure(false)}>취소</button>
            <button className="btn btn-danger" onClick={onReset}>지우고 새로 시작</button>
          </div>
        </div>
      )}
    </main>
  );
}
