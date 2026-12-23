"use client";

import { Banknote, Building2, Car, CarFront, Clapperboard, Coffee, Cookie, CreditCard, Dumbbell, FerrisWheel, Footprints, Gamepad2, Landmark, LineChart, MonitorPlay, Package, Plane, PlugZap, Server, Shield, ShieldCheck, ShoppingBag, ShoppingCart, Signal, Smartphone, Soup, BookOpen, TicketsPlane, Utensils, type LucideIcon } from "lucide-react";
import { DISCLAIMER, POS_NAME, POS_SHORT, RARITY_NAME, SOURCE } from "../config";
import { statsOf, type CardData, type Snapshot } from "../stats";

const ICONS: Record<string, LucideIcon> = {
  "services-restaurant-brands": Utensils, "places-cafes": Coffee, "products-food-instant": Soup, "products-food-snacks": Cookie,
  "software-ecommerce-shopping": ShoppingCart, "products-fashion-shoes": Footprints, "products-fashion-activewear": Dumbbell, "products-fashion-bags": ShoppingBag,
  "content-gaming-mobile": Smartphone, "content-gaming-pc": Gamepad2, "content-film-korean": Clapperboard, "content-webtoons": BookOpen,
  "software-entertainment-videostreaming": MonitorPlay, "services-travel-airlines": Plane, "services-travel-booking": TicketsPlane, "places-entertainment": FerrisWheel,
  "services-financial-banks": Banknote, "services-financial-insurance": ShieldCheck, "services-financial-investing": LineChart, "services-financial-payments": CreditCard,
  "services-telecom-mobile": Signal, "products-vehicles-cars": Car, "products-vehicles-ev": CarFront,
  "orgs-government": Landmark, "services-logistics-courier": Package, "services-auto-ev-charging": PlugZap, "services-home-security": Shield, "services-hosting": Server,
};
export function CatIcon({ cat, size = 24 }: { cat: string; size?: number }) {
  const I = ICONS[cat] ?? Building2;
  return <I size={size} strokeWidth={2.2} aria-hidden />;
}

/** 화면에 쓰는 짧은 이름: 뒤에 붙은 괄호 설명을 뗀다 */
export const nick = (name: string) => {
  const s = name.replace(/\s*\([^()]*\)\s*$/, "").trim();
  return s.length >= 2 ? s : name;
};

export function FormMark({ v }: { v: number }) {
  return <span className={`form ${v > 0 ? "up" : v < 0 ? "down" : ""}`} aria-label={`컨디션 ${v > 0 ? "+" : ""}${v}`}>{v > 0 ? `▲${v}` : v < 0 ? `▼${-v}` : "–"}</span>;
}

/** 카테고리 선수 그림. 같은 카테고리의 브랜드는 같은 그림을 쓰고 이름과 희귀도 색으로 구분한다. */
export const artOf = (cat: string, small?: boolean) => `/art/${cat}${small ? "-s" : ""}.webp`;
export function Face({ cat }: { cat: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림
  return <img src={artOf(cat, true)} alt="" width={96} height={96} draggable={false} className="face" />;
}

/** 선수 카드. 로고 없이 이름 · 카테고리 선수 그림 · 희귀도 색으로만 만든다. */
export function Card({ card, small }: { card: CardData; small?: boolean }) {
  const s = statsOf(card);
  return (
    <div className={`card r-${s.rarity} ${small ? "card-s" : ""}`} data-card={card.id}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
      <img className="card-art" src={artOf(card.cat)} alt="" loading="lazy" draggable={false} />
      <div className="card-in">
        <div className="card-top"><span className="card-ovr">{s.base}</span><span className="card-pos">{small ? POS_SHORT[s.pos] : POS_NAME[s.pos]}</span></div>
        <div>
          <div className="card-name">{nick(card.name)}</div>
          <dl className="card-stats">
            <div><dt>{small ? "공" : "공격"}</dt><dd>{s.atk}</dd></div>
            <div><dt>{small ? "수" : "수비"}</dt><dd>{s.def}</dd></div>
            <div><dt>{small ? "체" : "체력"}</dt><dd>{s.sta}</dd></div>
          </dl>
          <div className="card-foot"><span>{RARITY_NAME[s.rarity]}</span><FormMark v={s.form} /></div>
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
