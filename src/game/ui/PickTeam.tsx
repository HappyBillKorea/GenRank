"use client";

import { useState } from "react";
import { FORMATIONS } from "../engine";
import { cardMap, powerOf, type Save } from "../save";
import type { BrandTeam, Snapshot } from "../stats";
import { Source } from "./bits";
import { Landing, type First } from "./Landing";
import { Pitch } from "./Pitch";

/** 첫 접속: 설명 없이 브랜드 팀 셋 → 하나를 고르면 자동 포메이션 → 버튼을 누르면 첫 경기 */
export function PickTeam({ snap, first, start, onChoose, onPlay, onLogin }: { snap: Snapshot; first: First; /** 다른 화면에서 이미 고른 팀 */ start: Save | null; onChoose: (t: BrandTeam) => Save; onPlay: (v: Save) => void; onLogin: (() => void) | null }) {
  const [save, setSave] = useState<Save | null>(start);

  if (save) {
    const m = cardMap(save);
    return (
      <main className="splash">
        <h2 className="title-s">{save.team.name}, {FORMATIONS[save.formation].name}으로 나갑니다</h2>
        <p className="lead">팀 전력 {powerOf(save.starters.map((id) => m.get(id)!))}</p>
        <Pitch save={save} />
        <p className="muted" data-howto>경기 중 교체·포메이션·배속 버튼으로 직접 지휘해요</p>
        <button className="btn btn-xl" onClick={() => onPlay(save)} data-first>첫 경기 시작</button>
        <Source snap={snap} />
      </main>
    );
  }
  return <Landing snap={snap} first={first} onPick={(t) => { setSave(onChoose(t)); window.scrollTo(0, 0); }} onLogin={onLogin} />;
}
