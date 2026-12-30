"use client";

import { useEffect, useRef, useState } from "react";
import { CLUTCH_SECONDS, GAME_NAME, POS_NAME } from "../config";
import type { Side } from "../engine";
import { BENCH, BUDGET, FX, type Scene } from "../motion";
import type { MatchRunner } from "../runner";
import { statsOf, type CardData } from "../stats";
import { artKey } from "./art";
import { place, type Box, type Tag } from "./labels";
import { animate, CELL, drawDive, drawRig, newAnim, pages, PARTS, repeated, type Pose, type Anim } from "./rig";

const TRAIL = 5;
// 잔디 그림의 크기. 아래 lens 의 원근으로 한 번에 눕힌다.
const W = 390, H = 460, L = 16, R = 36, T = 58, B = 36;
const PW = W - L - R, PH = H - T - B, CX = L + PW / 2;
/** 먼 골문이 가까운 골문보다 몇 배 멀리 있는지. 클수록 중계석에서 비스듬히 보는 느낌이 난다. */
const FAR = 1.55;
/** 다시보기 때 위아래 검은 띠의 두께(globals.css 의 .bars 와 같다) */
const BAR = 26;
/** 다시보기: 슛 몇 초 전부터 골 몇 초 뒤까지, 몇 배 느리게, 한 경기에 몇 번까지 */
const REPLAY = { before: 0.4, after: 0.3, slow: 0.45, max: 2, start: 0.95 };

/** 중계 카메라의 원근. 경기장 좌표(0~100)를 화면 자리와 크기로 바꾸고, 잔디 그림을 같은 원근으로 눕힌다. */
function lens(w: number, h: number) {
  const top = h * 0.25, bottom = h * 0.93, half = w * 0.47, K = (bottom - top) / (1 - 1 / FAR), horizon = bottom - K;
  const at = (x: number, y: number) => {
    const z = FAR - ((FAR - 1) * y) / 100;
    return { x: w / 2 + (((x - 50) / 50) * half) / z, y: horizon + K / z, s: 1.1 / z };
  };
  const b = -(FAR - 1) / PH, a = FAR + ((FAR - 1) * T) / PH, m = half / (PW / 2);
  const turf = `matrix3d(${[m, 0, 0, 0, (w / 2) * b, horizon * b, 0, b, 0, 0, 1, 0, (w / 2) * a - CX * m, horizon * a + K, 0, a].join(",")})`;
  return { at, turf };
}
/** 공이 떠 있는 높이(px). 경기장 좌표에는 높이가 없어, 날아가는 동안만 포물선을 그린다. */
function lift(s: Pick<Scene, "flight" | "play" | "goalFx">): number {
  const f = s.flight, p = s.play;
  if (p?.shot && !p.done && f) return (p.e.kind === "goal" ? 20 : p.e.kind === "save" ? 24 : 44) * Math.min(1, f.t / f.dur) ** 0.8;
  if (p?.done && p.e.kind === "goal") return 20 * Math.max(0, 1 - (s.goalFx?.t ?? 1) * 2.4);
  if (p?.done && p.e.kind === "miss") return 44;
  if (!f) return 0;
  const far = Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y);
  return Math.sin(Math.min(1, f.t / f.dur) * Math.PI) * Math.max(0, Math.min(26, (far - 16) * 0.7));
}
type Shot = Pick<Scene, "actors" | "ball" | "flight" | "play" | "holder" | "net" | "shotFx" | "saveFx" | "goalFx" | "clock" | "log">;
/** 다시보기에 쓸 한 장면의 사본 */
const snap = (s: Scene): Shot => ({ actors: s.actors.map((a) => ({ ...a })), ball: { ...s.ball }, flight: s.flight && { ...s.flight }, play: s.play && { ...s.play }, holder: s.holder, net: s.net && { ...s.net }, shotFx: s.shotFx && { ...s.shotFx }, saveFx: s.saveFx && { ...s.saveFx }, goalFx: s.goalFx && { ...s.goalFx }, clock: s.clock, log: s.log });

const TEAM: Record<Side, string> = { home: "#ffffff", away: "#ff6a4d" };
const DUST = 10;
/** 팀 색 외곽선의 두께(부위 그림의 px) */
const LINE = 0.375;
/** 부위 그림을 세 줄로 준비해 둔다: 그대로 · 먼 쪽 팔다리용으로 어둡게 · 팀 색 외곽선. 같은 그림은 나눠 쓴다. */
function prepare(img: HTMLImageElement, color: string): HTMLCanvasElement {
  const w = CELL.w * PARTS, h = CELL.h, make = (rows: number) => Object.assign(document.createElement("canvas"), { width: w, height: h * rows });
  const tint = (fill: string) => {
    const c = make(1), g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = fill === color ? "source-in" : "source-atop";
    g.fillStyle = fill;
    g.fillRect(0, 0, w, h);
    return c;
  };
  const out = make(3), g = out.getContext("2d")!, shape = tint(color);
  g.drawImage(img, 0, 0);
  g.drawImage(tint("rgb(4 10 8 / .34)"), 0, h);
  for (let i = 0; i < 12; i++) g.drawImage(shape, Math.cos((i / 6) * Math.PI) * LINE, h * 2 + Math.sin((i / 6) * Math.PI) * LINE);
  return out;
}

/** 등번호: 골키퍼 1번, 나머지는 포지션에 어울리는 번호. 유소년은 이름에 든 번호를 쓴다. */
function numbers(cards: CardData[]): Map<string, number> {
  const pool = { GK: [1, 21, 31], DF: [4, 5, 3, 2, 15, 22, 23], MF: [8, 6, 14, 16, 18, 20, 24], FW: [9, 10, 11, 7, 17, 19, 27] };
  return new Map(cards.map((c) => [c.id, c.youth?.no ?? pool[statsOf(c).pos].shift() ?? 99]));
}

/**
 * 중계 화면처럼 보이는 경기장. React 는 선수를 한 번만 그리고, 움직임은 requestAnimationFrame 에서 transform 과 opacity 만 바꾼다.
 * 선수의 동작은 관절 부위를 실시간으로 돌려 작은 캔버스에 그린다(rig.ts).
 * 카메라는 공을 따라가며 당기고, 우리 골은 느린 다시보기로 한 번 더 보여 준다(그동안 경기 시계는 멈춘다).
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
    return cards.map((card) => ({ card, side, name: !card.youth ? card.label : side === "away" && card.youth.pos === "GK" ? `상대 ${POS_NAME.GK}` : POS_NAME[card.youth.pos], no: no.get(card.id)!, art: artKey(card.cat, statsOf(card).pos === "GK") }));
  }));

  useEffect(() => {
    const el = root.current!;
    const q = (s: string) => el.querySelector<HTMLElement>(s)!;
    const zoom = q("[data-zoom]"), turf = q(".turf"), crowd = q("[data-crowd]"), shade = q("[data-ballshade]"), bars = q("[data-bars]"), ball = q("[data-ball]"), nets = [q("[data-net=top]"), q("[data-net=bottom]")];
    const trail = [...el.querySelectorAll<HTMLElement>("[data-trail]")];
    const tokens = new Map([...el.querySelectorAll<HTMLElement>("[data-token]")].map((e) => [e.dataset.token!, { e, body: e.querySelector<HTMLElement>(".tk-body")!, ring: e.querySelector<HTMLElement>(".tk-ring")!, shadow: e.querySelector<HTMLElement>(".tk-shadow")!, c: e.querySelector<HTMLCanvasElement>("canvas")!, sheet: null as ImageBitmap | null, anim: null as Anim | null, due: 0 }]));
    // 이름표: 폭은 한 번만 잰다. 재는 동안은 보이지 않게 띄워 둔다.
    const tags = new Map([...el.querySelectorAll<HTMLElement>("[data-tag]")].map((e) => [e.dataset.tag!, { e, bar: e.querySelector<HTMLElement>("i")!, full: 0, short: 0, slot: 0, since: 0, on: false }]));
    const naming = squad.map((x) => ({ id: x.card.id, name: x.name, k: (x.side === "home" ? 0 : 1000) + Number(x.no) })).sort((a, b) => a.k - b.k);
    const measure = () => {
      for (const g of tags.values()) Object.assign(g.e.style, { display: "", visibility: "hidden" });
      for (const g of tags.values()) {
        g.e.classList.remove("num");
        g.full = Math.ceil(g.e.offsetWidth) + 1;
        g.e.classList.add("num");
        g.short = Math.ceil(g.e.offsetWidth) + 1;
        g.e.classList.remove("num");
      }
      for (const g of tags.values()) Object.assign(g.e.style, { display: g.on ? "" : "none", visibility: "" });
    };
    measure();
    void document.fonts.ready.then(measure);
    // 배너가 떠 있는 자리. 움직임(transform)과 상관없는 제자리를 배너마다 한 번만 잰다.
    const sizes = new WeakMap<HTMLElement, Box>();
    const boxOf = (e: HTMLElement): Box => {
      let b = sizes.get(e);
      if (!b) sizes.set(e, (b = { x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }));
      return b;
    };
    const blocks = (): Box[] => (play ? [{ x: 0, y: 0, w, h: BAR }, { x: 0, y: h - BAR, w, h: BAR }, boxOf(q(".replaytag"))] : [...stage.querySelectorAll<HTMLElement>("[data-banner]")].map(boxOf));
    /** 이름표를 겹치지 않게 놓는다. 화면에 보이는 선수만 */
    const label = (s: Shot) => {
      const seen: Tag[] = [], now = performance.now(), last = new Map<string, number>(), block = blocks(), wide = block.filter((b) => b.w >= w && b.h > BAR);
      for (const a of s.actors) {
        const g = tags.get(a.id);
        if (!g || a.leaving) continue;
        const p = inside(a), x = (p.x - cam.x) * cam.s + w / 2, foot = (p.y - cam.y) * cam.s + h / 2 + 7 * p.s * cam.s, head = foot - 84 * p.s * cam.s;
        if (p.fade < 0.6) continue;
        // 화면을 가로지르는 큰 배너(골 · 승부처) 뒤에 선 선수는 몸이 안 보이므로 이름표도 쉰다.
        if (wide.some((b) => (foot + head) / 2 > b.y && (foot + head) / 2 < b.y + b.h)) continue;
        seen.push({ id: a.id, x, y: foot, head, full: g.full, short: g.short, first: a.id === s.holder || (s.play != null && a.id === s.play.e.id) });
        // 한 번 정한 자리는 0.7초 동안 지켜, 이름표가 위아래로 튀지 않게 한다.
        if (g.on && now - g.since < 700) last.set(a.id, g.slot);
      }
      // 같은 이름은 화면에 한 번만 적는다: 우리 팀을 먼저, 그다음 등번호가 낮은 선수. 나머지는 등번호만 보인다.
      const said = new Set<string>(), again = new Set<string>();
      for (const c of naming) if (seen.some((x) => x.id === c.id)) (said.has(c.name) ? again : said).add(said.has(c.name) ? c.id : c.name);
      for (const x of seen) if (again.has(x.id)) x.full = x.short;
      const spots = place(seen, w, h, last, block);
      for (const [id, g] of tags) {
        const q = spots.get(id);
        if (g.on !== !!q) g.e.style.display = (g.on = !!q) ? "" : "none";
        if (!q) continue;
        if (g.slot !== q.slot) [g.slot, g.since] = [q.slot, now];
        else if (!last.has(id)) g.since = now;
        g.e.classList.toggle("num", q.short || again.has(id));
        g.e.style.transform = `translate3d(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px,0)`;
        const a = s.actors.find((z) => z.id === id)!;
        lazy(g.bar, `scaleX(${near(Math.min(1, a.sta / 100), 0.04)})`, null);
      }
    };
    const sheets = new Map<string, Promise<ImageBitmap>>();
    for (const k of tokens.values()) {
      const { art, side } = k.c.dataset as { art: string; side: Side }, id = `${side}:${art}`;
      if (!sheets.has(id)) sheets.set(id, new Promise<ImageBitmap>((ok) => {
        const img = new Image();
        img.onload = () => void createImageBitmap(prepare(img, TEAM[side])).then(ok);
        img.src = `/art/${art}.webp`;
      }));
      void sheets.get(id)!.then((sheet) => { k.sheet = sheet; });
    }
    /** 느린 기기에서 다시 쓰는 자세 그림 */
    const album = new WeakMap<ImageBitmap, Map<string, HTMLCanvasElement>>();
    const keep = (sheet: ImageBitmap, keeper: boolean, x: { key: string; pose: Pose }): [HTMLCanvasElement, boolean] => {
      const kept = album.get(sheet) ?? new Map<string, HTMLCanvasElement>(), had = kept.get(x.key);
      album.set(sheet, kept);
      if (had) return [had, false];
      const c = Object.assign(document.createElement("canvas"), { width: CELL.w, height: CELL.h });
      drawRig(c.getContext("2d")!, sheet, keeper, x.pose);
      kept.set(x.key, c);
      return [c, true];
    };
    /** 시작 대진이 화면을 가리고 있는 동안, 느린 기기면 걸음 그림을 미리 그려 둔다. */
    const ahead = (s: Scene) => {
      const until = performance.now() + 45;
      for (const x of [0, 1]) for (const a of s.actors) {
        const sheet = tokens.get(a.id)?.sheet;
        if (sheet) for (const q of pages(a.role === "GK").slice(x * 20, x ? undefined : 20)) if (keep(sheet, a.role === "GK", q)[1] && performance.now() > until) return;
      }
    };
    let order = "";
    // 글자나 원처럼 다시 칠해야 하는 것은 눈에 띄게 달라질 때만 바꾼다. 매 프레임 바꾸면 느린 기기에서 끊긴다.
    const wrote = new WeakMap<HTMLElement, { t?: string; o?: string }>();
    const lazy = (e: HTMLElement, t: string | null, o: string | null) => {
      const was = wrote.get(e) ?? {};
      if (t != null && was.t !== t) e.style.transform = was.t = t;
      if (o != null && was.o !== o) e.style.opacity = was.o = o;
      wrote.set(e, was);
    };
    // 쓰지 않는 효과 · 먼지 · 벤치 선수는 화면에서 빼 둔다. 투명해도 남아 있으면 매 프레임 합성 비용이 든다.
    const off = new WeakSet<HTMLElement>();
    const show = (e: HTMLElement, on: boolean) => {
      if (on !== off.has(e)) return;
      if (on) off.delete(e);
      else off.add(e);
      e.style.display = on ? "" : "none";
    };
    const kits = { shot: q("[data-kit=shot]"), save: q("[data-kit=save]"), goal: q("[data-kit=goal]") };
    const near = (v: number, step: number) => (Math.round(v / step) * step).toFixed(2);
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
    const effects = (s: Shot, still: boolean, bx: number, by: number): { x: number; y: number } => {
      show(kits.shot, !!s.shotFx);
      show(kits.save, !!s.saveFx);
      show(kits.goal, !!s.goalFx);
      const a = s.shotFx, b = s.saveFx, out = (k: number) => 1 - (1 - k) ** 3;
      if (a) {
        const k = a.t / FX.shot, { x, y } = at(a.x, a.y), m = a.big ? 1.35 : 1;
        el.dataset.fx = a.side;
        put(fx.ring, x, y, `scale(${still ? 1 : (0.2 + out(k) * 1.5) * m})`, 1 - k);
        put(fx.burst, x, y, `rotate(${a.x * 7}deg) scale(${still ? 0.8 : (0.35 + out(Math.min(1, k * 2.2)) * 0.95) * m})`, k < 0.25 ? 1 : 1 - (k - 0.25) / 0.45);
        const end = at(a.to.x, a.to.y), ang = Math.atan2(end.y - 22 - y, end.x - x), far = Math.hypot(bx - x, by - y), fly = s.flight && s.play?.shot && !s.play.done;
        put(fx.comet, bx, by, `rotate(${ang}rad) scale(${Math.min(1.25, far / 80) * m},${m})`, fly && !still ? 1 : 0);
        fx.dark.style.opacity = String(still ? 0 : 0.42 * Math.sin(Math.min(1, k) * Math.PI));
      }
      const g = s.goalFx;
      if (g) {
        // 골: 골망에서 빛살과 물결이 퍼지고 조각이 튀며, 득점 선수에게 조명이 비친다.
        const k = g.t / FX.goal, { x, y } = at(g.x, g.y), m = g.big ? 1.25 : 1, down = Math.sign(g.to.y - g.y);
        el.dataset.fx = g.side;
        put(fx.rays, x, y, `rotate(${k * 40}deg) scale(${still ? 1 : (0.3 + out(Math.min(1, k * 2.5)) * 0.9) * m})`, k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55);
        put(fx.gwave, x, y, `scale(${still ? 1 : (0.2 + out(Math.min(1, k * 1.7)) * 3.6) * m})`, 1 - k * 1.7);
        put(fx.gwave2, x, y, `scale(${still ? 0.7 : (0.1 + out(Math.min(1, Math.max(0, k - 0.12) * 1.7)) * 2.7) * m})`, k < 0.12 ? 0 : 1.1 - k * 1.6);
        fx.light.style.opacity = String(still ? 0 : Math.max(0, 0.5 - k * 2.6));
        const hero = s.actors.find((p) => s.play && p.id === s.play.e.id);
        const lit = hero && at(hero.x, hero.y);
        if (lit) put(fx.spot, lit.x, lit.y, `scale(${lit.s})`, Math.min(1, k * 6) * Math.min(1, (1 - k) * 3) * 0.9);
        else fx.spot.style.opacity = "0";
        shards.forEach((e, i) => {
          const turn = (i / (shards.length - 1) - 0.5) * 2.9, r = out(k) * (78 + ((i * 37) % 70)) * m;
          put(e, x + Math.sin(turn) * r, y + Math.cos(turn) * down * r + k * k * 46, `rotate(${i * 47 + k * 420}deg) scale(1,${Math.cos(k * 14 + i)})`, still ? 0 : 1.3 - k * 1.3);
        });
      }
      if (!b) {
        const j = g && !still ? Math.max(0, 1 - g.t / 0.3) * 5 : 0;
        return { x: Math.sin((g?.t ?? 0) * 90) * j, y: Math.cos((g?.t ?? 0) * 75) * j };
      }
      const k = b.t / FX.save, spot = at(b.x, b.y), x = spot.x, y = spot.y - 24, m = b.big ? 1.3 : 1;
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
    let at = lens(w, h).at;
    const fit = () => {
      w = el.clientWidth;
      h = el.clientHeight;
      const l = lens(w, h);
      at = l.at;
      turf.style.transform = l.turf;
      // 골대는 세워 둔 그림이라 크기가 바뀔 때만 자리를 잡는다.
      nets.forEach((n, i) => {
        const a = at(39.5, i * 100), b = at(60.5, i * 100), wide = b.x - a.x, tall = wide * (i ? 0.36 : 0.46);
        Object.assign(n.style, { left: `${a.x}px`, top: `${a.y - tall}px`, width: `${wide}px`, height: `${tall}px` });
      });
    };
    const size = new ResizeObserver(fit);
    size.observe(el);
    fit();
    const cam = { x: w / 2, y: h / 2, s: 1 }, drag = { x: 0, y: 0 };
    /**
     * 선수를 세울 자리. 카메라가 당겨져 화면 끝에 걸린 선수는 몸이 잘리지 않게 안쪽으로 들이고, 더 멀어지면 흐려지며 사라진다.
     * 벤치에서 드나드는 선수는 경기장 밖에서 오가므로 그대로 둔다.
     */
    const inside = (a: { x: number; y: number; leaving?: boolean }) => {
      const p = at(a.x, a.y), k = cam.s;
      if (a.leaving || a.x > 100) return { ...p, fade: 1, bench: true };
      const half = 26 * p.s * k, tall = 80 * p.s * k, x = (p.x - cam.x) * k + w / 2, y = (p.y - cam.y) * k + h / 2;
      const nx = Math.min(w - half - 11, Math.max(half + 11, x)), ny = Math.min(h - 14, Math.max(tall + 8, y)), far = Math.max(Math.abs(x - nx) / half, Math.abs(y - ny) / (tall * 0.6));
      return { x: cam.x + (nx - w / 2) / k, y: cam.y + (ny - h / 2) / k, s: p.s, fade: Math.min(1, Math.max(0, (1.7 - far) / 0.7)), bench: false };
    };
    /** 카메라: 평소에는 공을 따라가고, 슛에는 골문 쪽으로 당기고, 골 뒤에는 득점 선수를 잡는다. */
    const aim = (s: Shot, dt: number, cut: boolean, tight: number) => {
      const b = at(s.ball.x, s.ball.y), p = s.play, wide = !cut && ((runner.note != null && runner.t - runner.note.at < 1.6) || s.actors.some((a) => a.x > 101) || runner.t < 1.4);
      let x = b.x, y = b.y - 26, to = wide ? 1 : s.ball.y < 30 || s.ball.y > 74 ? 1.42 : 1.28, rate = 2.6;
      if (p && !wide) {
        const hero = s.actors.find((a) => a.id === p.e.id), g = at(50, p.e.side === "home" ? 0 : 100);
        if (p.done && p.e.kind === "goal" && hero) {
          const c = at(hero.x, hero.y);
          [x, y, to, rate] = [c.x, c.y - 34, 1.62, 3.4];
        } else [x, y, to, rate] = [(b.x * 2 + g.x) / 3, (b.y * 2 + g.y) / 3 - 22, p.shot ? 1.72 : 1.5, p.shot ? 7 : 3.6];
      }
      to *= tight;
      const k = cut ? 1 : 1 - Math.exp(-dt * rate);
      cam.s += (to - cam.s) * k;
      cam.x += (x - cam.x) * k;
      cam.y += (y - cam.y) * k;
      const half = { x: w / 2 / cam.s, y: h / 2 / cam.s };
      cam.x = Math.min(w - half.x, Math.max(half.x, cam.x));
      cam.y = Math.min(h - half.y, Math.max(half.y, cam.y));
    };
    let reel: Shot[] = [], play: { shots: Shot[]; t: number } | null = null, shown = 0;
    const endReplay = () => {
      if (!play) return;
      play = null;
      reel = [];
      past.length = 0;
      delete stage.dataset.replay;
      cam.s = 1.2;
    };
    const stage = el.parentElement!;
    el.addEventListener("click", endReplay);
    const past: { x: number; y: number }[] = [];
    /** 한 프레임에 걸리는 시간의 평균으로 정하는 여유. 1 이면 넉넉하고, 클수록 동작 그림을 드물게 바꾼다 */
    let lag = 1, pace = 16.7;
    let raf = 0, last = performance.now(), version = -1, logged = -1;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const real = (now - last) / 1000;
      last = now;
      if (real < 0.25) pace += (real * 1000 - pace) * 0.04;
      lag = Math.min(3, Math.max(1, (pace - 17.5) / 3.5 + 1));
      const s = runner.scene, still = calm.matches, dt = Math.min(0.1, real);
      // 감독이 교체나 포메이션을 누르면 다시보기를 끝내고 바로 적용한다.
      if (play && runner.orders.length) endReplay();
      if (play && !runner.over) {
        // 다시보기 동안 경기 시계는 멈춰 있다.
        play.t += dt * REPLAY.slow;
        const from = play.shots[0].play!.t, now = play.shots.find((x) => x.play!.t - from >= play!.t);
        if (now) {
          aim(now, dt, false, 1.22);
          paint(now, still);
          return;
        }
        endReplay();
      }
      if (!runner.over) runner.step(real);
      if (runner.t < 1.3 && lag > 1.15) ahead(s);
      if (s.play) {
        if (reel.length && reel[0].play!.e !== s.play.e) reel = [];
        reel.push(snap(s));
      }
      if (still) [cam.x, cam.y, cam.s] = [w / 2, h / 2, 1];
      else aim(s, dt * runner.speed, false, 1);
      paint(s, still);
      if (s.goalFx && s.goalFx.t > REPLAY.start && s.play?.e.side === "home" && shown < REPLAY.max && runner.speed === 1 && !still && !runner.over && !runner.clutch && !runner.orders.length) {
        const hit = s.play.build, end = hit + BUDGET.strike + REPLAY.after, shots = reel.filter((x) => x.play!.t >= hit - REPLAY.before && x.play!.t <= end);
        shown += 1;
        if (shots.length > 10) {
          play = { shots, t: 0 };
          past.length = 0;
          stage.dataset.replay = "";
          aim(shots[0], 0, true, 1.22);
          paint(shots[0], still); // 검은 띠와 이름표 자리를 같은 프레임에 바꾼다
        }
      }
      if (version !== runner.version) {
        version = runner.version;
        changed.current();
      }
    };
    let beat = -1;
    const paint = (s: Shot, still: boolean) => {
      // 다시 칠해야 하는 것(동작 그림 · 이름표 · 그림자)은 초당 30번, 모두 같은 순간에 바꾼다. 자리와 기울기는 매 프레임 움직인다.
      const now = Math.floor(performance.now() / 33.3), draw = now !== beat;
      beat = now;
      const here = new Set<string>();
      for (const a of s.actors) {
        const k = tokens.get(a.id);
        if (!k) continue;
        here.add(a.id);
        show(k.e, true);
        const away = a.leaving ? Math.max(0, Math.min(1, (BENCH.x + 1 - a.x) / 9)) : 1;
        const spot = inside(a);
        k.e.style.transform = `translate3d(${spot.x}px,${spot.y}px,0)`;
        k.e.style.opacity = String(away * spot.fade);
        if ((k.e.dataset.bench != null) !== spot.bench) k.e.toggleAttribute("data-bench", spot.bench);
        const v = Math.hypot(a.vx, a.vy), diving = a.dive > 0 && a.role === "GK";
        const anim = (k.anim ??= newAnim(a)), { kind, pose } = animate(anim, s, a);
        // 뛰어오르기 · 부딪힘 · 몸 날리기 · 달릴 때의 들썩임과 기울기
        const up = a.jump > 0 ? Math.abs(Math.sin((1.3 - a.jump) * 7.2)) * (still ? 4 : 26) : 0;
        const side = (a.bump > 0 && !still ? Math.sin(a.bump * 75) * 5 : 0) + (diving ? a.diveTo * 9 * Math.min(1, a.dive * 3) : 0);
        const lean = a.bump > 0 && !still ? Math.sin(a.bump * 60) * 0.16 : 0;
        const face = kind === "dive" ? a.diveTo : Math.sign(anim.yaw || 1) * Math.max(0.8, Math.abs(anim.yaw)), size = spot.s; // 0.8 아래로는 줄이지 않아 돌아설 때 종잇장처럼 얇아지지 않는다
        k.body.style.transform = `translate(${side}px,${-up}px) scale(${face * size},${size}) rotate(${lean}rad)`;
        if (draw) lazy(k.shadow, `scale(${near(size * (1 - up * 0.012), 0.08)})`, null);
        const star = a.id === s.holder || (s.play != null && a.id === s.play.e.id);
        if (draw && k.sheet) {
          // 화면 밖 선수는 그리지 않고, 천천히 움직이는 선수는 덜 자주 그린다. 기기가 버거우면(lag) 간격을 스스로 늘린다.
          const px = (spot.x - cam.x) * cam.s, py = (spot.y - 40 - cam.y) * cam.s, near = Math.abs(px) < w / 2 + 50 * cam.s && Math.abs(py) < h / 2 + 60 * cam.s, clockNow = performance.now();
          if (near && clockNow >= k.due) {
            k.due = clockNow + (kind !== "move" || anim.speed > 22 ? 30 : anim.speed > 4 ? 50 : 110) * lag;
            const g = k.c.getContext("2d")!;
            if (kind === "dive") drawDive(g, k.sheet, a.dive);
            else {
              const same = lag > 1.15 ? repeated(anim, a, s.clock) : null;
              if (same) {
                const page = keep(k.sheet, a.role === "GK", same)[0];
                g.setTransform(1, 0, 0, 1, 0, 0);
                g.clearRect(0, 0, CELL.w, CELL.h);
                g.drawImage(page, 0, 0);
              } else drawRig(g, k.sheet, a.role === "GK", pose);
            }
          }
          if (k.e.dataset.move !== kind) k.e.dataset.move = kind;
        }
        if (!still) {
          // 전력으로 달리면 한 걸음마다, 슬라이딩은 계속 먼지가 인다.
          const foot = Math.floor(anim.phase / Math.PI), px = spot.x, py = spot.y;
          if (foot !== lastStep.get(a.id) && v > 30) puff(px - face * 10, py, -face * 9, 0.8);
          if (kind === "slide" && a.slide < 0.38 && s.clock % 0.08 < 0.017) puff(px + face * 12, py, -face * 16, 1.5);
          lastStep.set(a.id, foot);
        }
        if (draw) lazy(k.ring, `scale(${near(size, 0.08)})`, star ? "1" : "0");
      }
      // 앞에 선 선수가 뒤 선수를 가리게 한다. 순서가 바뀔 때만 손댄다.
      const rows = [...s.actors].sort((a, b) => a.y - b.y).map((a) => a.id), key = rows.join();
      if (key !== order) {
        order = key;
        rows.forEach((id, i) => { const k = tokens.get(id); if (k) k.e.style.zIndex = String(i + 1); });
      }
      for (const [id, k] of tokens) if (!here.has(id)) {
        k.e.style.opacity = "0";
        show(k.e, false);
      }

      for (const d of dust) {
        d.life = Math.max(0, d.life - 0.045);
        show(d.e, d.life > 0);
        if (d.life === 0) continue;
        d.e.style.transform = `translate3d(${d.x + d.dx * (1 - d.life)}px,${d.y - 5 * (1 - d.life)}px,0) scale(${d.size * (1.7 - d.life)})`;
        d.e.style.opacity = String(d.life * 0.5);
      }

      const ground = at(s.ball.x, s.ball.y), high = lift(s) * ground.s;
      // 안쪽으로 들인 선수가 공을 몰면 공도 그만큼 따라간다. 갑자기 튀지 않게 조금씩 옮긴다.
      const owner = s.holder && !s.flight ? s.actors.find((a) => a.id === s.holder) : null, own = owner && at(owner.x, owner.y), put2 = owner && inside(owner);
      drag.x += ((own && put2 ? put2.x - own.x : 0) - drag.x) * 0.25;
      drag.y += ((own && put2 ? put2.y - own.y : 0) - drag.y) * 0.25;
      ground.x += drag.x;
      ground.y += drag.y;
      const bx = ground.x, by = ground.y - high;
      ball.style.transform = `translate3d(${bx}px,${by}px,0) scale(${ground.s})`;
      shade.style.transform = `translate3d(${bx}px,${ground.y + 2}px,0) scale(${ground.s * (1 + high * 0.012)})`;
      shade.style.opacity = String(0.55 - Math.min(0.35, high * 0.012));
      past.unshift({ x: bx, y: by });
      past.length = Math.min(past.length, TRAIL * 2);
      const fast = s.flight ? 1 : 0;
      trail.forEach((e, i) => {
        show(e, fast > 0);
        if (!fast) return;
        const p = past[Math.min(past.length - 1, (i + 1) * 2 - 1)];
        e.style.transform = `translate3d(${p.x}px,${p.y}px,0) scale(${1 - i / (TRAIL + 2)})`;
        e.style.opacity = String(fast * 0.5 * (1 - i / TRAIL));
      });
      const jolt = effects(s, still, bx, by);
      zoom.style.transform = `translate3d(${w / 2 - cam.x * cam.s + jolt.x}px,${h / 2 - cam.y * cam.s + jolt.y}px,0) scale(${cam.s})`;
      label(s);
      // 골이 들어가면 관중석이 들썩인다.
      crowd.style.transform = s.goalFx && !still ? `translateY(${-Math.abs(Math.sin(s.goalFx.t * 11)) * 5}px)` : "none";
      show(bars, play != null);
      nets.forEach((n, i) => {
        const hit = s.net && s.net.top === (i === 0) ? s.net.t / 0.7 : 0;
        n.style.transform = hit > 0 ? `scaleY(${1 + (still ? 0.25 : 0.75 * Math.abs(Math.cos((1 - hit) * 11))) * hit})` : "none";
      });
      const fuse = el.parentElement?.parentElement?.querySelector<HTMLElement>(".fuse i");
      if (fuse && runner.clutch) fuse.style.transform = `scaleX(${Math.max(0, runner.clutch.left / CLUTCH_SECONDS)})`;
      const count = s.log.pass + s.log.tackle + s.log.run + s.log.shot + s.log.save + s.log.goal, busy = s.play ? s.play.e.kind : "";
      if (logged !== count) {
        logged = count;
        el.dataset.log = JSON.stringify(s.log);
      }
      if (el.dataset.busy !== busy) el.dataset.busy = busy;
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
      el.removeEventListener("click", endReplay);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [runner, squad]);

  return (
    <div ref={root} className="field" role="img" aria-label="경기 장면" data-field>
      <div className="zoom" data-zoom>
        <Stand />
        <Pitch />
        <Net side="top" />
        <Net side="bottom" />
        {Array.from({ length: DUST }, (_, i) => <span key={i} className="dust" data-dust />)}
        {squad.map(({ card, side, art }) => (
          <div key={card.id} className={`tk ${side} ${card.youth ? "young" : ""}`} data-token={card.id} style={{ opacity: 0 }}>
            <span className="tk-shadow" /><span className="tk-ring" />
            <span className="tk-body"><canvas width={CELL.w} height={CELL.h} data-side={side} data-art={`${art}-r`} /></span>
          </div>
        ))}
        <span className="ballshade" data-ballshade />
        {Array.from({ length: TRAIL }, (_, i) => <span key={i} className="trail" data-trail />)}
        <span className="kit" data-kit="shot">
          <span className="fx dark" data-fx="dark" /><span className="fx comet" data-fx="comet"><i /><i /></span><span className="fx ring" data-fx="ring" /><Rays name="burst" n={14} />
        </span>
        <span className="kit" data-kit="save">
          <span className="fx wave" data-fx="wave" /><span className="fx wave two" data-fx="wave2" /><Rays name="flash" n={8} />
          {Array.from({ length: 7 }, (_, i) => <span key={i} className="fx spark" data-spark />)}
        </span>
        <span className="kit" data-kit="goal">
          <span className="fx spot" data-fx="spot" /><Rays name="rays" n={20} /><span className="fx gwave" data-fx="gwave" /><span className="fx gwave two" data-fx="gwave2" />
          {Array.from({ length: 13 }, (_, i) => <span key={i} className={`fx shard s${i % 3}`} data-shard />)}
          <span className="fx light" data-fx="light" />
        </span>
        <span className="ball" data-ball />
      </div>
      {/* 이름표는 카메라 밖에 두어, 당겨져도 글자 크기가 그대로이고 경기장 밖으로 나가지 않는다. */}
      <div className="labels" aria-hidden>
        {squad.map(({ card, side, no, name }) => (
          <span key={card.id} className={`tag ${side}`} data-tag={card.id} style={{ display: "none" }}><b>{no}</b><span>{name}</span><i /></span>
        ))}
      </div>
      <span className="bars" data-bars />
      <span className="replaytag" aria-hidden>다시보기</span>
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

const line = { fill: "none", stroke: "rgba(255,255,255,.62)", strokeWidth: 1.8 };
/** 관중석과 조명탑, 광고판. 자리는 정해진 규칙으로 뿌려 늘 같다. */
function Stand() {
  const tones = ["#2c4137", "#3a5347", "#55695e", "#74867c", "#8d6a5c", "#b9a878"];
  return (
    <div className="stand" aria-hidden>
      <svg viewBox="0 0 468 112" preserveAspectRatio="xMidYMax slice" data-crowd>
        {Array.from({ length: 9 }, (_, row) => Array.from({ length: 66 }, (_, i) => {
          const k = (i * 37 + row * 101) % 97;
          const x = i * 7.2 + (row % 2) * 3.6 + (k % 4) - 1.5, y = 20 + row * 11 + (k % 4), z = 0.8 + row * 0.04;
          return <path key={`${row}-${i}`} d={`M${x - 3.4 * z} ${y + 9}q0 -5.4 ${3.4 * z} -5.4t${3.4 * z} 5.4zM${x - 1.9 * z} ${y + 1.4}a${1.9 * z} ${1.9 * z} 0 1 0 ${3.8 * z} 0a${1.9 * z} ${1.9 * z} 0 1 0 ${-3.8 * z} 0`} fill={tones[k % tones.length]} opacity={0.3 + row * 0.07} />;
        }))}
      </svg>
      {[8, 50, 92].map((x) => <i key={x} className="lamp" style={{ left: `${x}%` }} />)}
      {[14, 31, 58, 73, 88].map((x, i) => <i key={x} className="snap" style={{ left: `${x}%`, top: `${34 + ((i * 29) % 40)}%`, animationDelay: `${i * 1.3}s` }} />)}
      <p>{GAME_NAME} <b>AI 순위가 만든 선수단</b> GenRank.com</p>
    </div>
  );
}
function Pitch() {
  return (
    <svg className="turf" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden>
      <rect x={-160} y={T - 14} width={W + 320} height={H + 60} fill="#15402a" />
      {Array.from({ length: 10 }, (_, i) => <rect key={i} x={L} y={T + (i * PH) / 10} width={PW} height={PH / 10 + 0.5} fill={i % 2 ? "#23774a" : "#1c633d"} />)}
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
  const width = 100, tall = side === "top" ? 46 : 36;
  return (
    <svg className={`net ${side}`} data-net={side} viewBox={`0 0 ${width} ${tall}`} preserveAspectRatio="none" aria-hidden>
      <path d={Array.from({ length: 15 }, (_, i) => `M${2 + i * 6.86} 2V${tall}`).join("") + Array.from({ length: 6 }, (_, i) => `M2 ${2 + i * 7}H${width - 2}`).join("")} stroke="rgba(255,255,255,.38)" strokeWidth=".7" />
      <path d={`M1.6 ${tall}V1.6H${width - 1.6}V${tall}`} fill="none" stroke="#fff" strokeWidth="3" />
    </svg>
  );
}
