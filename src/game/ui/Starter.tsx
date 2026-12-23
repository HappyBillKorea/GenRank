"use client";

import { useEffect, useState } from "react";
import { GAME_NAME, TAGLINE } from "../config";
import { FORMATIONS } from "../engine";
import { starterPack, type Save } from "../save";
import { statsOf, type CardData, type Snapshot } from "../stats";
import { Card, Source } from "./bits";
import { Pitch } from "./Pitch";

const FLIP_MS = 260;

/** 첫 접속: 설명 없이 스타터 팩 → 카드 뒤집기 → 자동 포메이션 → 첫 경기 */
export function Starter({ snap, onOpen, onPlay }: { snap: Snapshot; onOpen: (c: CardData[]) => Save; onPlay: (v: Save) => void }) {
  const [cards, setCards] = useState<CardData[]>([]);
  const [save, setSave] = useState<Save | null>(null);
  const [flipped, setFlipped] = useState(0);
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!cards.length || flipped > cards.length) return;
    const id = setTimeout(() => setFlipped((n) => n + 1), flipped === 0 ? 500 : flipped === cards.length ? 1100 : FLIP_MS);
    return () => clearTimeout(id);
  }, [cards, flipped]);
  const done = cards.length > 0 && flipped > cards.length;
  useEffect(() => {
    if (!done || !save) return;
    const id = setTimeout(() => (left === 0 ? onPlay(save) : setLeft((n) => (n ?? 5) - 1)), left === null ? 0 : 1000);
    return () => clearTimeout(id);
  }, [done, left, save, onPlay]);

  const open = () => {
    const c = starterPack(snap, Math.random);
    setCards(c);
    setSave(onOpen(c));
  };

  if (!cards.length)
    return (
      <main className="splash intro">
        <h1 className="title">{GAME_NAME}</h1>
        <p className="lead">{TAGLINE}</p>
        <button className="pack" onClick={open} aria-label="스타터 팩 뜯기">
          <span className="pack-n">11</span>
          <span>스타터 팩</span>
        </button>
        <button className="btn btn-xl" onClick={open} data-open>11장 뜯고 첫 경기 가기</button>
        <Source snap={snap} />
      </main>
    );
  if (done && save)
    return (
      <main className="splash">
        <h2 className="title-s">{FORMATIONS[save.formation].name} 포메이션으로 짰어요</h2>
        <Pitch save={save} />
        <button className="btn btn-xl" onClick={() => onPlay(save)} data-first>첫 경기 시작{left != null ? ` ${left}` : ""}</button>
        <Source snap={snap} />
      </main>
    );
  return (
    <main className="splash" onClick={() => setFlipped(cards.length)}>
      <h2 className="title-s">내 선수 {Math.min(flipped, cards.length)} / {cards.length}</h2>
      <div className="flip-grid">
        {cards.map((c, i) => (
          <div key={c.id} className={`flip ${i < flipped ? "on" : ""} f-${statsOf(c).rarity}`}>
            <div className="flip-in">
              <div className="flip-back" aria-hidden />
              <div className="flip-front" aria-hidden={i >= flipped}><Card card={c} small /></div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
