"use client";

import { useState } from "react";
import { ArrowLeft, ChevronRight, Crown, Lock, LockOpen } from "lucide-react";
import { DEMOTE_FROM, PROMOTE_TO, SEASON_GAMES, TIERS } from "../config";
import { eul } from "../ko";
import { canJoin, countIn, LEAGUES, leagueName, type LeagueKey } from "../leagues";
import { RULES } from "../rules";
import { derbyOf, groupOf, leaguesOf, overall, type Save } from "../save";
import { bossOf, ladder, ME, playedOf, type Step } from "../season";
import { teamsOf, type Snapshot } from "../stats";
import { Sheet } from "./Sheet";

/** 순위 산정 방법. 글은 rules.ts 한 곳에만 있다. */
export function RulesButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="linkbtn" onClick={() => setOpen(true)} data-rules>순위 산정 방법</button>
      {open && (
        <Sheet title="순위 산정 방법" onClose={() => setOpen(false)}>
          <div className="rules" data-rules-sheet>
            {RULES.map(({ title, lines }) => <section key={title}><h3>{title}</h3><ol>{lines.map((x) => <li key={x}>{x}</li>)}</ol></section>)}
          </div>
        </Sheet>
      )}
    </>
  );
}
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
export const seasonLine = (save: Save) => `${TIERS[save.league.tier]} 시즌 ${save.league.season.no} · ${playedOf(save.league.season)}/${SEASON_GAMES}경기`;

/** 통합과 리그를 고르는 단추. null 이 통합 */
export function LeagueTabs({ value, keys, onChange, all = "통합" }: { value: LeagueKey | null; keys: LeagueKey[]; onChange: (k: LeagueKey | null) => void; all?: string }) {
  return (
    <div className="chips" role="group" aria-label="순위 종류">
      {[null, ...keys].map((k) => <button key={k ?? "all"} aria-pressed={value === k} onClick={() => onChange(k)} data-league={k ?? "all"}>{k ? LEAGUES.find((l) => l.key === k)!.name : all}</button>)}
    </div>
  );
}

/** 순위표: 리그별 순위와 통합 순위를 따로 본다 */
export function Standings({ save }: { save: Save }) {
  const mine = leaguesOf(save), keys = LEAGUES.map((l) => l.key).filter((k) => mine[k]);
  const [view, setView] = useState<LeagueKey | null>(groupOf(save));
  const now = view && mine[view] ? view : null;
  return (
    <section className="league-box" aria-labelledby="lg-h" data-standings={now ?? "all"}>
      <div className="row"><h2 id="lg-h">{now ? `${leagueName(now)} 순위` : "통합 순위"}</h2><RulesButton /></div>
      <LeagueTabs value={now} keys={keys} onChange={setView} />
      {now ? <LeagueTable save={{ ...save, group: now, league: mine[now]! }} /> : <TotalTable save={save} />}
    </section>
  );
}
function TotalTable({ save }: { save: Save }) {
  const rows = overall(save);
  if (!rows.length) return <p className="muted">이번 시즌 경기를 하면 통합 순위가 나와요.</p>;
  return (
    <>
      <p className="muted">시작한 리그 {Object.keys(leaguesOf(save)).length}개의 이번 시즌 경기를 모았어요.</p>
      <table className="table">
        <thead><tr><th scope="col">순위</th><th scope="col">팀</th><th scope="col">경기</th><th scope="col">승무패</th><th scope="col">평균 승점</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id} className={r.id === ME ? "mine" : ""} aria-current={r.id === ME || undefined}><td>{r.rank}</td><td>{r.name}</td><td>{r.played}</td><td>{r.win}-{r.draw}-{r.loss}</td><td><b>{r.ppg.toFixed(2)}</b></td></tr>)}</tbody>
      </table>
    </>
  );
}
function LeagueTable({ save }: { save: Save }) {
  const { steps } = ladder(save.league.season, save.team.name), { tier } = save.league;
  return (
    <>
      <p className="muted">{seasonLine(save)}</p>
      <table className="table">
        <thead><tr><th scope="col">순위</th><th scope="col">팀</th><th scope="col">승무패</th><th scope="col">득실</th><th scope="col">승점</th></tr></thead>
        <tbody>
          {steps.map((r) => (
            <tr key={r.id} className={`${r.id === ME ? "mine" : ""} ${r.rank === PROMOTE_TO || r.rank === DEMOTE_FROM - 1 ? "cut" : ""}`} aria-current={r.id === ME || undefined}>
              <td>{r.rank}</td><td>{r.name}</td><td>{r.win}-{r.draw}-{r.loss}</td><td>{signed(r.gd)}</td><td><b>{r.pts}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">{tier < TIERS.length - 1 ? `1~${PROMOTE_TO}위는 ${TIERS[tier + 1]}로 승격` : "가장 높은 리그예요"}, {tier > 0 ? `${DEMOTE_FROM}~8위는 ${TIERS[tier - 1]}로 강등` : "가장 낮은 리그라 강등은 없어요"}</p>
    </>
  );
}

/** 리그 고르기: 리그마다 내 순위와 진행을 보여 준다 */
export function Leagues({ save, onPick, onBack }: { save: Save; onPick: (k: LeagueKey) => void; onBack: () => void }) {
  const mine = leaguesOf(save), now = groupOf(save);
  return (
    <div className="shell" data-leagues>
      <header className="topbar"><button className="linkbtn back" onClick={onBack}><ArrowLeft size={18} aria-hidden /> 홈</button><RulesButton /></header>
      <main className="page">
        <section>
          <h1 className="title-s">리그 고르기</h1>
          <p className="muted">리그마다 순위와 등급이 따로예요. 옮겨도 하던 리그는 그대로 남아요.</p>
          <ul className="opps">
            {LEAGUES.map(({ key, about }) => {
              const l = mine[key], ok = canJoin(save.cards, key), n = countIn(save.cards, key);
              const rank = l && ladder(l.season, save.team.name).me.rank;
              return (
                <li key={key}>
                  <button className={`opp ${key === now ? "next" : ok ? "open" : "locked"}`} disabled={!ok} onClick={() => onPick(key)} data-pick={key}>
                    <span className="grow"><b>{leagueName(key)}</b><small>{ok ? about : `${save.team.name}에는 이 부문 선수가 없어요`}</small><small>{l ? `${TIERS[l.tier]} 시즌 ${l.season.no} · ${playedOf(l.season)}/${SEASON_GAMES}경기` : ok ? `${key === "open" ? "선수" : "이 부문 선수"} ${n}명 · 아직 시작 전` : "이 부문 선수가 있는 팀을 맡으면 나갈 수 있어요"}</small></span>
                    <span className="opp-tag">{!ok && <Lock size={15} aria-hidden />}{key === now ? `지금 ${rank}위` : l ? `${rank}위` : ok ? "시작하기" : "잠김"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </main>
    </div>
  );
}

const TAG: Record<Step["state"], string> = { me: "내 팀", below: "경기 가능", open: "도전 가능", next: "다음 도전", locked: "잠김" };
/** 상대 고르기: 리그 순위 순. 잠긴 팀을 누르면 먼저 이겨야 할 팀을 알려 준다. */
export function Opponents({ save, snap, onPlay, onBack, onLeagues }: { save: Save; snap: Snapshot; onPlay: (id: string) => void; onBack: () => void; onLeagues: () => void }) {
  const { season } = save.league, { steps, me, target } = ladder(season, save.team.name);
  const [ask, setAsk] = useState<Step | null>(null);
  const first = me.rank === 1, news = steps.find((x) => x.id === season.news), teams = teamsOf(snap);
  return (
    <div className="shell" data-opponents>
      <header className="topbar"><button className="linkbtn back" onClick={onBack}><ArrowLeft size={18} aria-hidden /> 홈</button><RulesButton /></header>
      <main className="page">
        <section>
          <h1 className="title-s">{first ? "방어전 상대 고르기" : "상대 고르기"}</h1>
          <div className="row"><p className="muted"><b className="lgname">{leagueName(groupOf(save))}</b> {seasonLine(save)}</p><button className="linkbtn" onClick={onLeagues} data-leagues-open>리그 바꾸기</button></div>
          {first ? <p className="notice" data-defend>지금 1위예요. 아래 팀들의 도전을 받아 자리를 지키세요.</p>
            : news ? <p className="notice unlocked" role="status" data-news><LockOpen size={18} aria-hidden /> {news.rank}위 {news.name} 도전 가능</p>
              : <p className="muted">지금 {me.rank}위예요. 더 높은 팀은 중간 팀을 이기면 열려요.</p>}
          <ol className="opps">
            {steps.map((x) => {
              const t = teams.get(x.id), derby = t && derbyOf(save.cards, t.cards), isNews = x.id === season.news;
              const body = (
                <>
                  <b className="opp-rank">{x.rank}</b>
                  <span className="grow"><b>{x.id === bossOf(season) && <Crown size={16} aria-label="시즌 보스" className="crown" />}{x.name}</b><small>승점 {x.pts} · {x.win}승 {x.draw}무 {x.loss}패{derby ? " · 더비" : ""}</small></span>
                  <span className="opp-tag">{x.state === "locked" && <Lock size={15} aria-hidden />}{isNews && <LockOpen size={15} aria-hidden className="pop" />}{first && x.state !== "me" ? "방어전" : TAG[x.state]}</span>
                </>
              );
              return (
                <li key={x.id}>
                  {x.state === "me" ? <div className="opp me">{body}</div> : <button className={`opp ${x.state} ${isNews ? "fresh" : ""}`} onClick={() => (x.need ? setAsk(x) : onPlay(x.id))} data-opp={x.state} data-rank={x.rank} data-target={x.id === target.id || undefined}>{body}</button>}
                  {ask?.id === x.id && x.need && <p className="need" role="alert" data-need>먼저 {x.need.rank}위 {eul(x.need.name)} 이기세요</p>}
                </li>
              );
            })}
          </ol>
        </section>
      </main>
    </div>
  );
}

/** 홈의 순위 한 줄. 누르면 상대 고르기로 간다. */
export function RankLine({ save, onOpen }: { save: Save; onOpen: () => void }) {
  const { me, target } = ladder(save.league.season, save.team.name);
  return (
    <button className="rankline" onClick={onOpen} data-rankline>
      <span className="grow"><b>현재 {me.rank}위 · {me.rank === 1 ? `방어전 ${target.rank}위 ${target.name}` : `다음 도전 ${target.rank}위 ${target.name}`}</b><small>{leagueName(groupOf(save))} · {seasonLine(save)}</small></span>
      <ChevronRight size={20} aria-hidden />
    </button>
  );
}
