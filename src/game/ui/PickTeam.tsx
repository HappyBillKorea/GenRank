"use client";

import { useEffect, useState } from "react";
import { GAME_NAME, PITCH_LINE } from "../config";
import { FORMATIONS } from "../engine";
import { cardMap, offerTeams, powerOf, teamPower, type Save } from "../save";
import type { BrandTeam, Snapshot } from "../stats";
import { artOf, Depth, Source, teamCount } from "./bits";
import { Pitch } from "./Pitch";

/** 첫 접속: 설명 없이 브랜드 팀 셋 → 하나를 고르면 자동 포메이션 → 첫 경기 */
export function PickTeam({ snap, onChoose, onPlay, onLogin }: { snap: Snapshot; onChoose: (t: BrandTeam) => Save; onPlay: (v: Save) => void; onLogin: (() => void) | null }) {
  const [teams] = useState(() => offerTeams(snap, Math.random));
  const [save, setSave] = useState<Save | null>(null);
  const [left, setLeft] = useState(5);
  useEffect(() => {
    if (!save) return;
    const id = setTimeout(() => (left === 0 ? onPlay(save) : setLeft(left - 1)), 1000);
    return () => clearTimeout(id);
  }, [left, save, onPlay]);

  if (save) {
    const m = cardMap(save);
    return (
      <main className="splash">
        <h2 className="title-s">{save.team.name}, {FORMATIONS[save.formation].name}으로 나갑니다</h2>
        <p className="lead">팀 전력 {powerOf(save.starters.map((id) => m.get(id)!))}</p>
        <Pitch save={save} />
        <button className="btn btn-xl" onClick={() => onPlay(save)} data-first>첫 경기 시작 {left}</button>
        <Source snap={snap} />
      </main>
    );
  }
  return (
    <main className="splash intro">
      <h1 className="title">{GAME_NAME}</h1>
      <p className="lead">{PITCH_LINE}</p>
      <p className="ask">맡을 팀을 고르세요</p>
      <div className="offers">
        {teams.map((t) => (
          <button key={t.id} className="offer" onClick={() => setSave(onChoose(t))} data-offer={t.cards.length}>
            {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
            <img src={artOf(t.cards[0].cat)} alt="" />
            <span className="offer-main">
              <b>{t.name}</b>
              <span>{teamCount(t)}<br />{t.cards.slice(0, 3).map((c) => c.label).join(", ")}</span>
              <Depth cards={t.cards} />
            </span>
            <span className="offer-power"><b>{teamPower(t)}</b>전력</span>
          </button>
        ))}
      </div>
      {onLogin && <button className="linkbtn" onClick={onLogin} data-login>계정이 있으면 로그인해서 이어 하기</button>}
      <Source snap={snap} />
    </main>
  );
}
