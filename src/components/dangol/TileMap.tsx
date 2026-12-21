"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, MapPinned, Sprout } from "lucide-react";
import { categoryQuery, EMPTY_DONG, findInDongHref, rankText, tileLegend, tileLevel, type AiStatus } from "@/lib/dangol-core";
import { AiBadge } from "@/components/dangol/AiBadge";
import { foodCategory } from "@/config/food";

// 단골집 지도: 행정구역 타일에 "찍힌 단골집 수"를 색으로 보여 준다.
// 가게의 주소는 모른다. 그래서 가게 위치인 척하는 핀은 찍지 않는다. 타일은 구역의 경계일 뿐이다.
// 내 단골집을 찍으면 그 "동"의 가운데에 점 하나와 퍼지는 물결을 그린다. 동 단위 표시이고, 화면에도 그렇게 적는다.
// 색만으로 구분하지 않도록 지도 아래에 같은 내용을 글자 목록(이름 + 숫자)으로 함께 둔다.
// 음식 종류를 골라 보는 지도에서는(food) 그 종류의 단골집만 센 수가 넘어온다. 그때는 문구도 그 종류로 적는다.

/** 지도가 지금 보여 주는 음식 종류. 고르지 않았으면 null(모든 단골집) */
export type MapFood = { key: string; name: string } | null;
const shopWord = (food: MapFood) => (food ? `${food.name} 단골집` : "단골집");
/** 그 종류의 단골집이 아직 없는 동네를 부르는 말 */
const emptyWord = (food: MapFood) => (food ? `아직 ${food.name} 단골집이 없는 동네` : EMPTY_DONG);

/** 타일 색: 0은 "아직 없음"(회색 점선), 1~4는 한 가지 초록색이 점점 진해진다 */
export const TILE_FILL = ["#f3f0ea", "#c5dfd0", "#8fc0a6", "#3f8a6b", "#17503c"] as const;
const INK = "#1e2521";
const POINT = "#ee6c2f";

export type MapTile = {
  code: string;
  name: string;
  /** SVG 경로 */
  d: string;
  /** 이름을 적는 자리 */
  c: [number, number];
  /** 타일의 가로·세로 크기 (이름이 들어가는지 볼 때 쓴다) */
  s: [number, number];
  /** 찍힌 단골집 수 */
  count: number;
  /** AI 순위권(전국 10위 안) 가게가 찍혀 있는지 */
  ranked?: boolean;
};

const MAX_W = 350;
const MAX_H = 420;

/**
 * mine: 내 단골집이 찍힌 타일. 굵은 테두리로 강조하고, 가운데에 점을 찍고 물결을 퍼뜨린다(동 단위 표시).
 * pulse: 방금 단골집이 찍힌 타일들. 가운데에서 은은한 물결만 퍼진다.
 * fill: 부모 상자를 꽉 채운다(메인 첫 화면). 기본은 가로를 채우고 세로는 MAX_H 까지.
 */
function TileSvg({ box, tiles, selected, mine, pulse, onPick, label, fill = false, food = null }: {
  box: [number, number, number, number];
  tiles: MapTile[];
  selected?: string | null;
  mine?: string | null;
  pulse?: string[];
  onPick: (code: string) => void;
  label: string;
  fill?: boolean;
  food?: MapFood;
}) {
  const [x0, y0, x1, y1] = box;
  const pad = Math.max(x1 - x0, y1 - y0) * 0.035;
  const vw = x1 - x0 + pad * 2;
  const vh = y1 - y0 + pad * 2;
  const unit = Math.max(vw / MAX_W, vh / MAX_H); // 화면의 한 점이 지도 좌표로 얼마인지
  const fs = 11.5 * unit;
  const mineTile = mine ? tiles.find((t) => t.code === mine) ?? null : null;
  const pulses = (pulse ?? []).map((code) => tiles.find((t) => t.code === code)).filter((t): t is MapTile => !!t && t.code !== mine);
  // 이름은 타일 안에 들어갈 때만 적는다(안 들어가는 곳은 아래 목록에서 고른다). 이름끼리 겹치면 넓은 타일의 이름만 남긴다.
  const labeled = useMemo(() => {
    type Rect = { code: string; x0: number; x1: number; y0: number; y1: number };
    const placed: Rect[] = [];
    const rect = (code: string, c: [number, number], w: number, top: number, bottom: number): Rect => ({ code, x0: c[0] - w / 2, x1: c[0] + w / 2, y0: c[1] - top, y1: c[1] + bottom });
    // 내 단골집이 찍힌 동은 점과 이름표 자리를 먼저 비워 둔다
    if (mineTile) placed.push(rect("", mineTile.c, Math.max(20 * unit, Array.from(mineTile.name).length * 12.5 * unit), 10 * unit, 25 * unit));
    for (const t of [...tiles].sort((a, b) => b.s[0] * b.s[1] - a.s[0] * a.s[1])) {
      if (t.code === mineTile?.code) continue;
      const w = Array.from(t.name).length * fs * 0.98;
      const h = fs * 1.25;
      if (w > t.s[0] * 1.12 || h > t.s[1]) continue;
      const r = rect(t.code, t.c, w, h / 2, h / 2);
      const gap = fs * 0.5; // 이름 사이에 반 글자만큼은 띄운다(붙으면 한 단어처럼 읽힌다)
      if (placed.some((q) => r.x0 - gap < q.x1 && r.x1 + gap > q.x0 && r.y0 < q.y1 && r.y1 > q.y0)) continue;
      placed.push(r);
    }
    return new Set(placed.map((r) => r.code));
  }, [tiles, mineTile, fs, unit]);
  // 테두리가 이웃 타일에 덮이지 않게: 보통 → 순위권 → 고른 타일·내 타일 순으로 그린다
  const order = useMemo(() => {
    const weight = (t: MapTile) => (t.code === selected || t.code === mine ? 3 : t.ranked ? 2 : t.count > 0 ? 1 : 0);
    return [...tiles].sort((a, b) => weight(a) - weight(b));
  }, [tiles, selected, mine]);

  return (
    <svg
      viewBox={`${x0 - pad} ${y0 - pad} ${vw} ${vh}`}
      className={fill ? "absolute inset-0 block h-full w-full" : "mx-auto block w-full"}
      style={fill ? undefined : { aspectRatio: `${vw} / ${vh}`, maxHeight: MAX_H }}
      role="group"
      aria-label={label}
    >
      {order.map((t) => {
        const level = tileLevel(t.count);
        const isSel = t.code === selected;
        const isMine = t.code === mine;
        const stroke = isSel || isMine ? INK : t.ranked ? POINT : level === 0 ? "#c9c4bb" : "#ffffff";
        return (
          <path
            key={t.code}
            d={t.d}
            fill={TILE_FILL[level]}
            stroke={stroke}
            strokeWidth={isSel || isMine ? 3 : t.ranked ? 2.5 : level === 0 ? 1 : 1.5}
            strokeDasharray={level === 0 && !isSel && !isMine && !t.ranked ? "3 3" : undefined}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            role="button"
            tabIndex={0}
            aria-pressed={isSel}
            aria-label={t.count > 0 ? `${t.name}: ${shopWord(food)} ${t.count}곳${t.ranked ? ", AI 순위권 가게 있음" : ""}` : `${t.name}: ${emptyWord(food)}`}
            data-tile={t.code}
            data-count={t.count}
            data-level={level}
            data-ranked={t.ranked ? "1" : undefined}
            data-mine={isMine ? "1" : undefined}
            className={`cursor-pointer outline-none transition-opacity hover:opacity-85 focus-visible:opacity-70 ${isMine ? "tile-mine" : ""}`}
            onClick={() => onPick(t.code)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onPick(t.code);
              }
            }}
          />
        );
      })}
      {tiles.map((t) => {
        if (!labeled.has(t.code)) return null; // 내 단골집이 찍힌 동의 이름은 점 아래에 따로 적는다
        return (
          <text key={t.code} x={t.c[0]} y={t.c[1]} fontSize={fs} fontWeight={700} textAnchor="middle" dominantBaseline="central" fill={tileLevel(t.count) >= 3 ? "#ffffff" : INK} pointerEvents="none">
            {t.name}
          </text>
        );
      })}
      {/* 방금 단골집이 찍힌 곳: 물결만 (동·시도 단위) */}
      {pulses.map((t) => (
        <g key={`pulse:${t.code}`} pointerEvents="none" data-map-pulse={t.code}>
          <circle cx={t.c[0]} cy={t.c[1]} r={5 * unit} fill="none" stroke={INK} strokeWidth={1.6 * unit} className="map-pulse" />
          <circle cx={t.c[0]} cy={t.c[1]} r={2.6 * unit} fill={INK} stroke="#ffffff" strokeWidth={1 * unit} />
        </g>
      ))}
      {/* 내 단골집: 동의 가운데에 점 하나 + 퍼지는 물결. 가게의 정확한 위치가 아니라 동 단위 표시다. */}
      {mineTile && (
        <g pointerEvents="none" data-my-dot={mineTile.code}>
          {["", "r2", "r3"].map((k) => (
            <circle key={k} cx={mineTile.c[0]} cy={mineTile.c[1]} r={7 * unit} fill="none" stroke={INK} strokeWidth={2.2 * unit} className={`map-ripple ${k}`} />
          ))}
          <circle cx={mineTile.c[0]} cy={mineTile.c[1]} r={7 * unit} fill={INK} stroke="#ffffff" strokeWidth={2.4 * unit} className="map-dot" />
          <text
            x={mineTile.c[0]}
            y={mineTile.c[1] + 17 * unit}
            fontSize={12.5 * unit}
            fontWeight={800}
            textAnchor="middle"
            dominantBaseline="central"
            fill={INK}
            stroke="#ffffff"
            strokeWidth={3.2 * unit}
            paintOrder="stroke"
            strokeLinejoin="round"
          >
            {mineTile.name}
          </text>
        </g>
      )}
    </svg>
  );
}

/**
 * 메인 첫 화면을 채우는 지도. 부모 상자(높이가 정해진 상자)를 꽉 채운다.
 * - 전국(시·도) 타일: 누르면 그 지역의 큰 지도로 들어간다.
 * - mine 이 있으면 내 단골집이 찍힌 동에 점과 물결을 그린다(조회 결과).
 */
export function HeroMap({ box, tiles, label, mine = null, pulse, hrefOf }: {
  box: [number, number, number, number];
  tiles: MapTile[];
  label: string;
  mine?: string | null;
  pulse?: string[];
  hrefOf: (code: string) => string;
}) {
  const router = useRouter();
  return <TileSvg fill box={box} tiles={tiles} mine={mine} pulse={pulse} onPick={(code) => router.push(hrefOf(code))} label={label} />;
}

/** 색 설명. dong: 동 화면에서는 주황 테두리(AI 순위권) 설명도 붙인다. */
export function MapLegend({ dong = false, mine = null, food = null }: { dong?: boolean; mine?: string | null; food?: MapFood }) {
  const labels = tileLegend(emptyWord(food));
  return (
    <div className="mt-3 space-y-1.5 text-[13px] text-sub" data-map-legend>
      <p className="font-bold text-ink">색이 진할수록 그 동네에 찍힌 {shopWord(food)}이 많아요</p>
      <ul className="flex flex-wrap gap-x-3 gap-y-1.5">
        {labels.map((l, i) => (
          <li key={l} className="flex items-center gap-1.5">
            <span className="inline-block h-4 w-4 rounded-[5px]" style={{ background: TILE_FILL[i], border: i === 0 ? "1px dashed #c9c4bb" : "1px solid rgba(30,37,33,0.08)" }} aria-hidden />
            {l}
          </li>
        ))}
      </ul>
      {/* 순위 자료가 없는 음식 종류(치킨 등)만 보는 지도에는 순위권 가게가 있을 수 없어, 이 줄을 두지 않는다 */}
      {dong && (!food || foodCategory(food.key)?.genrank) && (
        <p className="flex items-center gap-1.5" data-legend-ranked>
          <span className="inline-block h-4 w-4 rounded-[5px] bg-white" style={{ border: `2.5px solid ${POINT}` }} aria-hidden />
          주황 테두리: AI 순위권(전국 10위 안) 가게가 찍힌 동
        </p>
      )}
      {mine && (
        <p className="flex items-center gap-1.5" data-legend-mine>
          <span className="inline-block h-3.5 w-3.5 rounded-full" style={{ background: INK, border: "2px solid #ffffff", boxShadow: `0 0 0 1.5px ${INK}` }} aria-hidden />
          점: 내 단골집이 찍힌 {mine} (동 단위 표시)
        </p>
      )}
      <p>점과 색은 동 단위 표시예요. 가게의 정확한 위치는 표시하지 않아요.</p>
    </div>
  );
}

/** 지도 아래의 글자 목록: 타일을 누르기 어려운 작은 동네도 여기서 고를 수 있다 */
function Chips({ tiles, selected, onPick, hrefOf }: { tiles: MapTile[]; selected?: string | null; onPick?: (code: string) => void; hrefOf?: (code: string) => string }) {
  const sorted = useMemo(() => [...tiles].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko", { numeric: true })), [tiles]);
  const cls = (t: MapTile) =>
    `inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-bold ${
      t.code === selected ? "border-ink bg-ink text-white" : t.count > 0 ? "border-brand/30 bg-brand-soft text-brand-dark" : "border-dashed border-mute bg-white text-sub"
    }`;
  const body = (t: MapTile) => (
    <>
      {t.name}
      {t.count > 0 && <span className="tabular-nums">{t.count}</span>}
      {t.ranked && <span className={`rounded-full px-1.5 text-xs ${t.code === selected ? "bg-white text-ink" : "bg-point-soft text-point-dark"}`}>AI 순위권</span>}
    </>
  );
  if (sorted.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-2" data-map-chips>
      {sorted.map((t) => (
        <li key={t.code}>
          {hrefOf ? (
            <Link href={hrefOf(t.code)} className={cls(t)} data-chip={t.code}>
              {body(t)}
            </Link>
          ) : (
            <button type="button" className={cls(t)} aria-pressed={t.code === selected} onClick={() => onPick?.(t.code)} data-chip={t.code}>
              {body(t)}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** 전국(시도)·시도(시군구) 화면: 타일을 누르면 그 지역으로 들어간다 */
export function RegionTileMap({ box, tiles, label, listTitle, headingLevel = 2, food = null }: {
  box: [number, number, number, number];
  tiles: MapTile[];
  label: string;
  listTitle: string;
  headingLevel?: 2 | 3;
  food?: MapFood;
}) {
  const router = useRouter();
  const H = headingLevel === 2 ? "h2" : "h3";
  // 고른 음식 종류는 더 좁은 지역으로 들어가도 그대로 따라간다
  const hrefOf = (code: string) => `/dangol/map?r=${code}${categoryQuery(food?.key)}`;
  return (
    <div>
      <div className="rounded-[20px] bg-white p-3 shadow-card">
        <TileSvg box={box} tiles={tiles} onPick={(code) => router.push(hrefOf(code))} label={label} food={food} />
      </div>
      <MapLegend food={food} />
      <H className={`mt-6 font-extrabold text-ink ${headingLevel === 2 ? "text-lg" : "text-[15px]"}`}>{listTitle}</H>
      <Chips tiles={tiles} hrefOf={hrefOf} />
    </div>
  );
}

export type TileShop = { id: string; name: string; categoryName: string; status: AiStatus; rank: number | null; rankCategory: string | null; lookups: number };
export type DongTileData = MapTile & { shops: TileShop[] };

/**
 * 시군구 지도: 동 타일을 누르면 그 동의 단골집 목록과 AI 인식 상태가 아래에 뜬다.
 * mine: 방금 조회한 내 단골집의 동. 굵은 테두리로 강조하고 처음부터 골라 둔다.
 * compact: 메인 화면용. 아래 글자 목록에는 단골집이 찍힌 동만 두고, 동마다 5곳까지만 보여 준다(나머지는 큰 지도로 보낸다).
 * food: 음식 종류를 골라 보는 중이면 그 종류. 그 종류의 단골집만 세어 온 지도라서, 빈 동을 "아무도 안 찍은 동네"라고 하지 않는다.
 */
export function DongTileMap({ box, tiles, label, initial = null, mine = null, mineShopId = null, compact = false, food = null }: {
  box: [number, number, number, number];
  tiles: DongTileData[];
  label: string;
  initial?: string | null;
  mine?: string | null;
  mineShopId?: string | null;
  compact?: boolean;
  food?: MapFood;
}) {
  const [selected, setSelected] = useState<string | null>(initial ?? mine);
  const panel = useRef<HTMLDivElement>(null);
  const picked = useRef(false);
  const cur = tiles.find((t) => t.code === selected) ?? null;
  const mineName = mine ? tiles.find((t) => t.code === mine)?.name ?? null : null;

  // 방문자가 직접 고른 뒤에만 목록으로 화면을 옮긴다(처음 들어왔을 때는 지도부터 보이게)
  useEffect(() => {
    if (picked.current) panel.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selected]);
  const pick = (code: string) => {
    picked.current = true;
    setSelected(code);
  };

  return (
    <div>
      <div className="rounded-[20px] bg-white p-3 shadow-card">
        <TileSvg box={box} tiles={tiles} selected={selected} mine={mine} onPick={pick} label={label} food={food} />
      </div>
      <MapLegend dong mine={mineName} food={food} />
      <Chips tiles={compact ? tiles.filter((t) => t.count > 0 || t.code === selected) : tiles} selected={selected} onPick={pick} />

      <div ref={panel} className="mt-5 scroll-mt-4" aria-live="polite" data-dong-panel={cur?.code ?? ""}>
        {!cur ? (
          <p className="rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-5 text-center text-[15px] text-sub">
            <MapPinned size={22} className="mx-auto mb-1.5 text-brand" aria-hidden />
            지도에서 동을 누르면 그 동네 {shopWord(food)}과, AI가 아는 집인지가 여기에 나와요.
          </p>
        ) : cur.count === 0 ? (
          <div className="rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-5 text-center">
            <Sprout size={24} className="mx-auto text-brand" aria-hidden />
            <h3 className="mt-1.5 text-lg font-extrabold text-ink" data-empty-dong>
              {cur.name} · {emptyWord(food)}
            </h3>
            {/* 음식 종류를 골라 보는 중에는 다른 종류의 단골집이 있을 수 있어 '첫 단골 등록' 배지를 약속하지 않는다 */}
            <p className="mt-1 text-[15px] text-sub">{food ? `${cur.name}의 ${food.name} 단골집을 알고 있다면 찍어 보세요.` : `지금 찍으면 ‘${cur.name} 첫 단골 등록’ 배지를 받아요.`}</p>
            <Link href={findInDongHref(cur.code)} className="btn btn-secondary mt-3 w-full" data-first-cta>
              {food ? `${cur.name}에 ${food.name} 단골집 찍기` : `${cur.name} 첫 단골집 찍기`}
              <ArrowRight size={19} aria-hidden />
            </Link>
          </div>
        ) : (
          <section className="card !p-4">
            <h3 className="text-lg font-extrabold text-ink">
              {cur.name}에 찍힌 {shopWord(food)} <span className="text-brand">{cur.count}곳</span>
            </h3>
            <ul className="mt-2 divide-y divide-line" data-dong-list>
              {(compact ? cur.shops.slice(0, 5) : cur.shops).map((s) => (
                <li key={s.id}>
                  <Link href={`/dangol/shop/${s.id}`} className="flex items-center gap-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-extrabold text-ink">
                        {s.name}
                        {s.id === mineShopId && <span className="ml-1.5 rounded-full bg-ink px-2 py-0.5 align-middle text-xs font-bold text-white">내 단골집</span>}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-sub">
                        <AiBadge status={s.status} />
                        <span className="truncate">
                          {s.categoryName}
                          {s.rank != null ? ` · ${rankText(s)}` : ""}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-[13px] font-bold text-brand-dark">
                      <span className="block text-lg leading-none tabular-nums">{s.lookups}</span>번 찍힘
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {compact && cur.count > 5 ? (
              <Link href={`/dangol/map?r=${cur.code.slice(0, 5)}&d=${cur.code}${categoryQuery(food?.key)}`} className="link mt-1 inline-flex min-h-11 items-center text-[15px]" data-dong-more>
                {cur.name} {shopWord(food)} {cur.count}곳 모두 보기
              </Link>
            ) : (
              cur.count > cur.shops.length && <p className="mt-1 text-[13px] text-sub">조회가 많은 {cur.shops.length}곳까지만 보여 드려요.</p>
            )}
            <Link href={findInDongHref(cur.code)} className="link mt-3 flex min-h-11 items-center text-[15px]">
              {cur.name}에 내 단골집도 찍기
            </Link>
          </section>
        )}
      </div>
    </div>
  );
}
