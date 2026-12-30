"use client";

import { useEffect, useState } from "react";
import { GAME_NAME } from "../config";
import { managerRating, type Match } from "../engine";
import { ro } from "../ko";
import { versusPath } from "../links";
import { playOut } from "../runner";
import { startable } from "../save";
import type { BrandTeam, Snapshot } from "../stats";
import { bragOf } from "../board";
import { api } from "./account";
import { Scorers, Source, weekText } from "./bits";
import { mvpOf, type CardData } from "./card";
import { facesOf } from "./MatchView";
import { ShareCard } from "./ShareCard";

/** 맞대결에서 넘어온 친선경기의 결과. 전적과 리그에는 남기지 않는다. */
export function FriendlyEnd({ a, b, start, match, snap, played, onAgain, onHome }: { a: BrandTeam; b: BrandTeam; start: Match; match: Match; snap: Snapshot; played: boolean; onAgain: () => void; onHome: () => void }) {
  const [auto] = useState(() => playOut(start).score);
  const { home: us, away: them } = match.score, gain = us - them - (auto.home - auto.away), path = versusPath(a, b);
  const arts = facesOf(match.home, match.away);
  const rating = managerRating(match), [place, setPlace] = useState<{ rank: number; total: number } | null>(null), brag = bragOf(rating, null, place);
  useEffect(() => {
    let alive = true;
    void api.place(rating).then((r) => { if (alive && r.ok) setPlace(r.data); });
    return () => { alive = false; };
  }, [rating]);
  const [base] = useState((): CardData => ({ label: "경기 결과", left: { name: a.name, art: arts[0] }, right: { name: b.name, art: arts[1] }, score: [us, them], line: mvpOf(match), week: weekText(snap.week) }));
  const [card, setCard] = useState<CardData>({ ...base, brag });
  if (card.brag !== brag) setCard({ ...base, brag });
  return (
    <main className="splash friendly" data-friendly-end>
      <h1 className="title-s">{us > them ? "이겼어요" : us < them ? "졌어요" : "비겼어요"}</h1>
      <div className="box daily-score"><p className="muted">{a.name} 대 {b.name}</p><p className="big-score">{us} : {them}</p><p>감독 평점 <b>{rating.toFixed(1)}</b></p>
        <p className="muted">감독이 아무것도 하지 않았다면 {auto.home} : {auto.away}{gain > 0 ? `, 내 지휘로 골 차가 ${gain} 좋아졌어요.` : gain < 0 ? ", 이번에는 그냥 두는 편이 나았어요." : "이었어요."}</p></div>
      <button className="btn btn-xl" onClick={onAgain} data-again>다시 붙기</button>
      <ShareCard key={brag} card={card} path={path} text={`${a.name} ${us}:${them} ${b.name}. ${GAME_NAME}에서 직접 지휘한 결과`} alt={`${a.name} ${us} 대 ${them} ${b.name}, ${mvpOf(match)}, ${brag}`} />
      <div className="two"><a className="btn btn-sub" href={path}>100판 결과와 근거</a>{!played && startable(snap).some((t) => t.id === a.id) ? <a className="btn btn-sub" href={`/?team=${a.id}`}>{ro(a.name)} 리그 시작</a> : <button className="btn btn-sub" onClick={onHome}>{played ? "내 팀으로" : "맡을 팀 고르기"}</button>}</div>
      <Scorers match={match} snap={snap} />
      <Source snap={snap} />
    </main>
  );
}
