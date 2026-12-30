"use client";

import { POS_NAME } from "../config";
import { reasons, summary, traitsOf } from "../evidence";
import { statsOf, type CardData } from "../stats";
import { Card, CatFrom } from "./bits";
import { Sheet } from "./Sheet";

/** 선수 상세: 능력치마다 왜 그 숫자인지 쉬운 문장으로 보여 준다. */
export function Detail({ card, mates = [], loan, onClose, children }: { card: CardData; mates?: CardData[]; loan?: boolean; onClose: () => void; children?: React.ReactNode }) {
  const s = statsOf(card), traits = traitsOf(card, mates);
  return (
    <Sheet title={card.youth ? card.label : `${card.team} ${card.label} 부문`} onClose={onClose}>
      <div className="detail" data-detail>
        <Card card={card} loan={loan} />
        <div className="detail-side">
          <p className="detail-sum">{summary(card)}</p>
          {traits.map((t) => <p key={t.trait} className={`trait t-${t.trait}`}><b>{t.name}</b>{t.why}</p>)}
        </div>
      </div>
      {card.youth ? (
        <p className="muted">{POS_NAME[s.pos]} 자리를 채우려고 올라온 선수예요. 실제 브랜드 기록이 아니라서 체력, 패스 같은 능력치가 없어요.</p>
      ) : (
        <ul className="reasons">{reasons(card).map((r) => <li key={r.stat}><span>{r.stat}</span><b>{r.value}</b><p>{r.why}</p></li>)}</ul>
      )}
      {!card.youth && <CatFrom card={card} />}
      {children}
    </Sheet>
  );
}
