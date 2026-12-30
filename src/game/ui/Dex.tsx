"use client";

import { useState } from "react";
import { POS_NAME, POS_SHORT, positionOf, type Pos } from "../config";
import { collectable, switchTeam, type Save } from "../save";
import { type BrandTeam, type CardData, type Snapshot } from "../stats";
import { artOf, Card, Depth, TeamCard, teamCount } from "./bits";
import { Detail } from "./Detail";
import { CatIcon } from "./icons";
import { Sheet } from "./Sheet";

export function Dex({ save, snap, commit }: { save: Save; snap: Snapshot; commit: (v: Save) => void }) {
  const [pos, setPos] = useState<Pos | null>(null);
  const [open, setOpen] = useState<BrandTeam | null>(null);
  const [view, setView] = useState<CardData | null>(null);
  const teams = collectable(snap);
  const got = teams.filter((t) => save.unlocked[t.id]).length;
  return (
    <>
      <section className="album"><h2>도감</h2><p data-dex><b>{got}</b> / {teams.length} 팀</p>
        <span className="album-bar" role="progressbar" aria-valuemin={0} aria-valuemax={teams.length} aria-valuenow={got} aria-label="모은 팀"><i style={{ width: `${(got / teams.length) * 100}%` }} /></span>
      </section>
      <p className="muted">여러 카테고리 순위에 오른 브랜드일수록 선수층이 두꺼워요. 점 하나가 실제 순위 기록 하나예요.</p>
      <div className="seg" role="group" aria-label="포지션">
        <button aria-pressed={!pos} onClick={() => setPos(null)}>전체</button>
        {(Object.keys(POS_NAME) as Pos[]).map((p) => <button key={p} aria-pressed={pos === p} onClick={() => setPos(p)}>{POS_NAME[p]}</button>)}
      </div>
      {snap.cats.filter((c) => !pos || positionOf(c.key) === pos).map((c) => {
        const list = teams.filter((t) => t.cards.some((x) => x.cat === c.key)).sort((a, b) => Number(!!save.unlocked[b.id]) - Number(!!save.unlocked[a.id]) || b.cards.length - a.cards.length);
        if (!list.length) return null;
        const have = list.filter((t) => save.unlocked[t.id]).length;
        return (
          <section key={c.key} className="dexcat" aria-label={c.name}>
            <div className="row">
              <h3><CatIcon cat={c.key} size={20} />{c.name}<small>{POS_SHORT[positionOf(c.key)]}</small></h3>
              {have === list.length ? <span className="stamp">완성</span> : <span className="muted nums">{have} / {list.length}</span>}
            </div>
            <div className="dexrow">
              {list.map((t) => save.unlocked[t.id] ? (
                <button key={t.id} className="cardbtn" onClick={() => setOpen(t)}><TeamCard team={t} small /></button>
              ) : (
                <div key={t.id} className="shade" role="img" aria-label={`아직 못 모은 팀, ${teamCount(t)}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
                  <img src={artOf(t.cards[0].cat)} alt="" loading="lazy" />
                  <div><span>?</span><small>실제 선수 {t.cards.length}명</small></div>
                </div>
              ))}
            </div>
          </section>
        );
      })}
      {open && (
        <Sheet title={open.name} onClose={() => setOpen(null)}>
          <p className="muted">{open.cards.length}개 카테고리 순위에 올라 실제 선수가 {open.cards.length}명이에요. {teamCount(open)}</p>
          <Depth cards={open.cards} />
          <div className="grid3">{open.cards.map((c) => <button key={c.id} className="cardbtn" onClick={() => setView(c)} aria-label={`${c.label} 자세히`}><Card card={c} small /></button>)}</div>
          {view && <Detail card={view} onClose={() => setView(null)} />}
          {open.id !== save.team.id && <button className="btn btn-xl" onClick={() => { commit(switchTeam(save, snap, open.id)); setOpen(null); }}>이 팀 맡기</button>}
        </Sheet>
      )}
    </>
  );
}
