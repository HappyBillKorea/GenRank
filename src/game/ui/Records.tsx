"use client";

import { DEMOTE_AT, PROMOTE_AT, TIERS } from "../config";
import type { Save } from "../save";

const NAME = { win: "승", draw: "무", loss: "패" };
export function Records({ save }: { save: Save }) {
  const { tier, up, down } = save.league;
  const { win, draw, loss } = save.record;
  return (
    <>
      <section className="box league" aria-labelledby="lg-h">
        <h2 id="lg-h" className="title-s">{TIERS[tier]}</h2>
        <ol className="ladder">{TIERS.map((t, i) => <li key={t} className={i === tier ? "on" : i < tier ? "past" : ""}>{t}</li>)}</ol>
        <Points name="승격 포인트" v={up} max={PROMOTE_AT} note={tier === TIERS.length - 1 ? "가장 높은 리그예요" : `다 차면 ${TIERS[tier + 1]}로 승격`} />
        <Points name="강등 포인트" v={down} max={DEMOTE_AT} bad note={tier === 0 ? "가장 낮은 리그라 강등은 없어요" : `다 차면 ${TIERS[tier - 1]}로 강등`} />
        <p className="muted">이기면 승격 +3, 비기면 승격 +1, 지면 강등 +1이에요.</p>
      </section>
      <p className="wdl" data-record><b>{win}</b>승 <b>{draw}</b>무 <b>{loss}</b>패</p>
      {save.history.length === 0 ? <p className="muted">아직 치른 경기가 없어요. 홈에서 경기를 시작해 보세요.</p> : (
        <ul className="hist">
          {save.history.map((h) => (
            <li key={h.at}><span className={`pill ${h.outcome}`}>{NAME[h.outcome]}</span><span className="grow">{h.rival}<small>{h.mine} · {TIERS[h.tier]}{h.derby ? ` · ${h.derby} 더비` : ""} · 감독 평점 {h.rating.toFixed(1)}</small></span><b className="nums">{h.us} : {h.them}</b></li>
          ))}
        </ul>
      )}
    </>
  );
}
function Points({ name, v, max, note, bad }: { name: string; v: number; max: number; note: string; bad?: boolean }) {
  return (
    <div className="points">
      <div className="row"><b>{name}</b><span>{v} / {max}</span></div>
      <div className={`bar ${bad ? "bad" : ""}`} role="progressbar" aria-label={name} aria-valuenow={v} aria-valuemax={max}><i style={{ width: `${(v / max) * 100}%` }} /></div>
      <small className="muted">{note}</small>
    </div>
  );
}
