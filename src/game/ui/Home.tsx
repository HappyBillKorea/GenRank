"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, Swords, Telescope } from "lucide-react";
import { RANK_MIN_GAMES } from "../../config/account";
import { DAILY_COINS, DEPTH_NAME, MAX_LOANS, SOURCE } from "../config";
import { dailyDone } from "../daily";
import { eun } from "../ko";
import { autoDeck, cardMap, depthOf, groupOf, loanCost, loanIn, loanMarket, loanOut, powerOf, risersOf, squadOf, switchTeam, weeklyForm, type Save } from "../save";
import { leagueName } from "../leagues";
import { brandPath, genrankCategory } from "../links";
import { ladder } from "../season";
import { linked, teamsOf, type CardData, type Snapshot } from "../stats";
import type { Account } from "./account";
import { Card, countText, Depth, Face, FormMark, TeamCard, weekText } from "./bits";
import { Detail } from "./Detail";
import { RankLine } from "./League";
import { Lineup } from "./Lineup";
import { needMore } from "./Ranking";
import { Sheet } from "./Sheet";

export function Home({ fact, save, snap, commit, onPlay, onRivals, onDaily, onLeagues, account, onRanking, onJoin }: { /** 이번 주 발견 하나의 제목 */ fact?: string; save: Save; snap: Snapshot; commit: (v: Save) => void; onPlay: () => void; onRivals: () => void; onDaily: () => void; onLeagues: () => void; account: Account; onRanking: () => void; onJoin: (m: "signup" | "login") => void }) {
  const [sheet, setSheet] = useState<"loan" | "team" | null>(null);
  const [all, setAll] = useState(false);
  const [now] = useState(() => Date.now());
  const done = dailyDone(save, now), risers = risersOf(snap);
  const { rows, ace, gone, goneAce } = weeklyForm(save);
  const shown = all ? rows : rows.slice(0, 3);
  const map = cardMap(save), isLoan = (c: CardData) => save.loans.some((l) => l.id === c.id);
  const aceLine = goneAce ? `지난주 에이스 ${goneAce} 부문이 이번 주 순위에서 빠졌어요.`
    : ace && (ace.after < ace.before ? `지난주 에이스 ${eun(`${ace.card.label} 부문`)} 이번 주 약해졌어요. ${ace.before} → ${ace.after}` : ace.after > ace.before ? `에이스 ${eun(`${ace.card.label} 부문`)} 더 세졌어요. ${ace.before} → ${ace.after}` : `에이스 ${eun(`${ace.card.label} 부문`)} 이번 주도 그대로 ${ace.after}예요.`);
  // 포지션마다 자리가 정해져 있어 실제 선수가 많아도 경기 명단 10명에 다 들지 못할 수 있다. 두 숫자가 다른 이유를 함께 알린다.
  const squad = squadOf(save), list = [...save.starters, ...save.bench].map((id) => map.get(id)!), young = list.filter((c) => c.youth).length, out = squad.filter((c) => !c.youth && !list.includes(map.get(c.id)!));
  const { me, target } = ladder(save.league.season, save.team.name), { link, rank } = account;
  const bad = !!goneAce || (!!ace && ace.after < ace.before);

  return (
    <>
      <section className="clubhead" aria-label="내 팀">
        <div className="grow">
          <h2 className="club" data-club>{save.team.name}</h2>
          <p className="muted" data-count>{countText(save.cards.length, squad.filter((c) => c.youth).length, save.loans.length)} · {DEPTH_NAME[depthOf(save.cards.length)]}</p>
          <Depth cards={save.cards} />
        </div>
        <p className="power"><b data-power>{powerOf(save.starters.map((id) => map.get(id)!))}</b>팀 전력</p>
      </section>

      <section className="ranks" aria-label="내 순위">
        <div className="row"><h2 data-league-name>{leagueName(groupOf(save))}</h2><button className="linkbtn" onClick={onLeagues} data-leagues-open>리그 고르기</button></div>
        <RankLine save={save} onOpen={onRivals} />
        <button className="rankline daily" onClick={onDaily} data-daily><CalendarDays size={22} aria-hidden /><span className="grow"><b>오늘의 경기</b><small>{done ? `${done.mine} ${done.us}:${done.them} ${done.rival}${done.streak > 1 ? ` · ${done.streak}일 연속` : ""}` : `모두가 같은 팀으로 겨루는 하루 한 판 · ${DAILY_COINS}코인`}</small></span><ChevronRight size={20} aria-hidden /></button>
        <Link className="rankline" href="/versus" data-versus-open><Swords size={22} aria-hidden /><span className="grow"><b>브랜드 맞대결</b><small>두 브랜드를 골라 100판 붙여 보기</small></span><ChevronRight size={20} aria-hidden /></Link>
        <Link className="rankline" href="/finds"><Telescope size={22} aria-hidden /><span className="grow"><b>이번 주 발견</b><small>{fact}</small></span><ChevronRight size={20} aria-hidden /></Link>
        {link ? <button className="rankline small" onClick={onRanking} data-total-rank><span className="grow">{!rank ? "전체 감독 순위 보기" : rank.rank ? <b>전체 감독 중 {rank.rank}위</b> : `전체 감독 순위: ${needMore(rank)}`}</span></button>
          : <p className="muted" data-invite>계정을 만들면 다른 기기에서 이어 하고, {RANK_MIN_GAMES}경기부터 전체 감독 순위에 올라요. <button className="linkbtn" onClick={() => onJoin("signup")} data-signup>계정 만들기</button> <button className="linkbtn" onClick={() => onJoin("login")}>로그인</button></p>}
      </section>

      <section className="box formbox" aria-labelledby="form-h">
        <div className="row"><h2 id="form-h">이번 주 폼 변화</h2><span className="muted">{weekText(snap.week)}</span></div>
        {aceLine && <p className={`ace ${bad ? "bad" : ""}`}>{aceLine}</p>}
        {rows.length === 0 && gone.length === 0 && <p className="muted">능력치가 바뀐 선수가 없어요.</p>}
        <ul>
          {shown.map(({ card, before, after, form }) => (
            <li key={card.id}>
              <Face cat={card.cat} />
              <span className="grow">{card.label}{save.starters.includes(card.id) && <em>선발</em>}{isLoan(card) && <em>임대</em>}</span>
              <span className="nums">{before} → <b className={after < before ? "down" : "up"}>{after}</b></span>
              <FormMark v={form} />
            </li>
          ))}
        </ul>
        {gone.length > 0 && <p className="muted">순위에서 빠진 선수: {gone.slice(0, 5).join(", ")}</p>}
        {rows.length > 3 && <button className="linkbtn" onClick={() => setAll(!all)}>{all ? "접기" : `${rows.length}명 모두 보기`}</button>}
      </section>

      {risers.length > 0 && (
        <section className="box formbox" aria-labelledby="up-h" data-risers>
          <div className="row"><h2 id="up-h">이번 주 급상승 선수</h2><button className="linkbtn" onClick={() => setSheet("loan")}>반값에 임대</button></div>
          <ul>{risers.map((c) => <li key={c.id}><Face cat={c.cat} /><span className="grow">{c.label}<em>{c.team}</em></span><span className="nums up">{c.prev}위 → <b>{c.rank}위</b></span></li>)}</ul>
          <p className="from"><span>{SOURCE} · {weekText(snap.week)}</span>{risers.map((c) => <a key={c.id} className="out" href={genrankCategory(c.cat)} target="_blank" rel="noopener">{c.label} 부문 순위</a>)}</p>
        </section>
      )}

      <section aria-labelledby="team-h">
        <div className="row"><h2 id="team-h">선발</h2><button className="linkbtn" onClick={() => commit(autoDeck(save))}>자동 편성</button></div>
        <Lineup save={save} commit={commit} />
        <p className="muted hint">선수를 누르면 능력치의 이유를 보고 바꿀 수 있어요. <a className="linkbtn" href={brandPath(teamsOf(snap).get(save.team.id) ?? save.team)}>{save.team.name} 기록 모두 보기</a> 벤치: {save.bench.map((id) => map.get(id)!.label).join(", ")}</p>
        <p className="muted hint" data-list>경기 명단 {list.length}명은 실제 선수 {list.length - young}명과 유소년 {young}명이에요.{out.length > 0 && ` 포지션 자리가 차서 빠진 실제 선수: ${out.map((c) => c.label).join(", ")}`}</p>
        <div className="two">
          <button className="btn btn-sub" onClick={() => setSheet("loan")} data-loan>임대 영입 {save.loans.length}/{MAX_LOANS}</button>
          <button className="btn btn-sub" onClick={() => setSheet("team")} data-switch>팀 바꾸기</button>
        </div>
      </section>

      <div className="dock"><button className="btn btn-xl" onClick={onPlay} data-play>{me.rank === 1 ? `방어전: ${target.name}` : `${target.rank}위 ${target.name}에 도전`}</button></div>

      {sheet === "loan" && <Loans save={save} snap={snap} commit={commit} onClose={() => setSheet(null)} />}
      {sheet === "team" && (
        <Sheet title="맡을 팀" onClose={() => setSheet(null)}>
          <div className="grid3">
            {Object.entries(save.unlocked).sort((a, b) => b[1] - a[1]).flatMap(([id]) => {
              const t = teamsOf(snap).get(id);
              return t ? [<button key={id} className="cardbtn" disabled={id === save.team.id} onClick={() => { commit(switchTeam(save, snap, id)); setSheet(null); }}><TeamCard team={t} small tag={id === save.team.id ? "지휘 중" : undefined} /></button>] : [];
            })}
          </div>
          <p className="muted">뽑기에서 새 팀을 데려오면 여기서 갈아탈 수 있어요. 코인과 리그 순위는 그대로예요. 새 팀에 지금 리그의 부문 선수가 없으면 오픈 리그로 옮겨요.</p>
        </Sheet>
      )}
    </>
  );
}

function Loans({ save, snap, commit, onClose }: { save: Save; snap: Snapshot; commit: (v: Save) => void; onClose: () => void }) {
  const [now] = useState(() => Date.now());
  const [view, setView] = useState<CardData | null>(null);
  const map = cardMap(save), mates = save.starters.map((id) => map.get(id)!);
  const risers = risersOf(snap), isUp = (c: CardData) => risers.some((x) => x.id === c.id);
  const today = loanMarket(snap, save, now), market = [...risers.filter((c) => c.teamId !== save.team.id), ...today.filter((c) => !isUp(c))].filter((c) => !save.loans.some((l) => l.id === c.id));
  const full = save.loans.length >= MAX_LOANS;
  return (
    <Sheet title={`임대 영입 ${save.loans.length}/${MAX_LOANS}`} onClose={onClose}>
      {save.loans.length > 0 && (
        <div className="grid3">
          {save.loans.map((c) => <div key={c.id} className="deal"><Card card={c} small loan /><button className="btn btn-sub" onClick={() => commit(loanOut(save, c.id))}>돌려보내기</button></div>)}
        </div>
      )}
      <div className="row"><h3>오늘의 임대 시장</h3><span className="coins"><i aria-hidden />{save.coins}</span></div>
      <p className="muted">{full ? `임대 선수는 ${MAX_LOANS}명까지예요. 한 명을 돌려보내면 새로 데려올 수 있어요.` : "다른 브랜드 팀의 선수예요. 매일 자정에 바뀌어요."}</p>
      <div className="grid3" data-market>
        {market.map((c) => (
          <div key={c.id} className="deal"><button className="cardbtn" onClick={() => setView(c)} aria-label={`${c.team} ${c.label} 자세히`}><Card card={c} small loan /></button><span className="chem">{isUp(c) ? "급상승 반값" : mates.some((x) => linked(c, x)) ? "케미 좋음" : ""}</span><button className="btn" disabled={full || save.coins < loanCost(c, risers)} onClick={() => { const v = loanIn(save, c, risers); if (v) commit(v); }}>{loanCost(c, risers)}코인</button></div>
        ))}
      </div>
      {view && <Detail card={view} mates={mates} loan onClose={() => setView(null)} />}
    </Sheet>
  );
}
