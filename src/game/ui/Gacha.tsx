"use client";

import { useState } from "react";
import { DEPTH_MIN, DEPTH_NAME, DEPTHS, DUPLICATE_COINS, PULL_COST, TEAM_ODDS } from "../config";
import { freeReady, pullTeam, switchTeam, type Save } from "../save";
import { type BrandTeam, type Snapshot } from "../stats";
import { TeamCard } from "./bits";

export function Gacha({ save, snap, commit }: { save: Save; snap: Snapshot; commit: (v: Save) => void }) {
  const [got, setGot] = useState<{ team: BrandTeam; duplicate: boolean; n: number } | null>(null);
  const [now] = useState(() => Date.now());
  const free = freeReady(save, now);
  const can = free || save.coins >= PULL_COST;
  const draw = () => {
    const r = pullTeam(save, snap, Date.now(), Math.random);
    if (!r) return;
    commit(r.save);
    setGot({ team: r.team, duplicate: r.duplicate, n: (got?.n ?? 0) + 1 });
  };
  return (
    <>
      <section className="stage spot" aria-live="polite">
        {got ? (
          <div key={got.n} className="flip auto" data-reveal>
            <div className="flip-in"><div className="flip-back" aria-hidden /><div className="flip-front">{!got.duplicate && <span className="card-new">NEW</span>}<TeamCard team={got.team} /></div></div>
          </div>
        ) : (
          <button className="pack" onClick={draw} disabled={!can} aria-label="팀 팩 뜯기" />
        )}
        <p className={`stage-msg ${got ? "late" : ""}`} key={got?.n ?? 0}>{got ? (got.duplicate ? `이미 맡을 수 있는 팀이라 ${DUPLICATE_COINS}코인으로 돌려받았어요` : `이제 ${got.team.name} 팀을 맡을 수 있어요`) : free ? "오늘의 무료 뽑기로 새 브랜드 팀을 데려오세요" : "경기에서 이기면 코인을 많이 받아요"}</p>
        {got && !got.duplicate && got.team.id !== save.team.id && <button className="linkbtn stage-msg late" onClick={() => commit(switchTeam(save, snap, got.team.id))}>이 팀으로 갈아타기</button>}
        {got && got.team.id === save.team.id && <p className="stage-msg">지금 맡은 팀이에요</p>}
      </section>
      <button className="btn btn-xl" onClick={draw} disabled={!can} data-pull>{free ? "오늘의 무료 뽑기" : can ? `${PULL_COST}코인으로 뽑기` : `${PULL_COST - save.coins}코인 모자라요`}</button>
      <section className="oddsbox" aria-labelledby="odds-h">
        <h2 id="odds-h">뽑기 확률</h2>
        <span className="oddsbar" aria-hidden>{DEPTHS.map((d) => <i key={d} className={`d-${d}`} style={{ flexGrow: TEAM_ODDS[d] }} />)}</span>
        <ul className="odds">
          {DEPTHS.map((d, i) => <li key={d}><span className={`swatch d-${d}`} />{DEPTH_NAME[d]}<small>실제 선수 {i === 0 ? `${DEPTH_MIN[d]}명 이상` : [...new Set([DEPTH_MIN[d], DEPTH_MIN[DEPTHS[i - 1]] - 1])].join("~") + "명"}</small><b>{TEAM_ODDS[d]}%</b></li>)}
        </ul>
        <p className="muted">여러 카테고리 순위에 오른 브랜드일수록 선수층이 두껍고 더 드물게 나와요. 같은 등급 안에서는 확률이 모두 같아요.</p>
      </section>
    </>
  );
}
