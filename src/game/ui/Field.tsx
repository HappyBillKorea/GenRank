"use client";

import { useEffect, useRef, useState } from "react";
import { CLUTCH_SECONDS } from "../config";
import type { Side } from "../engine";
import { BENCH, FX, type Scene } from "../motion";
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
    const fx = { dark: q("[data-fx=dark]"), burst: q("[data-fx=burst]"), ring: q("[data-fx=ring]"), comet: q("[data-fx=comet]"), wave: q("[data-fx=wave]"), wave2: q("[data-fx=wave2]"), flash: q("[data-fx=flash]"), rays: q("[data-fx=rays]"), gwave: q("[data-fx=gwave]"), gwave2: q("[data-fx=gwave2]"), light: q("[data-fx=light]"), spot: q("[data-fx=spot]") };
    const shards = [...el.querySelectorAll<HTMLElement>("[data-shard]")];
    const sparks = [...el.querySelectorAll<HTMLElement>("[data-spark]")];
    const put = (e: HTMLElement, x: number, y: number, rest: string, opacity: number) => {
      e.style.transform = `translate3d(${x}px,${y}px,0) ${rest}`;
      e.style.opacity = String(Math.max(0, Math.min(1, opacity)));
    };
    /** 슛: 차는 발에서 터지는 섬광과 공 뒤의 불꼬리. 선방: 골키퍼 손끝의 충격파와 튀는 파편. */
    const effects = (s: Scene, still: boolean, bx: number, by: number): { x: number; y: number } => {
      const a = s.shotFx, b = s.saveFx, out = (k: number) => 1 - (1 - k) ** 3;
      if (a) {
        const k = a.t / FX.shot, x = sx(a.x) * w, y = sy(a.y) * h, m = a.big ? 1.35 : 1;
        el.dataset.fx = a.side;
        put(fx.ring, x, y, `scale(${still ? 1 : (0.2 + out(k) * 1.5) * m})`, 1 - k);
        put(fx.burst, x, y, `rotate(${a.x * 7}deg) scale(${still ? 0.8 : (0.35 + out(Math.min(1, k * 2.2)) * 0.95) * m})`, k < 0.25 ? 1 : 1 - (k - 0.25) / 0.45);
        const ang = Math.atan2(sy(a.to.y) * h - y, sx(a.to.x) * w - x), far = Math.hypot(bx - x, by - y), fly = s.flight && s.play?.shot && !s.play.done;
        put(fx.comet, bx, by, `rotate(${ang}rad) scale(${Math.min(1.25, far / 80) * m},${m})`, fly && !still ? 1 : 0);
        fx.dark.style.opacity = String(still ? 0 : 0.42 * Math.sin(Math.min(1, k) * Math.PI));
      } else for (const e of [fx.ring, fx.burst, fx.comet, fx.dark]) e.style.opacity = "0";
      const g = s.goalFx;
      if (g) {
        // 골: 골망에서 빛살과 물결이 퍼지고 조각이 튀며, 득점 선수에게 조명이 비친다.
        const k = g.t / FX.goal, x = sx(g.x) * w, y = sy(g.y) * h, m = g.big ? 1.25 : 1, down = Math.sign(g.to.y - g.y);
        el.dataset.fx = g.side;
        put(fx.rays, x, y, `rotate(${k * 40}deg) scale(${still ? 1 : (0.3 + out(Math.min(1, k * 2.5)) * 0.9) * m})`, k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55);
        put(fx.gwave, x, y, `scale(${still ? 1 : (0.2 + out(Math.min(1, k * 1.7)) * 3.6) * m})`, 1 - k * 1.7);
        put(fx.gwave2, x, y, `scale(${still ? 0.7 : (0.1 + out(Math.min(1, Math.max(0, k - 0.12) * 1.7)) * 2.7) * m})`, k < 0.12 ? 0 : 1.1 - k * 1.6);
        fx.light.style.opacity = String(still ? 0 : Math.max(0, 0.5 - k * 2.6));
        const hero = s.actors.find((p) => s.play && p.id === s.play.e.id);
        if (hero) put(fx.spot, sx(hero.x) * w, sy(hero.y) * h, "", Math.min(1, k * 6) * Math.min(1, (1 - k) * 3) * 0.9);
        else fx.spot.style.opacity = "0";
        shards.forEach((e, i) => {
          const turn = (i / (shards.length - 1) - 0.5) * 2.9, r = out(k) * (78 + ((i * 37) % 70)) * m;
          put(e, x + Math.sin(turn) * r, y + Math.cos(turn) * down * r + k * k * 46, `rotate(${i * 47 + k * 420}deg) scale(1,${Math.cos(k * 14 + i)})`, still ? 0 : 1.3 - k * 1.3);
        });
      } else for (const e of [fx.rays, fx.gwave, fx.gwave2, fx.light, fx.spot, ...shards]) e.style.opacity = "0";
      if (!b) {
        for (const e of [fx.wave, fx.wave2, fx.flash, ...sparks]) e.style.opacity = "0";
        const j = g && !still ? Math.max(0, 1 - g.t / 0.3) * 5 : 0;
        return { x: Math.sin((g?.t ?? 0) * 90) * j, y: Math.cos((g?.t ?? 0) * 75) * j };
      }
      const k = b.t / FX.save, x = sx(b.x) * w, y = sy(b.y) * h - 14, m = b.big ? 1.3 : 1;
      put(fx.wave, x, y, `scale(${still ? 0.8 : (0.15 + out(k) * 1.5) * m})`, 1 - k);
      put(fx.wave2, x, y, `scale(${still ? 0.5 : (0.1 + out(Math.max(0, k - 0.12)) * 1.05) * m})`, k < 0.12 ? 0 : 1.1 - k);
      put(fx.flash, x, y, `rotate(${k * 24}deg) scale(${still ? 0.7 : 0.5 + out(Math.min(1, k * 3)) * 0.7})`, 1 - k * 1.9);
      const down = Math.sign(b.to.y - b.y);
      sparks.forEach((e, i) => {
        const turn = (i / (sparks.length - 1) - 0.5) * 2.7, dx = Math.sin(turn), dy = Math.cos(turn) * down, r = out(k) * (46 + (i % 3) * 17) * m;
        put(e, x + dx * r, y + dy * r + k * k * 14, `rotate(${Math.atan2(dy, dx)}rad) scale(${1.25 - k},1)`, still ? 0 : 1.15 - k);
      });
      const j = still ? 0 : Math.max(0, 1 - b.t / 0.22) * 4;
      return { x: Math.sin(b.t * 95) * j, y: Math.cos(b.t * 80) * j };
    };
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
      const jolt = effects(s, still, bx, by);
      // 슛 순간 0.3초 동안만 살짝 다가간다.
      const z = still || over ? 0 : Math.sin((Math.max(0, s.zoom) / 0.3) * Math.PI);
      const ox = w / 2 - bx, oy = h / 2 - by;
      zoom.style.transform = z > 0 ? `translate3d(${ox * 0.1 * z}px,${oy * 0.1 * z}px,0) scale(${1 + 0.1 * z})` : jolt.x || jolt.y ? `translate3d(${jolt.x}px,${jolt.y}px,0)` : "none";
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
        <span className="fx dark" data-fx="dark" />
        <span className="fx spot" data-fx="spot" />
        <Rays name="rays" n={20} />
        <span className="fx comet" data-fx="comet"><i /><i /></span>
        <span className="fx ring" data-fx="ring" />
        <Rays name="burst" n={14} />
        <span className="fx wave" data-fx="wave" /><span className="fx wave two" data-fx="wave2" />
        <Rays name="flash" n={8} />
        {Array.from({ length: 11 }, (_, i) => <span key={i} className="fx spark" data-spark />)}
        <span className="fx gwave" data-fx="gwave" /><span className="fx gwave two" data-fx="gwave2" />
        {Array.from({ length: 18 }, (_, i) => <span key={i} className={`fx shard s${i % 3}`} data-shard />)}
        <span className="fx light" data-fx="light" />
        <span className="ball" data-ball />
      </div>
    </div>
  );
}

/** 가운데에서 뻗는 뾰족한 빛살. 길고 짧은 것을 번갈아 둔다. */
function Rays({ name, n }: { name: "burst" | "flash" | "rays"; n: number }) {
  const d = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, r = i % 2 ? 34 : 49, half = Math.PI / n / 1.9, p = (ang: number, len: number) => `${(50 + Math.cos(ang) * len).toFixed(1)} ${(50 + Math.sin(ang) * len).toFixed(1)}`;
    return `M${p(a - half, 13)}L${p(a, r)}L${p(a + half, 13)}Z`;
  }).join("");
  return <svg className={`fx ${name}`} data-fx={name} viewBox="0 0 100 100" aria-hidden><defs><radialGradient id={`glow-${name}`}><stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset=".45" stopColor="currentColor" stopOpacity=".6" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></radialGradient></defs><circle cx="50" cy="50" r="36" fill={`url(#glow-${name})`} /><path d={d} fill="currentColor" /></svg>;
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
