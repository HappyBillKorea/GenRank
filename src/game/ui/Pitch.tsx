"use client";

import { arrange } from "../engine";
import type { Save } from "../save";
import { statsOf } from "../stats";
import { spots } from "../layout";
import { Face, FormMark, nick } from "./bits";

/** 내 팀 포메이션. onPick 이 있으면 선수를 눌러 바꿀 수 있다. */
export function Pitch({ save, onPick }: { save: Save; onPick?: (id: string) => void }) {
  const field = arrange(save.starters.map((id) => ({ card: save.owned[id].last, sta: 100 })), save.formation);
  const at = spots(field.map((p) => p.role));
  return (
    <div className="pitch pitch-home">
      {field.map(({ card }, i) => {
        const s = statsOf(card);
        const body = (
          <>
            <span className={`disc r-${s.rarity}`}><Face cat={card.cat} /><b>{s.base}</b></span>
            <span className="tok-name">{nick(card.name)}</span>
            <FormMark v={s.form} />
          </>
        );
        const style = { left: `${at[i].x}%`, top: `${at[i].y}%` };
        return onPick ? (
          <button key={card.id} className="tok" style={style} onClick={() => onPick(card.id)} aria-label={`${card.name} 바꾸기`} data-starter={card.id}>{body}</button>
        ) : (
          <div key={card.id} className="tok" style={style}>{body}</div>
        );
      })}
    </div>
  );
}
