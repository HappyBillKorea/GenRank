"use client";

import { DISCLAIMER, DEPTH_NAME, POS_NAME, POS_SHORT, RARITY_NAME, SOURCE } from "../config";
import { depthOf, headcount, teamPower } from "../save";
import { statsOf, type BrandTeam, type CardData, type Snapshot } from "../stats";
import { artKey, CatIcon } from "./icons";

export function FormMark({ v }: { v: number }) {
  return <span className={`form ${v > 0 ? "up" : v < 0 ? "down" : ""}`} aria-label={`컨디션 ${v > 0 ? "+" : ""}${v}`}>{v > 0 ? `▲${v}` : v < 0 ? `▼${-v}` : "–"}</span>;
}

/** 카테고리를 상징하는 선수 그림. 유소년은 무늬 없는 회색 선수다. */
export const artOf = (cat: string, small?: boolean) => `/art/${artKey(cat)}${small ? "-s" : ""}.webp`;
export function Face({ cat }: { cat: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림
  return <img src={artOf(cat, true)} alt="" width={96} height={96} draggable={false} className="face" />;
}

/** 선수 카드 = 브랜드의 카테고리 기록. 로고 없이 부문 이름 · 카테고리 아이콘과 그림 · 희귀도 색으로만 만든다. */
export function Card({ card, small, loan }: { card: CardData; small?: boolean; loan?: boolean }) {
  const s = statsOf(card);
  return (
    <div className={`card r-${s.rarity} ${small ? "card-s" : ""}`} data-card={card.id} data-youth={card.youth ? "" : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
      <img className="card-art" src={artOf(card.cat)} alt="" loading="lazy" draggable={false} />
      <div className="card-in">
        <div className="card-top"><span className="card-ovr">{s.base}</span><span className="card-pos">{small ? POS_SHORT[s.pos] : POS_NAME[s.pos]}<CatIcon cat={card.cat} size={small ? 15 : 24} /></span></div>
        <div>
          {loan && <span className="card-loan">임대 · {card.team}</span>}
          <div className="card-name">{card.youth ? card.label : `${card.label} 부문`}</div>
          <dl className="card-stats">
            <div><dt>{small ? "공" : "공격"}</dt><dd>{s.atk}</dd></div>
            <div><dt>{small ? "수" : "수비"}</dt><dd>{s.def}</dd></div>
            {!card.youth && <div><dt>{small ? "체" : "체력"}</dt><dd>{s.sta}</dd></div>}
          </dl>
          {!small && (s.chance != null || s.pass != null || s.growth != null) && (
            <dl className="card-stats">
              {s.chance != null && <div><dt>찬스</dt><dd>{s.chance}</dd></div>}
              {s.pass != null && <div><dt>패스</dt><dd>{s.pass}</dd></div>}
              {s.growth != null && <div><dt>성장</dt><dd>{s.growth}</dd></div>}
            </dl>
          )}
          <div className="card-foot"><span>{RARITY_NAME[s.rarity]}</span><FormMark v={s.form} /></div>
        </div>
      </div>
    </div>
  );
}

/** "실제 선수 8명 · 유소년 4명". 선수층이 나오는 모든 화면이 이 글을 쓴다. */
export const countText = (real: number, youth: number, loan = 0) => [`실제 선수 ${real}명`, loan > 0 && `임대 ${loan}명`, `유소년 ${youth}명`].filter(Boolean).join(" · ");
export const teamCount = (t: BrandTeam) => { const n = headcount(t.cards, t.id, t.name); return countText(n.real, n.youth); };

/** 선수층: 실제 카테고리 카드 한 장이 점 하나. 색은 그 카드의 희귀도 */
export function Depth({ cards }: { cards: CardData[] }) {
  return (
    <span className="depth" role="img" aria-label={`실제 선수 ${cards.length}명`}>
      {cards.slice(0, 24).map((c) => <i key={c.id} className={`r-${statsOf(c).rarity}`} />)}
    </span>
  );
}

/** 팀 카드. 그림은 간판 선수(순위가 가장 높은 카테고리)다. */
export function TeamCard({ team, small, tag }: { team: BrandTeam; small?: boolean; tag?: string }) {
  const d = depthOf(team.cards.length);
  return (
    <div className={`card team d-${d} ${small ? "card-s" : ""}`} data-team={team.id}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
      <img className="card-art" src={artOf(team.cards[0].cat)} alt="" loading="lazy" draggable={false} />
      <div className="card-in">
        <div className="card-top"><span className="card-ovr">{teamPower(team)}</span><span className="card-pos">{tag ?? DEPTH_NAME[d]}</span></div>
        <div>
          <div className="card-name">{team.name}</div>
          <div className="card-foot"><span>{teamCount(team).replaceAll("명", "").replace("실제 선수", "실제")}</span></div>
          <Depth cards={team.cards} />
        </div>
      </div>
    </div>
  );
}

export const weekText = (w: string) => `${Number(w.slice(5, 7))}월 ${Number(w.slice(8, 10))}일 주 측정`;
export function Source({ snap }: { snap: Snapshot }) {
  return (
    <footer className="source">
      <p><a href="https://www.genrank.com" target="_blank" rel="noopener">{SOURCE}</a> · {snap.week.slice(0, 4)}년 {weekText(snap.week)}{snap.stale ? " (새 측정 받는 중)" : ""}</p>
      <p>{DISCLAIMER}. 능력치는 게임 규칙으로 계산한 값이에요.</p>
    </footer>
  );
}
