"use client";

import { useState } from "react";
import { POS_NAME, POS_SHORT, positionOf, type Pos } from "../config";
import { ownedCards, poolOf, type Save } from "../save";
import type { CardData, Snapshot } from "../stats";
import { artOf, Card, CatIcon } from "./bits";

export function Dex({ save, snap }: { save: Save; snap: Snapshot }) {
  const [pos, setPos] = useState<Pos | null>(null);
  const pool = poolOf(snap);
  const mine = ownedCards(save);
  const inPool = new Set(pool.map((c) => c.id));
  const have = pool.filter((c) => save.owned[c.id]).length;
  return (
    <>
      <div className="row"><h2>도감</h2><b className="big" data-dex>{have} / {pool.length}</b></div>
      <div className="seg" role="group" aria-label="포지션">
        <button aria-pressed={!pos} onClick={() => setPos(null)}>전체</button>
        {(Object.keys(POS_NAME) as Pos[]).map((p) => <button key={p} aria-pressed={pos === p} onClick={() => setPos(p)}>{POS_NAME[p]}</button>)}
      </div>
      {snap.cats.filter((c) => !pos || positionOf(c.key) === pos).map((c) => {
        const slots = pool.filter((x) => x.cat === c.key);
        const got = slots.filter((x) => save.owned[x.id]);
        const extra: CardData[] = mine.filter((x) => x.cat === c.key && !inPool.has(x.id));
        const full = got.length === slots.length;
        return (
          <section key={c.key} className={`dexcat ${full ? "full" : ""}`} aria-label={c.name}>
            <div className="row">
              <h3><CatIcon cat={c.key} size={20} />{c.name}<small>{POS_SHORT[positionOf(c.key)]}</small></h3>
              {full ? <span className="stamp">완성</span> : <span className="muted">{got.length} / {slots.length}</span>}
            </div>
            <div className="dexrow">
              {[...got, ...extra].map((x) => <Card key={x.id} card={x} small />)}
              {Array.from({ length: slots.length - got.length }, (_, i) => <div key={i} className="shade" role="img" aria-label="아직 못 모은 선수">
                  {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
                  <img src={artOf(c.key)} alt="" loading="lazy" />
                  <span>?</span>
                </div>)}
            </div>
          </section>
        );
      })}
    </>
  );
}
