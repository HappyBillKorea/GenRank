"use client";

import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { RANK_MIN_GAMES } from "../../config/account";
import type { MyRank, RankRow } from "@/lib/account/sync";
import { api, failText, type Link } from "./account";
import { LEAGUES, leagueName, type LeagueKey } from "../leagues";
import { LeagueTabs, RulesButton } from "./League";

type Data = { rows: RankRow[]; mine: MyRank | null; total: number };
export const needMore = (r: MyRank) => `${Math.max(1, RANK_MIN_GAMES - r.games)}경기 더 하면 순위에 올라요`;

/** 전체 감독 순위. 닉네임과 전적만 보인다. */
export function Ranking({ link, onBack, onJoin }: { link: Link | null; onBack: () => void; onJoin: () => void }) {
  const [league, setLeague] = useState<LeagueKey | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let alive = true;
    void api.ranking(league).then((r) => {
      if (!alive) return;
      setFail(r.ok ? null : failText(r));
      if (r.ok) setData(r.data);
    });
    return () => { alive = false; };
  }, [again, league]);
  const pick = (k: LeagueKey | null) => {
    if (k === league) return;
    setData(null);
    setLeague(k);
  };
  return (
    <div className="shell" data-ranking>
      <header className="topbar"><button className="linkbtn back" onClick={onBack}><ArrowLeft size={18} aria-hidden /> 돌아가기</button><RulesButton /></header>
      <main className="page">
        <section>
          <h1 className="title-s">전체 감독 순위</h1>
          <LeagueTabs value={league} keys={LEAGUES.map((l) => l.key)} onChange={pick} />
          <h2 data-rank-title>{league ? `${leagueName(league)} 감독 순위` : "통합 감독 순위"}</h2>
          {data?.mine && <p className="notice" data-my-rank>{data.mine.rank ? `${league ? leagueName(league) : "전체"} 감독 ${data.total}명 중 ${data.mine.rank}위` : needMore(data.mine)}</p>}
          {!link && <div className="invite"><p>계정을 만들면 지금까지의 전적으로 순위에 올라요.</p><button className="btn" onClick={onJoin}>계정 만들기</button></div>}
          {fail ? <div className="invite"><p>{fail}</p><button className="linkbtn" onClick={() => setAgain(again + 1)}>다시 불러오기</button></div>
            : !data ? <p className="muted">순위를 불러오는 중이에요.</p>
              : data.rows.length === 0 ? <><ol className="podium empty-podium" aria-hidden>{[2, 1, 3].map((n) => <li key={n} data-place={n}><small>빈자리</small><i>{n}</i></li>)}</ol><p>아직 순위에 오른 감독이 없어요. {RANK_MIN_GAMES}경기를 먼저 마치면 1위예요.</p></> : (
                <>
                <ol className="podium" aria-hidden>{[1, 0, 2].map((i) => { const r = data.rows[i]; return <li key={i} data-place={i + 1}>{r ? <><b>{r.nickname}</b><small>승점 {r.points}</small></> : <small>빈자리</small>}<i>{i + 1}</i></li>; })}</ol>
                <table className="table">
                  <thead><tr><th scope="col">순위</th><th scope="col">감독</th><th scope="col">승무패</th><th scope="col">승률</th><th scope="col">승점</th></tr></thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr key={r.nickname} className={r.me ? "mine" : ""} aria-current={r.me || undefined} data-me={r.me || undefined}>
                        <td>{r.rank}</td><td>{r.nickname}{r.me && <em>나</em>}</td><td>{r.win}-{r.draw}-{r.loss}</td><td>{Math.round(r.rate * 100)}%</td><td><b>{r.points}</b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </>
              )}
          <p className="muted">{league ? "이 리그에서 " : ""}{RANK_MIN_GAMES}경기 이상 치른 감독의 순위예요.</p>
        </section>
      </main>
    </div>
  );
}
