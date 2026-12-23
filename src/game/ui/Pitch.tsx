"use client";

import { arrange } from "../engine";
import { spots } from "../layout";
import { cardMap, type Save } from "../save";
import { statsOf } from "../stats";
import { Face, FormMark } from "./bits";

/** 내 팀 포메이션. onPick 이 있으면 선수를 눌러 바꿀 수 있다. */
export function Pitch({ save, onPick }: { save: Save; onPick?: (id: string) => void }) {
  const m = cardMap(save);
  const field = arrange(save.starters.map((id) => ({ card: m.get(id)!, sta: 100 })), save.formation);
  const at = spots(field.map((p) => p.role));
  return (
    <div className="pitch pitch-home">
      {field.map(({ card }, i) => {
        const s = statsOf(card), loan = save.loans.some((c) => c.id === card.id);
        const body = (
          <>
            <span className={`disc r-${s.rarity}`}><Face cat={card.cat} /><b>{s.base}</b></span>
            <span className="tok-name">{card.label}</span>
            <span className="tok-sub">{card.youth ? "유소년" : loan ? `임대 · ${card.team}` : <FormMark v={s.form} />}</span>
          </>
        );
        const style = { left: `${at[i].x}%`, top: `${at[i].y}%` };
        return onPick ? (
          <button key={card.id} className="tok" style={style} onClick={() => onPick(card.id)} aria-label={`${card.label} 바꾸기`} data-starter={card.id}>{body}</button>
        ) : (
          <div key={card.id} className="tok" style={style}>{body}</div>
        );
      })}
    </div>
  );
}
