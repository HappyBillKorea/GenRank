"use client";

import { useState } from "react";
import { TIERS } from "../config";
import { FORMATIONS, type Formation } from "../engine";
import { eun } from "../ko";
import { autoBench, autoDeck, ownedCards, setStarter, weeklyForm, type Save } from "../save";
import { statsOf, type Snapshot } from "../stats";
import { Card, CatIcon, FormMark, nick, weekText } from "./bits";
import { Pitch } from "./Pitch";
import { Sheet } from "./Sheet";

export function Home({ save, snap, commit, onPlay }: { save: Save; snap: Snapshot; commit: (v: Save) => void; onPlay: () => void }) {
  const [out, setOut] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const { rows, ace } = weeklyForm(save);
  const shown = all ? rows : rows.slice(0, 3);
  const outCard = out ? save.owned[out]?.last : null;
  const choices = outCard
    ? ownedCards(save).filter((c) => !save.starters.includes(c.id) && (statsOf(c).pos === "GK") === (statsOf(outCard).pos === "GK"))
        .sort((a, b) => Number(statsOf(b).pos === statsOf(outCard).pos) - Number(statsOf(a).pos === statsOf(outCard).pos) || statsOf(b).base - statsOf(a).base)
    : [];
  const aceLine = ace && (ace.after < ace.before ? `지난주 에이스 ${eun(nick(ace.card.name))} 이번 주 약해졌어요. ${ace.before} → ${ace.after}` : ace.after > ace.before ? `에이스 ${eun(nick(ace.card.name))} 더 세졌어요. ${ace.before} → ${ace.after}` : `에이스 ${eun(nick(ace.card.name))} 이번 주도 그대로 ${ace.after}예요.`);

  return (
    <>
      <section className="box formbox" aria-labelledby="form-h">
        <div className="row"><h2 id="form-h">이번 주 폼 변화</h2><span className="muted">{weekText(snap.week)}</span></div>
        {aceLine && <p className={`ace ${ace!.after < ace!.before ? "bad" : ""}`}>{aceLine}</p>}
        {rows.length === 0 && <p className="muted">능력치가 바뀐 선수가 없어요.</p>}
        <ul>
          {shown.map(({ card, before, after, form }) => (
            <li key={card.id}>
              <CatIcon cat={card.cat} size={20} />
              <span className="grow">{nick(card.name)}{save.starters.includes(card.id) && <em>선발</em>}</span>
              <span className="nums">{before} → <b className={after < before ? "down" : "up"}>{after}</b></span>
              <FormMark v={form} />
            </li>
          ))}
        </ul>
        {rows.length > 3 && <button className="linkbtn" onClick={() => setAll(!all)}>{all ? "접기" : `${rows.length}명 모두 보기`}</button>}
      </section>

      <section aria-labelledby="team-h">
        <div className="row"><h2 id="team-h">내 팀</h2><button className="linkbtn" onClick={() => commit(autoDeck(save))}>자동 편성</button></div>
        <div className="seg" role="group" aria-label="포메이션">
          {(Object.keys(FORMATIONS) as Formation[]).map((f) => (
            <button key={f} aria-pressed={save.formation === f} onClick={() => commit({ ...save, formation: f })}>{FORMATIONS[f].name}<small>{FORMATIONS[f].shape}</small></button>
          ))}
        </div>
        <Pitch save={save} onPick={setOut} />
        <p className="muted hint">선수를 누르면 바꿀 수 있어요. 벤치: {save.bench.map((id) => nick(save.owned[id].last.name)).join(", ")}</p>
      </section>

      <button className="btn btn-xl sticky" onClick={onPlay} data-play>{TIERS[save.league.tier]} 경기 시작</button>

      {outCard && (
        <Sheet title={`${nick(outCard.name)} 대신 넣을 선수`} onClose={() => setOut(null)}>
          {choices.length === 0 ? <p>바꿀 수 있는 카드가 없어요. 뽑기에서 {statsOf(outCard).pos === "GK" ? "골키퍼를" : "선수를"} 더 모아 보세요.</p> : (
            <div className="grid3">
              {choices.map((c) => (
                <button key={c.id} className="cardbtn" onClick={() => { const v = setStarter(save, outCard.id, c.id); commit({ ...v, bench: autoBench(v, v.starters) }); setOut(null); }}><Card card={c} small /></button>
              ))}
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
