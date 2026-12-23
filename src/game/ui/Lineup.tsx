"use client";

import { useState } from "react";
import { careersOf } from "../career";
import { FORMATIONS, type Formation } from "../engine";
import { cardMap, setStarter, squadOf, type Save } from "../save";
import { statsOf } from "../stats";
import { Card } from "./bits";
import { Detail } from "./Detail";
import { Pitch } from "./Pitch";
import { Sheet } from "./Sheet";

/** 선발 편성: 포메이션을 고르고, 선수를 눌러 근거를 보고 바꾼다. 홈과 경기 전 화면이 함께 쓴다. */
export function Lineup({ save, commit }: { save: Save; commit: (v: Save) => void }) {
  const [view, setView] = useState<string | null>(null);
  const [out, setOut] = useState<string | null>(null);
  const map = cardMap(save), isLoan = (id: string) => save.loans.some((l) => l.id === id);
  const seen = view ? map.get(view) : null, outCard = out ? map.get(out) : null;
  const career = seen && careersOf(save.matches, save.team.id).find((c) => c.name === seen.label);
  const same = (id: string) => Number(statsOf(map.get(id)!).pos === statsOf(outCard!).pos);
  const choices = outCard ? squadOf(save).filter((c) => !save.starters.includes(c.id) && (statsOf(c).pos === "GK") === (statsOf(outCard).pos === "GK")).sort((a, b) => same(b.id) - same(a.id) || statsOf(b).base - statsOf(a).base) : [];
  return (
    <>
      <div className="seg" role="group" aria-label="포메이션">
        {(Object.keys(FORMATIONS) as Formation[]).map((f) => (
          <button key={f} aria-pressed={save.formation === f} onClick={() => commit({ ...save, formation: f })} data-form={f}>{FORMATIONS[f].name}<small>{FORMATIONS[f].shape}</small></button>
        ))}
      </div>
      <Pitch save={save} onPick={setView} />
      {seen && (
        <Detail card={seen} loan={isLoan(seen.id)} mates={save.starters.flatMap((id) => (id === seen.id ? [] : [map.get(id)!]))} onClose={() => setView(null)}>
          {career && <p className="career" data-career>{career.title && <b>{career.title}</b>}통산 {career.goals}골 · {career.games}경기에서 득점</p>}
          <button className="btn btn-xl" onClick={() => { setOut(seen.id); setView(null); }} data-swap>다른 선수로 바꾸기</button>
        </Detail>
      )}
      {outCard && (
        <Sheet title={`${outCard.label} 대신 넣을 선수`} onClose={() => setOut(null)}>
          {choices.length === 0 ? <p>바꿀 선수가 없어요. 임대 영입에서 {statsOf(outCard).pos === "GK" ? "골키퍼를" : "선수를"} 데려올 수 있어요.</p> : (
            <div className="grid3">
              {choices.map((c) => (
                <button key={c.id} className="cardbtn" onClick={() => { commit(setStarter(save, outCard.id, c.id)); setOut(null); }}><Card card={c} small loan={isLoan(c.id)} /><Extra id={c.id} save={save} /></button>
              ))}
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
/** 작은 카드에는 없는 능력치. 약점 공략에 맞는 선수를 고를 때 본다. */
function Extra({ id, save }: { id: string; save: Save }) {
  const c = cardMap(save).get(id)!, s = statsOf(c);
  return <small className="extra">{c.youth ? "유소년" : [`체력 ${s.sta}`, s.pass != null && `패스 ${s.pass}`].filter(Boolean).join(" · ")}</small>;
}
