"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GAME_NAME } from "../config";
import { managerRating, type Match } from "../engine";
import { versusPath } from "../links";
import { playOut } from "../runner";
import { startable } from "../save";
import type { BrandTeam, Snapshot } from "../stats";
import { bragOf, scoreOf } from "../board";
import { api } from "./account";
import { Scorers, Source, weekText } from "./bits";
import { mvpOf, type CardData } from "./card";
import { facesOf } from "./MatchView";
import { LinkLine } from "./LinkLine";
import { LossLine } from "./LossLine";
import { useLink } from "./useLink";
import { challengePath, type Goal } from "../challenge";
import { lossIn } from "../reason";
import { rivalsOf } from "../versus";
import type { Act } from "../runner";
import { ShareCard } from "./ShareCard";

/** 맞대결에서 넘어온 친선경기의 결과. 전적과 리그에는 남기지 않는다. */
export function FriendlyEnd({ a, b, start, match, snap, played, acts, goal, onAgain, onHome }: { acts: Act[]; /** 도전이면 보낸 사람의 기록 */ goal?: Goal; a: BrandTeam; b: BrandTeam; start: Match; match: Match; snap: Snapshot; played: boolean; onAgain: () => void; onHome: () => void }) {
  const [auto] = useState(() => playOut(start).score);
  const { home: us, away: them } = match.score, gain = us - them - (auto.home - auto.away), duel = versusPath(a, b), link = useLink({ kind: "friendly", week: snap.week, homeId: a.id, awayId: b.id, start, acts, end: match }), path = link ?? (goal ? challengePath(goal.id) : duel);
  const other = rivalsOf(snap, a, 4).find((t) => t.id !== b.id && t.id !== a.id), able = startable(snap).some((t) => t.id === a.id);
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
  const beat = goal && Math.sign(scoreOf({ us, them, rating }) - scoreOf(goal));
  return (
    <main className="splash friendly" data-friendly-end>
      <h1 className="title-s">{us > them ? "이겼어요" : us < them ? "졌어요" : "비겼어요"}</h1>
      <div className="box daily-score"><p className="muted">{a.name} 대 {b.name}</p><p className="big-score">{us} : {them}</p><p>감독 평점 <b>{rating.toFixed(1)}</b></p>
        <p className="muted">감독이 아무것도 하지 않았다면 {auto.home} : {auto.away}{gain > 0 ? `, 내 지휘로 골 차가 ${gain} 좋아졌어요.` : gain < 0 ? ", 이번에는 그냥 두는 편이 나았어요." : "이었어요."}</p></div>
      {goal && <p className="versus-goal" data-goal><b>{beat! > 0 ? "보낸 사람을 이겼어요" : beat! < 0 ? "보낸 사람의 기록이 더 좋아요" : "보낸 사람과 기록이 같아요"}</b><span>{`보낸 사람 ${goal.us} : ${goal.them} 평점 ${goal.rating.toFixed(1)}`}</span><span>{`나 ${us} : ${them} 평점 ${rating.toFixed(1)}`}</span></p>}
      <button className="btn btn-xl" onClick={onAgain} data-again>{goal ? "같은 조건으로 다시 도전" : us > them ? "직접 지휘해 한 번 더" : "직접 지휘해 뒤집기"}</button>
      <div className="two">
        {other ? <a className="btn btn-sub" href={versusPath(a, other)} data-swap>상대 바꿔 다시 붙이기</a> : <Link className="btn btn-sub" href="/versus" data-swap>상대 바꿔 다시 붙이기</Link>}
        {!played && able ? <a className="btn btn-sub" href={`/?team=${a.id}`} data-league>리그 시작하기</a> : <button className="btn btn-sub" onClick={onHome} data-league>{played ? "내 리그로 가기" : "리그 시작하기"}</button>}
      </div>
      <LossLine loss={lossIn(start, match)} week={snap.week} />
      <ShareCard key={brag + path} card={card} path={path} text={`${a.name} ${us}:${them} ${b.name}. ${GAME_NAME}에서 직접 지휘한 결과`} alt={`${a.name} ${us} 대 ${them} ${b.name}, ${mvpOf(match)}, ${brag}`} />
      <LinkLine path={link} />
      <a className="linkbtn" href={duel}>100판 결과와 근거 보기</a>
      <Scorers match={match} snap={snap} />
      <Source snap={snap} />
    </main>
  );
}
