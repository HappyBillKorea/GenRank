"use client";

import { useState } from "react";
import { DUPLICATE_COINS, ODDS, PULL_COST, RARITIES, RARITY_NAME } from "../config";
import { freeReady, pull, type Save } from "../save";
import { statsOf, type CardData, type Snapshot } from "../stats";
import { Card } from "./bits";

export function Gacha({ save, snap, commit }: { save: Save; snap: Snapshot; commit: (v: Save) => void }) {
  const [got, setGot] = useState<{ card: CardData; duplicate: boolean; n: number } | null>(null);
  const [now] = useState(() => Date.now());
  const free = freeReady(save, now);
  const can = free || save.coins >= PULL_COST;
  const draw = () => {
    const r = pull(save, snap, Date.now(), Math.random);
    if (!r) return;
    commit(r.save);
    setGot({ card: r.card, duplicate: r.duplicate, n: (got?.n ?? 0) + 1 });
  };
  const rarity = got && statsOf(got.card).rarity;
  return (
    <>
      <section className="stage" aria-live="polite">
        {got ? (
          <div key={got.n} className={`flip big auto f-${rarity}`} data-reveal>
            <div className="flip-in"><div className="flip-back" aria-hidden /><div className="flip-front"><Card card={got.card} tag={got.duplicate ? undefined : "NEW"} /></div></div>
          </div>
        ) : (
          <button className="pack" onClick={draw} disabled={!can}><span className="pack-n">1</span><span>선수 팩</span></button>
        )}
        <p className={`stage-msg ${got ? "late" : ""}`} key={got?.n ?? 0}>{got ? (got.duplicate ? `이미 있는 선수라 ${DUPLICATE_COINS}코인으로 돌려받았어요` : `${RARITY_NAME[rarity!]} 선수가 들어왔어요`) : free ? "오늘의 무료 뽑기가 남아 있어요" : "경기에서 이기면 코인을 많이 받아요"}</p>
      </section>
      <button className="btn btn-xl" onClick={draw} disabled={!can} data-pull>{free ? "오늘의 무료 뽑기" : can ? `${PULL_COST}코인으로 뽑기` : `${PULL_COST - save.coins}코인 모자라요`}</button>
      <section className="box" aria-labelledby="odds-h">
        <h2 id="odds-h">뽑기 확률</h2>
        <ul className="odds">
          {RARITIES.map((r) => <li key={r}><span className={`swatch r-${r}`} />{RARITY_NAME[r]}<b>{ODDS[r]}%</b></li>)}
        </ul>
        <p className="muted">같은 등급 안에서는 확률이 모두 같아요. 무료 뽑기는 매일 자정에 한 번 다시 생겨요.</p>
      </section>
    </>
  );
}
