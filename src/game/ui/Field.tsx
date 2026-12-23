"use client";

import { useEffect, useRef, useState } from "react";
import { attack, type Match, type Side } from "../engine";
import { advance, BENCH, createScene, type Scene } from "../motion";
import { statsOf, type CardData } from "../stats";
import { CatIcon } from "./icons";

type Props = { m: Match; t: number; over: boolean };
const TRAIL = 7;
// 경기장 그림의 크기(viewBox). 토큰과 공의 자리도 같은 비율로 계산한다.
const W = 390, H = 460, L = 16, R = 36, T = 28, B = 28;
const sx = (x: number) => (L + (x / 100) * (W - L - R)) / W;
const sy = (y: number) => (T + (y / 100) * (H - T - B)) / H;

/** 등번호: 골키퍼 1번, 나머지는 포지션에 어울리는 번호. 유소년은 이름에 든 번호를 쓴다. */
function numbers(cards: CardData[]): Map<string, number> {
  const pool = { GK: [1, 21, 31], DF: [4, 5, 3, 2, 15, 22, 23], MF: [8, 6, 14, 16, 18, 20, 24], FW: [9, 10, 11, 7, 17, 19, 27] };
  return new Map(cards.map((c) => [c.id, c.youth?.no ?? pool[statsOf(c).pos].shift() ?? 99]));
}

/**
 * 위에서 본 경기장. React 는 토큰을 한 번만 그리고, 움직임은 requestAnimationFrame 에서 transform 과 opacity 만 바꾼다.
 */
export function Field({ m, t, over }: Props) {
  const root = useRef<HTMLDivElement>(null);
  // 그리기 루프는 React 밖에서 돈다. 최신 경기 상태만 넘겨받는다.
  const live = useRef({ m, t, over, at: 0 });
  useEffect(() => {
    live.current = { m, t, over, at: performance.now() };
  }, [m, t, over]);
  // 벤치까지 모든 선수의 토큰을 처음에 만들어 둔다.
  const [squad] = useState(() => (["home", "away"] as Side[]).flatMap((side) => {
    const cards = [...m[side].field, ...m[side].bench].map((p) => p.card), no = numbers(cards);
    return cards.map((card) => ({ card, side, no: no.get(card.id)! }));
  }));

  useEffect(() => {
    const el = root.current!;
    const q = (s: string) => el.querySelector<HTMLElement>(s)!;
    const zoom = q("[data-zoom]"), ball = q("[data-ball]"), nets = [q("[data-net=top]"), q("[data-net=bottom]")];
    const trail = [...el.querySelectorAll<HTMLElement>("[data-trail]")];
    const tokens = new Map([...el.querySelectorAll<HTMLElement>("[data-token]")].map((e) => [e.dataset.token!, { e, body: e.querySelector<HTMLElement>(".tk-body")!, ring: e.querySelector<HTMLElement>(".tk-ring")!, sta: e.querySelector<HTMLElement>(".tk-sta i")! }]));
    const scene: Scene = createScene(live.current.m);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let w = el.clientWidth, h = el.clientHeight;
    const size = new ResizeObserver(() => { w = el.clientWidth; h = el.clientHeight; });
    size.observe(el);
    const past: { x: number; y: number }[] = [];
    let raf = 0, last = performance.now(), peeked: Match | null = null, expect: Side | null = null;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { m, over, at } = live.current, t = live.current.t + Math.min(0.12, (now - at) / 1000);
      // 다음 공격을 할 팀만 미리 본다(결과는 감독이 개입하면 다시 계산된다).
      if (peeked !== m) {
        peeked = m;
        const next = m.schedule[0];
        expect = next == null ? null : (attack(m, next).events.find((e) => e.t === next && e.p != null)?.side ?? null);
      }
      const soon = m.schedule[0] != null && m.schedule[0] - t < 1.9;
      if (!over) advance(scene, m, t, dt, soon ? expect : null);
      paint(scene, calm.matches, over);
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
        let body = "";
        if (a.jump > 0) body += `translateY(${-Math.abs(Math.sin((1.3 - a.jump) * 7.2)) * (still ? 4 : 20)}px) scale(${still ? 1 : 1.14})`;
        if (a.bump > 0 && !still) body += `translateX(${Math.sin(a.bump * 75) * 4.5}px) rotate(${Math.sin(a.bump * 60) * 9}deg)`;
        if (a.dive > 0) body += `translateX(${a.diveTo * 7 * Math.min(1, a.dive * 3)}px) rotate(${a.diveTo * 52}deg) scale(1.22,.8)`;
        else if (a.jump === 0 && a.bump === 0) {
          // 달리는 쪽으로 살짝 늘어난다.
          const v = Math.hypot(a.vx, a.vy), st = Math.min(0.1, v * 0.0024), ang = Math.atan2(a.vy, a.vx);
          body = v > 6 ? `rotate(${ang}rad) scale(${1 + st},${1 - st}) rotate(${-ang}rad)` : "none";
        }
        k.body.style.transform = body || "none";
        k.ring.style.opacity = a.id === s.holder || (s.play && a.id === s.play.e.id) ? "1" : "0";
        k.sta.style.transform = `scaleX(${Math.min(1, a.sta / 100)})`;
      }
      for (const [id, k] of tokens) if (!here.has(id)) k.e.style.opacity = "0";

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
      el.dataset.log = JSON.stringify(s.log);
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
  }, []);

  return (
    <div ref={root} className="field" role="img" aria-label="경기 장면" data-field>
      <div className="zoom" data-zoom>
        <Pitch />
        <Net side="top" />
        <Net side="bottom" />
        {squad.map(({ card, side, no }) => (
          <div key={card.id} className={`tk ${side} ${card.youth ? "young" : ""}`} data-token={card.id} style={{ opacity: 0 }}>
            <span className="tk-ring" />
            <span className="tk-body"><CatIcon cat={card.cat} size={15} /><b>{no}</b></span>
            <span className="tk-name">{card.label}</span>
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
  const width = 72, depth = 17;
  return (
    <svg className={`net ${side}`} data-net={side} viewBox={`0 0 ${width} ${depth}`} preserveAspectRatio="none" aria-hidden style={{ left: `${((CX - width / 2) / W) * 100}%`, width: `${(width / W) * 100}%`, height: `${(depth / H) * 100}%`, [side]: `${((T - depth) / H) * 100}%` }}>
      <path d={Array.from({ length: 11 }, (_, i) => `M${2 + i * 6.8} 0V${depth}`).join("") + [4, 8.5, 13].map((y) => `M0 ${y}H${width}`).join("")} stroke="rgba(255,255,255,.4)" strokeWidth=".8" />
      <path d={side === "top" ? `M1.2 ${depth}V1.2H${width - 1.2}V${depth}` : `M1.2 0V${depth - 1.2}H${width - 1.2}V0`} fill="none" stroke="#fff" strokeWidth="2.4" />
    </svg>
  );
}
