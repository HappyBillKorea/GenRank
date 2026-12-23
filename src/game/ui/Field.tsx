"use client";

import { useEffect, useRef, useState } from "react";
import { CLUTCH_SECONDS } from "../config";
import type { Side } from "../engine";
import { BENCH, type Scene } from "../motion";
import type { MatchRunner } from "../runner";
import { statsOf, type CardData } from "../stats";
import { artKey } from "./icons";
import { F, FRAMES, moveOf } from "./moves";

const TRAIL = 7;
// 경기장 그림의 크기(viewBox). 토큰과 공의 자리도 같은 비율로 계산한다.
const W = 390, H = 460, L = 16, R = 36, T = 58, B = 36;
const sx = (x: number) => (L + (x / 100) * (W - L - R)) / W;
const sy = (y: number) => (T + (y / 100) * (H - T - B)) / H;

const TEAM: Record<Side, string> = { home: "#ffffff", away: "#ff6a4d" };
const CELL = { w: 160, h: 172 }, DUST = 10;
/** 동작 그림 한 줄에 팀 색 외곽선을 둘러 화면 밖에 준비해 둔다. 화면에는 지금 동작 한 칸만 옮겨 그린다. */
function prepare(img: HTMLImageElement, color: string): HTMLCanvasElement {
  const make = () => Object.assign(document.createElement("canvas"), { width: CELL.w * FRAMES, height: CELL.h });
  const shape = make(), out = make(), s = shape.getContext("2d")!, g = out.getContext("2d")!;
  s.drawImage(img, 0, 0);
  s.globalCompositeOperation = "source-in";
  s.fillStyle = color;
  s.fillRect(0, 0, shape.width, shape.height);
  for (let i = 0; i < 12; i++) g.drawImage(shape, Math.cos((i / 6) * Math.PI) * 3, Math.sin((i / 6) * Math.PI) * 3);
  g.drawImage(img, 0, 0);
  return out;
}

/** 등번호: 골키퍼 1번, 나머지는 포지션에 어울리는 번호. 유소년은 이름에 든 번호를 쓴다. */
function numbers(cards: CardData[]): Map<string, number> {
  const pool = { GK: [1, 21, 31], DF: [4, 5, 3, 2, 15, 22, 23], MF: [8, 6, 14, 16, 18, 20, 24], FW: [9, 10, 11, 7, 17, 19, 27] };
  return new Map(cards.map((c) => [c.id, c.youth?.no ?? pool[statsOf(c).pos].shift() ?? 99]));
}

/**
 * 경기장과 전신 선수. React 는 선수를 한 번만 그리고, 움직임은 requestAnimationFrame 에서 transform 과 opacity 만 바꾼다.
 * 달리기 같은 동작은 준비해 둔 그림에서 한 칸을 바꿔 그린다.
 * 경기 시계도 이 프레임 하나로만 흐른다: 탭이 숨겨지거나 화면이 꺼지면 시계와 연출이 같은 곳에서 멈추고, 돌아오면 이어진다.
 */
export function Field({ runner, onChange }: { runner: MatchRunner; onChange: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange;
  }, [onChange]);
  // 벤치까지 모든 선수의 토큰을 처음에 만들어 둔다.
  const [squad] = useState(() => (["home", "away"] as Side[]).flatMap((side) => {
    const cards = [...runner.m[side].field, ...runner.m[side].bench].map((p) => p.card), no = numbers(cards);
    return cards.map((card) => ({ card, side, no: no.get(card.id)!, art: artKey(card.cat, statsOf(card).pos === "GK") }));
  }));

  useEffect(() => {
    const el = root.current!;
    const q = (s: string) => el.querySelector<HTMLElement>(s)!;
    const zoom = q("[data-zoom]"), ball = q("[data-ball]"), nets = [q("[data-net=top]"), q("[data-net=bottom]")];
    const trail = [...el.querySelectorAll<HTMLElement>("[data-trail]")];
    const tokens = new Map([...el.querySelectorAll<HTMLElement>("[data-token]")].map((e) => [e.dataset.token!, { e, body: e.querySelector<HTMLElement>(".tk-body")!, ring: e.querySelector<HTMLElement>(".tk-ring")!, sta: e.querySelector<HTMLElement>(".tk-sta i")!, c: e.querySelector<HTMLCanvasElement>("canvas")!, sheet: null as HTMLCanvasElement | null, move: -1 }]));
    for (const k of tokens.values()) {
      const img = new Image();
      img.onload = () => Object.assign(k, { sheet: prepare(img, TEAM[k.c.dataset.side as Side]), move: -1 });
      img.src = `/art/${k.c.dataset.art}.webp`;
    }
    let order = "";
    const lastStep = new Map<string, number>();
    // 발밑에 이는 흙먼지. 정해진 개수만 돌려 쓴다.
    const dust = [...el.querySelectorAll<HTMLElement>("[data-dust]")].map((e) => ({ e, x: 0, y: 0, dx: 0, life: 0, size: 1 }));
    let nextDust = 0;
    const puff = (x: number, y: number, dx: number, size: number) => { Object.assign(dust[nextDust], { x, y, dx, size, life: 1 }); nextDust = (nextDust + 1) % DUST; };
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let w = el.clientWidth, h = el.clientHeight;
    const size = new ResizeObserver(() => { w = el.clientWidth; h = el.clientHeight; });
    size.observe(el);
    const past: { x: number; y: number }[] = [];
    let raf = 0, last = performance.now(), version = -1;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const real = (now - last) / 1000;
      last = now;
      if (!runner.over) runner.step(real);
      paint(runner.scene, calm.matches, runner.over);
      if (version !== runner.version) {
        version = runner.version;
        changed.current();
      }
    };
    const paint = (s: Scene, still: boolean, over: boolean) => {
      const here = new Set<string>();
      for (const a of s.actors) {
        const k = tokens.get(a.id);
        if (!k) continue;
        here.add(a.id);
        const away = a.leaving ? Math.max(0, Math.min(1, (BENCH.x + 1 - a.x) / 9)) : 1;
        k.e.style.transform = `translate3d(${sx(a.x) * w}px,${sy(a.y) * h}px,0)`;
        k.e.style.opacity = String(away);
        const v = Math.hypot(a.vx, a.vy), diving = a.dive > 0 && a.role === "GK";
        const move = moveOf(s, a);
        // 뛰어오르기 · 부딪힘 · 몸 날리기 · 달릴 때의 들썩임과 기울기
        const up = a.jump > 0 ? Math.abs(Math.sin((1.3 - a.jump) * 7.2)) * (still ? 4 : 24) : 0;
        const side = (a.bump > 0 && !still ? Math.sin(a.bump * 75) * 5 : 0) + (diving ? a.diveTo * 9 * Math.min(1, a.dive * 3) : 0);
        const lean = a.bump > 0 && !still ? Math.sin(a.bump * 60) * 0.16 : 0;
        const face = diving ? a.diveTo : a.face, size = 0.86 + a.y * 0.0016;
        k.body.style.transform = `translate(${side}px,${-up}px) scale(${face * size},${size}) rotate(${lean}rad)`;
        if (k.move !== move && k.sheet) {
          k.move = move;
          const g = k.c.getContext("2d")!;
          g.clearRect(0, 0, CELL.w, CELL.h);
          g.drawImage(k.sheet, move * CELL.w + 1, 0, CELL.w - 2, CELL.h, 1, 0, CELL.w - 2, CELL.h);
          k.e.dataset.move = String(move);
        }
        if (!still) {
          // 전력으로 달리면 한 걸음마다, 슬라이딩은 계속 먼지가 인다.
          const foot = Math.floor(a.step / 4), px = sx(a.x) * w, py = sy(a.y) * h;
          if (foot !== lastStep.get(a.id) && v > 30) puff(px - face * 10, py, -face * 9, 0.8);
          if (a.role !== "GK" && move === F.slide && s.clock % 0.08 < 0.017) puff(px + face * 12, py, -face * 16, 1.5);
          lastStep.set(a.id, foot);
        }
        k.ring.style.opacity = a.id === s.holder || (s.play && a.id === s.play.e.id) ? "1" : "0";
        k.sta.style.transform = `scaleX(${Math.min(1, a.sta / 100)})`;
      }
      // 앞에 선 선수가 뒤 선수를 가리게 한다. 순서가 바뀔 때만 손댄다.
      const rows = [...s.actors].sort((a, b) => a.y - b.y).map((a) => a.id), key = rows.join();
      if (key !== order) {
        order = key;
        rows.forEach((id, i) => { const k = tokens.get(id); if (k) k.e.style.zIndex = String(i + 1); });
      }
      for (const [id, k] of tokens) if (!here.has(id)) k.e.style.opacity = "0";

      for (const d of dust) {
        d.life = Math.max(0, d.life - 0.045);
        d.e.style.transform = `translate3d(${d.x + d.dx * (1 - d.life)}px,${d.y - 5 * (1 - d.life)}px,0) scale(${d.size * (1.7 - d.life)})`;
        d.e.style.opacity = String(d.life * 0.5);
      }

      const bx = sx(s.ball.x) * w, by = sy(s.ball.y) * h;
      ball.style.transform = `translate3d(${bx}px,${by}px,0)`;
      past.unshift({ x: bx, y: by });
      past.length = Math.min(past.length, TRAIL * 2);
      const fast = s.flight ? 1 : 0;
      trail.forEach((e, i) => {
        const p = past[Math.min(past.length - 1, (i + 1) * 2 - 1)];
        e.style.transform = `translate3d(${p.x}px,${p.y}px,0) scale(${1 - i / (TRAIL + 2)})`;
        e.style.opacity = String(fast * 0.5 * (1 - i / TRAIL));
      });
      // 슛 순간 0.3초 동안만 살짝 다가간다.
      const z = still || over ? 0 : Math.sin((Math.max(0, s.zoom) / 0.3) * Math.PI);
      const ox = w / 2 - bx, oy = h / 2 - by;
      zoom.style.transform = z > 0 ? `translate3d(${ox * 0.1 * z}px,${oy * 0.1 * z}px,0) scale(${1 + 0.1 * z})` : "none";
      nets.forEach((n, i) => {
        const hit = s.net && s.net.top === (i === 0) ? s.net.t / 0.7 : 0;
        n.style.transform = hit > 0 ? `scaleY(${1 + (still ? 0.25 : 0.75 * Math.abs(Math.cos((1 - hit) * 11))) * hit})` : "none";
      });
      const fuse = el.parentElement?.parentElement?.querySelector<HTMLElement>(".fuse i");
      if (fuse && runner.clutch) fuse.style.transform = `scaleX(${Math.max(0, runner.clutch.left / CLUTCH_SECONDS)})`;
      el.dataset.log = JSON.stringify(s.log);
      el.dataset.busy = s.play ? s.play.e.kind : "";
    };
    // 탭이 숨겨지면 멈추고, 돌아오면 이어서 돈다.
    const visible = () => {
      cancelAnimationFrame(raf);
      if (document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", visible);
    visible();
    return () => {
      cancelAnimationFrame(raf);
      size.disconnect();
      document.removeEventListener("visibilitychange", visible);
    };
  }, [runner]);

  return (
    <div ref={root} className="field" role="img" aria-label="경기 장면" data-field>
      <div className="zoom" data-zoom>
        <Pitch />
        <Net side="top" />
        <Net side="bottom" />
        {Array.from({ length: DUST }, (_, i) => <span key={i} className="dust" data-dust />)}
        {squad.map(({ card, side, no, art }) => (
          <div key={card.id} className={`tk ${side} ${card.youth ? "young" : ""}`} data-token={card.id} style={{ opacity: 0 }}>
            <span className="tk-shadow" /><span className="tk-ring" />
            <span className="tk-body"><canvas width={CELL.w} height={CELL.h} data-side={side} data-art={`${art}-m`} /></span>
            <span className="tk-name"><b>{no}</b> {card.label}</span>
            <span className="tk-sta"><i /></span>
          </div>
        ))}
        {Array.from({ length: TRAIL }, (_, i) => <span key={i} className="trail" data-trail />)}
        <span className="ball" data-ball />
      </div>
    </div>
  );
}

const line = { fill: "none", stroke: "rgba(255,255,255,.5)", strokeWidth: 1.6 };
const PW = W - L - R, PH = H - T - B, CX = L + PW / 2;
function Pitch() {
  return (
    <svg className="turf" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
      <rect width={W} height={H} fill="#0c1c14" />
      {Array.from({ length: 10 }, (_, i) => <rect key={i} x={L} y={T + (i * PH) / 10} width={PW} height={PH / 10 + 0.5} fill={i % 2 ? "#1d6340" : "#1a5838"} />)}
      <rect x={L} y={T} width={PW} height={PH} {...line} />
      <path d={`M${L} ${T + PH / 2}H${L + PW}`} {...line} />
      <circle cx={CX} cy={T + PH / 2} r={46} {...line} />
      <circle cx={CX} cy={T + PH / 2} r={2.5} fill="rgba(255,255,255,.6)" />
      {/* 풋살의 페널티 에어리어는 골대를 감싸는 반원에 가깝다 */}
      <path d={`M${CX - 92} ${T}a68 68 0 0 0 68 68h48a68 68 0 0 0 68 -68`} {...line} />
      <path d={`M${CX - 92} ${T + PH}a68 68 0 0 1 68 -68h48a68 68 0 0 1 68 68`} {...line} />
      {[32, 68].map((y) => <rect key={y} x={W - 23} y={T + (y / 100) * PH - 40} width={14} height={80} rx={5} fill={y === 68 ? "rgba(255,255,255,.2)" : "rgba(224,100,76,.32)"} />)}
    </svg>
  );
}
function Net({ side }: { side: "top" | "bottom" }) {
  const width = 76, depth = 24;
  return (
    <svg className={`net ${side}`} data-net={side} viewBox={`0 0 ${width} ${depth}`} preserveAspectRatio="none" aria-hidden style={{ left: `${((CX - width / 2) / W) * 100}%`, width: `${(width / W) * 100}%`, height: `${(depth / H) * 100}%`, [side]: `${((T - depth) / H) * 100}%` }}>
      <path d={Array.from({ length: 11 }, (_, i) => `M${2 + i * 6.8} 0V${depth}`).join("") + [4, 9, 14, 19].map((y) => `M0 ${y}H${width}`).join("")} stroke="rgba(255,255,255,.4)" strokeWidth=".8" />
      <path d={side === "top" ? `M1.2 ${depth}V1.2H${width - 1.2}V${depth}` : `M1.2 0V${depth - 1.2}H${width - 1.2}V0`} fill="none" stroke="#fff" strokeWidth="2.4" />
    </svg>
  );
}
