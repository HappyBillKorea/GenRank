"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { GAME_NAME } from "../config";
import { managerRating, type Match } from "../engine";
import { ro } from "../ko";
import { versusPath } from "../links";
import { playOut } from "../runner";
import { startable } from "../save";
import type { BrandTeam, Snapshot } from "../stats";
import { Scorers, Source } from "./bits";

/** 맞대결에서 넘어온 친선경기의 결과. 전적과 리그에는 남기지 않는다. */
export function FriendlyEnd({ a, b, start, match, snap, played, onAgain, onHome }: { a: BrandTeam; b: BrandTeam; start: Match; match: Match; snap: Snapshot; played: boolean; onAgain: () => void; onHome: () => void }) {
  const [msg, setMsg] = useState<string | null>(null), [auto] = useState(() => playOut(start).score);
  const { home: us, away: them } = match.score, gain = us - them - (auto.home - auto.away), path = versusPath(a, b);
  const share = async () => {
    const text = `${a.name} ${us}:${them} ${b.name}. 내가 지휘한 ${GAME_NAME} 결과`, url = window.location.origin + path;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        setMsg("결과와 주소를 복사했어요. 친구에게 붙여 넣어 보세요.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMsg("공유하지 못했어요.");
    }
  };
  return (
    <main className="splash friendly" data-friendly-end>
      <h1 className="title-s">{us > them ? "이겼어요" : us < them ? "졌어요" : "비겼어요"}</h1>
      <div className="box daily-score"><p className="muted">{a.name} 대 {b.name}</p><p className="big-score">{us} : {them}</p><p>감독 평점 <b>{managerRating(match).toFixed(1)}</b></p>
        <p className="muted">감독이 아무것도 하지 않았다면 {auto.home} : {auto.away}{gain > 0 ? `, 내 지휘로 골 차가 ${gain} 좋아졌어요.` : gain < 0 ? ", 이번에는 그냥 두는 편이 나았어요." : "이었어요."}</p></div>
      <button className="btn btn-xl" onClick={onAgain} data-again>다시 붙기</button>
      <button className="btn btn-sub" onClick={share}><Share2 size={20} aria-hidden /> 친구에게 결과 보내기</button>
      {msg && <p role="status">{msg}</p>}
      <div className="two"><a className="btn btn-sub" href={path}>100판 결과와 근거</a>{!played && startable(snap).some((t) => t.id === a.id) ? <a className="btn btn-sub" href={`/?team=${a.id}`}>{ro(a.name)} 리그 시작</a> : <button className="btn btn-sub" onClick={onHome}>{played ? "내 팀으로" : "맡을 팀 고르기"}</button>}</div>
      <Scorers match={match} snap={snap} />
      <Source snap={snap} />
    </main>
  );
}
