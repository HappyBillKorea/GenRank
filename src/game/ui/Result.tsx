"use client";

import { useState } from "react";
import { Crown, LockOpen } from "lucide-react";
import { GAME_NAME, TIERS } from "../config";
import { newTitles, TITLE_WHY } from "../career";
import type { Match } from "../engine";
import { ro } from "../ko";
import { leagueName } from "../leagues";
import { versusPath } from "../links";
import { ladder } from "../season";
import type { Rival, Settled } from "../save";
import { teamsOf, type Snapshot } from "../stats";
import { Scorers, Source, weekText } from "./bits";
import { mvpOf, type CardData } from "./card";
import { facesOf } from "./MatchView";
import { ShareCard } from "./ShareCard";

const TITLE = { win: "승리", draw: "무승부", loss: "패배" };

type Props = { match: Match; rival: Rival; settled: Settled; rating: number; snap: Snapshot; onAgain: (id: string) => void; onRivals: () => void; onHome: (tab: "home" | "gacha") => void };
export function Result({ match, rival, settled, rating, snap, onAgain, onRivals, onHome }: Props) {
  const { outcome, coins, league, save, boss } = settled;
  const titles = save.matches[0].mine.id ? newTitles(save.matches, save.matches[0].mine.id) : [];
  const { me, target } = ladder(save.league.season, save.team.name), finish = league?.finish;
  // 비기거나 졌으면 같은 상대에 바로 재도전, 이겼으면 다음 상대
  const again = league && !finish && outcome !== "win";

  // 같은 대진이 열리는 주소. 이번 주 자료에서 사라진 팀이면 첫 화면으로 보낸다.
  const by = teamsOf(snap), a = by.get(save.matches[0].mine.id ?? ""), b = by.get(rival.id), arts = facesOf(match.home, match.away);
  const [card] = useState((): CardData => ({
    label: rival.derby ? `${rival.derby} 더비 ${TITLE[outcome]}` : `${leagueName(save.matches[0].league)} ${TITLE[outcome]}`, left: { name: match.home.name, art: arts[0] }, right: { name: match.away.name, art: arts[1] },
    score: [match.score.home, match.score.away], line: `${mvpOf(match)} · 감독 평점 ${rating.toFixed(1)}`, week: weekText(snap.week),
  }));

  return (
    <main className="splash result" data-outcome={outcome}>
      <ShareCard card={card} path={a && b ? versusPath(a, b) : "/"} open text={`${match.home.name} ${match.score.home}:${match.score.away} ${match.away.name}. ${GAME_NAME}에서 직접 지휘한 결과`} alt={`${TITLE[outcome]}. ${match.score.home} 대 ${match.score.away}, 감독 평점 ${rating.toFixed(1)}`} />
      <dl className="gain">
        <div><dt>보상 코인</dt><dd data-coins>+{coins}</dd></div>
        {league && <div><dt>승점</dt><dd>+{league.pts}</dd></div>}
        {league && <div><dt>{finish ? "최종 순위" : "리그 순위"}</dt><dd data-rank>{league.rank}위</dd></div>}
      </dl>
      {boss && <p className="notice bossline" data-boss><Crown size={18} aria-hidden /> 시즌 보스를 꺾었어요! 보상 코인이 더해졌어요.</p>}
      {titles.map((c) => <p key={c.name} className="notice" data-new-title><b>{c.name}</b>, 새 별명 “{c.title}”<br /><span className="muted">{TITLE_WHY[c.title!]}</span></p>)}
      {league?.opened && <p className="notice unlocked" role="status" data-opened><LockOpen size={18} aria-hidden /> 다음 도전이 열렸어요: {league.opened.rank}위 {league.opened.name}</p>}
      {finish && <p className="move" data-finish-season>시즌 {finish.no} 마감, {finish.rank}위. {finish.move === "up" ? `${ro(TIERS[finish.to])} 승격했어요!` : finish.move === "down" ? `${ro(TIERS[finish.to])} 내려갔어요.` : `${TIERS[finish.to]}에 남았어요.`} 새 시즌이 시작됐어요.</p>}
      <button className="btn btn-xl" onClick={() => onAgain(again ? rival.id : target.id)} data-again>{again ? `${match.away.name}에 재도전` : me.rank === 1 ? `방어전: ${target.name}` : `${target.rank}위 ${target.name}에 도전`}</button>
      <button className="btn btn-sub" onClick={onRivals} data-rivals-open>상대 고르기</button>
      <div className="two">
        <button className="btn btn-sub" onClick={() => onHome("gacha")}>뽑으러 가기</button>
        <button className="btn btn-sub" onClick={() => onHome("home")} data-home>홈으로</button>
      </div>
      <Scorers match={match} snap={snap} />
      <Source snap={snap} />
    </main>
  );
}
