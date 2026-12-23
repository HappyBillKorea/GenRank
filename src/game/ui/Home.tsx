"use client";

import { useState } from "react";
import { RANK_MIN_GAMES } from "../../config/account";
import { DEPTH_NAME, MAX_LOANS } from "../config";
import { FORMATIONS, type Formation } from "../engine";
import { eun } from "../ko";
import { autoDeck, cardMap, depthOf, loanCost, loanIn, loanMarket, loanOut, powerOf, setStarter, squadOf, switchTeam, weeklyForm, type Save } from "../save";
import { ladder } from "../season";
import { linked, statsOf, teamsOf, type CardData, type Snapshot } from "../stats";
import type { Account } from "./account";
import { Card, Depth, Face, FormMark, TeamCard, weekText } from "./bits";
import { Detail } from "./Detail";
import { RankLine } from "./League";
import { Pitch } from "./Pitch";
import { needMore } from "./Ranking";
import { Sheet } from "./Sheet";

export function Home({ save, snap, commit, onPlay, onRivals, account, onRanking, onJoin }: { save: Save; snap: Snapshot; commit: (v: Save) => void; onPlay: () => void; onRivals: () => void; account: Account; onRanking: () => void; onJoin: (m: "signup" | "login") => void }) {
  const [view, setView] = useState<string | null>(null);
  const [out, setOut] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"loan" | "team" | null>(null);
  const [all, setAll] = useState(false);
  const { rows, ace, gone, goneAce } = weeklyForm(save);
  const shown = all ? rows : rows.slice(0, 3);
  const map = cardMap(save), isLoan = (c: CardData) => save.loans.some((l) => l.id === c.id);
  const outCard = out ? map.get(out) : null;
  const choices = outCard
    ? squadOf(save).filter((c) => !save.starters.includes(c.id) && (statsOf(c).pos === "GK") === (statsOf(outCard).pos === "GK"))
        .sort((a, b) => Number(statsOf(b).pos === statsOf(outCard).pos) - Number(statsOf(a).pos === statsOf(outCard).pos) || statsOf(b).base - statsOf(a).base)
    : [];
  const aceLine = goneAce ? `지난주 에이스 ${goneAce} 부문이 이번 주 순위에서 빠졌어요.`
    : ace && (ace.after < ace.before ? `지난주 에이스 ${eun(`${ace.card.label} 부문`)} 이번 주 약해졌어요. ${ace.before} → ${ace.after}` : ace.after > ace.before ? `에이스 ${eun(`${ace.card.label} 부문`)} 더 세졌어요. ${ace.before} → ${ace.after}` : `에이스 ${eun(`${ace.card.label} 부문`)} 이번 주도 그대로 ${ace.after}예요.`);
  const { me, target } = ladder(save.league.season, save.team.name), { link, rank } = account;
  const bad = !!goneAce || (!!ace && ace.after < ace.before);

  return (
    <>
      <section className="clubhead" aria-label="내 팀">
        <div className="grow">
          <h2 className="club" data-club>{save.team.name}</h2>
          <p className="muted">선수층 {save.cards.length}명 · {DEPTH_NAME[depthOf(save.cards.length)]}</p>
          <Depth cards={save.cards} />
        </div>
        <p className="power"><b data-power>{powerOf(save.starters.map((id) => map.get(id)!))}</b>팀 전력</p>
      </section>

      <section className="ranks" aria-label="내 순위">
        <RankLine save={save} onOpen={onRivals} />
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

      <section aria-labelledby="team-h">
        <div className="row"><h2 id="team-h">선발</h2><button className="linkbtn" onClick={() => commit(autoDeck(save))}>자동 편성</button></div>
        <div className="seg" role="group" aria-label="포메이션">
          {(Object.keys(FORMATIONS) as Formation[]).map((f) => (
            <button key={f} aria-pressed={save.formation === f} onClick={() => commit({ ...save, formation: f })}>{FORMATIONS[f].name}<small>{FORMATIONS[f].shape}</small></button>
          ))}
        </div>
        <Pitch save={save} onPick={setView} />
        <p className="muted hint">선수를 누르면 능력치의 이유를 보고 바꿀 수 있어요. 벤치: {save.bench.map((id) => map.get(id)!.label).join(", ")}</p>
        <div className="two">
          <button className="btn btn-sub" onClick={() => setSheet("loan")} data-loan>임대 영입 {save.loans.length}/{MAX_LOANS}</button>
          <button className="btn btn-sub" onClick={() => setSheet("team")} data-switch>팀 바꾸기</button>
        </div>
      </section>

      <button className="btn btn-xl sticky" onClick={onPlay} data-play>{me.rank === 1 ? `방어전: ${target.name}` : `${target.rank}위 ${target.name}에 도전`}</button>

      {view && map.get(view) && (
        <Detail card={map.get(view)!} loan={isLoan(map.get(view)!)} mates={save.starters.flatMap((id) => (id === view ? [] : [map.get(id)!]))} onClose={() => setView(null)}>
          <button className="btn btn-xl" onClick={() => { setOut(view); setView(null); }} data-swap>다른 선수로 바꾸기</button>
        </Detail>
      )}
      {outCard && (
        <Sheet title={`${outCard.label} 대신 넣을 선수`} onClose={() => setOut(null)}>
          {choices.length === 0 ? <p>바꿀 선수가 없어요. 임대 영입에서 {statsOf(outCard).pos === "GK" ? "골키퍼를" : "선수를"} 데려올 수 있어요.</p> : (
            <div className="grid3">
              {choices.map((c) => (
                <button key={c.id} className="cardbtn" onClick={() => { commit(setStarter(save, outCard.id, c.id)); setOut(null); }}><Card card={c} small loan={isLoan(c)} /></button>
              ))}
            </div>
          )}
        </Sheet>
      )}
      {sheet === "loan" && <Loans save={save} snap={snap} commit={commit} onClose={() => setSheet(null)} />}
      {sheet === "team" && (
        <Sheet title="맡을 팀" onClose={() => setSheet(null)}>
          <div className="grid3">
            {Object.entries(save.unlocked).sort((a, b) => b[1] - a[1]).flatMap(([id]) => {
              const t = teamsOf(snap).get(id);
              return t ? [<button key={id} className="cardbtn" disabled={id === save.team.id} onClick={() => { commit(switchTeam(save, snap, id)); setSheet(null); }}><TeamCard team={t} small tag={id === save.team.id ? "지휘 중" : undefined} /></button>] : [];
            })}
          </div>
          <p className="muted">뽑기에서 새 팀을 데려오면 여기서 갈아탈 수 있어요. 코인과 리그 순위는 그대로예요.</p>
        </Sheet>
      )}
    </>
  );
}

function Loans({ save, snap, commit, onClose }: { save: Save; snap: Snapshot; commit: (v: Save) => void; onClose: () => void }) {
  const [now] = useState(() => Date.now());
  const [view, setView] = useState<CardData | null>(null);
  const map = cardMap(save), mates = save.starters.map((id) => map.get(id)!);
  const market = loanMarket(snap, save, now).filter((c) => !save.loans.some((l) => l.id === c.id));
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
          <div key={c.id} className="deal"><button className="cardbtn" onClick={() => setView(c)} aria-label={`${c.team} ${c.label} 자세히`}><Card card={c} small loan /></button><span className="chem">{mates.some((x) => linked(c, x)) ? "케미 좋음" : ""}</span><button className="btn" disabled={full || save.coins < loanCost(c)} onClick={() => { const v = loanIn(save, c); if (v) commit(v); }}>{loanCost(c)}코인</button></div>
        ))}
      </div>
      {view && <Detail card={view} mates={mates} loan onClose={() => setView(null)} />}
    </Sheet>
  );
}
