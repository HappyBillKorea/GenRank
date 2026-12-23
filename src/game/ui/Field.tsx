"use client";

import { useEffect, useRef } from "react";
import { attack, type Match, type Side } from "../engine";
import { advance, createScene, type Actor, type Scene } from "../motion";
import { artKey } from "./icons";

type Props = { m: Match; t: number; over: boolean };
type Pose = "a" | "b" | "c";
const POSES: Pose[] = ["a", "b", "c"];
const TEAM: Record<Side, string> = { home: "#ffffff", away: "#ff6a4d" };
const SPRITE_H = 150; // 미리 그려 두는 높이(px)

/** 전신 그림에 팀 색 외곽선을 둘러 어두운 잔디 위에서도 팀이 보이게 한다. */
function outlined(img: HTMLImageElement, color: string): HTMLCanvasElement {
  const pad = 5, h = SPRITE_H, w = Math.round((img.naturalWidth / img.naturalHeight) * h);
  const shape = document.createElement("canvas");
  [shape.width, shape.height] = [w, h];
  const s = shape.getContext("2d")!;
  s.drawImage(img, 0, 0, w, h);
  s.globalCompositeOperation = "source-in";
  s.fillStyle = color;
  s.fillRect(0, 0, w, h);
  const c = document.createElement("canvas");
  [c.width, c.height] = [w + pad * 2, h + pad * 2];
  const g = c.getContext("2d")!;
  for (let i = 0; i < 16; i++) g.drawImage(shape, pad + Math.cos((i / 8) * Math.PI) * 2.6, pad + Math.sin((i / 8) * Math.PI) * 2.6);
  g.drawImage(img, pad, pad, w, h);
  return c;
}

export function Field({ m, t, over }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  // 그리기 루프는 React 밖에서 돈다. 최신 경기 상태만 넘겨받는다.
  const live = useRef({ m, t, over, at: 0 });
  useEffect(() => {
    live.current = { m, t, over, at: performance.now() };
  }, [m, t, over]);

  useEffect(() => {
    const c = ref.current!, g = c.getContext("2d")!;
    const scene: Scene = createScene(live.current.m);
    const sprites = new Map<string, HTMLCanvasElement>();
    const asked = new Set<string>();
    const load = (a: Actor) => {
      const k = `${a.side}:${a.cat}`;
      if (asked.has(k)) return;
      asked.add(k);
      for (const p of POSES) {
        const i = new Image();
        i.onload = () => sprites.set(`${k}:${p}`, outlined(i, TEAM[a.side]));
        i.src = `/art/${artKey(a.cat, a.role === "GK")}-${p}.webp`;
      }
    };
    let raf = 0, last = performance.now(), peeked: Match | null = null, expect: Side | null = null;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { m, over, at } = live.current;
      const t = live.current.t + Math.min(0.12, (now - at) / 1000);
      // 다음 공격을 할 팀만 미리 본다(결과는 감독이 개입하면 다시 계산된다).
      if (peeked !== m) {
        peeked = m;
        const next = m.schedule[0];
        expect = next == null ? null : (attack(m, next).events.find((e) => e.t === next && e.p != null)?.side ?? null);
      }
      const soon = m.schedule[0] != null && m.schedule[0] - t < 2.2;
      if (!over) advance(scene, m, t, dt, soon ? expect : null);
      scene.actors.forEach(load);
      const dpr = Math.min(3, window.devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) [c.width, c.height] = [Math.round(w * dpr), Math.round(h * dpr)];
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint(g, w, h, scene, sprites, calm);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="field" role="img" aria-label="경기 장면" data-field />;
}

/** 경기장 좌표 → 화면. 위쪽(먼 쪽)이 조금 좁고 선수도 조금 작다. */
function camera(w: number, h: number) {
  const top = 74, bottom = h - 16;
  return (x: number, y: number) => {
    const k = y / 100, scale = 0.78 + 0.22 * k;
    const half = (w / 2 - 14) * (0.8 + 0.2 * k);
    return { x: w / 2 + ((x - 50) / 50) * half, y: top + (bottom - top) * (k * 0.9 + k * k * 0.1), scale };
  };
}

function paint(g: CanvasRenderingContext2D, w: number, h: number, s: Scene, sprites: Map<string, HTMLCanvasElement>, calm: boolean) {
  const at = camera(w, h);
  const path = (pts: [number, number][], close = false) => {
    g.beginPath();
    pts.forEach(([x, y], i) => { const p = at(x, y); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
    if (close) g.closePath();
  };
  g.fillStyle = "#0b1a12";
  g.fillRect(0, 0, w, h);
  for (let i = -2; i < 10; i++) {
    path([[-9, i * 10], [109, i * 10], [109, i * 10 + 10.3], [-9, i * 10 + 10.3]], true);
    g.fillStyle = Math.abs(i % 2) ? "#1f6440" : "#1b5a39";
    g.fill();
  }
  g.strokeStyle = "rgba(255,255,255,.42)";
  g.lineWidth = 1.5;
  path([[0, 0], [100, 0], [100, 100], [0, 100]], true); g.stroke();
  path([[0, 50], [100, 50]]); g.stroke();
  for (const [a, b] of [[0, 16], [100, 84]]) { path([[24, a], [24, b], [76, b], [76, a]]); g.stroke(); }
  path(Array.from({ length: 41 }, (_, i) => [50 + Math.cos((i / 20) * Math.PI) * 15, 50 + Math.sin((i / 20) * Math.PI) * 9])); g.stroke();
  goal(g, at(41, 0), at(59, 0), 20);
  // 투광등이 닿지 않는 가장자리는 어둡게
  const light = g.createRadialGradient(w / 2, h * 0.48, h * 0.18, w / 2, h * 0.5, h * 0.72);
  light.addColorStop(0, "rgba(4,10,7,0)");
  light.addColorStop(1, "rgba(4,10,7,.72)");
  g.fillStyle = light;
  g.fillRect(0, 0, w, h);

  const holder = s.holder ?? s.play?.e.id;
  const order = [...s.actors].sort((a, b) => a.y - b.y);
  let drawn = false;
  const ball = () => {
    drawn = true;
    const p = at(s.ball.x, s.ball.y), r = 6 * p.scale;
    g.fillStyle = "rgba(0,0,0,.45)";
    g.beginPath(); g.ellipse(p.x, p.y + 1, r, r * 0.45, 0, 0, 7); g.fill();
    g.fillStyle = "#fff";
    g.strokeStyle = "#0a120e";
    g.lineWidth = 1.2;
    g.beginPath(); g.arc(p.x, p.y - r - s.ball.z * 7, r, 0, 7); g.fill(); g.stroke();
  };
  for (const a of order) {
    if (!drawn && s.ball.y < a.y) ball();
    const p = at(a.x, a.y), hgt = 92 * p.scale;
    const speed = Math.hypot(a.vx, a.vy), stride = Math.sin(a.step * Math.PI);
    g.fillStyle = "rgba(0,0,0,.42)";
    g.beginPath(); g.ellipse(p.x, p.y, hgt * 0.17, hgt * 0.05, 0, 0, 7); g.fill();
    if (a.id === holder) {
      g.strokeStyle = "#e2b13c";
      g.lineWidth = 2.2;
      g.beginPath(); g.ellipse(p.x, p.y, hgt * 0.22, hgt * 0.07, 0, 0, 7); g.stroke();
    }
    const pose: Pose = a.pose !== "run" ? "c" : Math.floor(a.step) % 2 ? "b" : "a";
    const img = sprites.get(`${a.side}:${a.cat}:${pose}`);
    if (img) {
      const k = hgt / SPRITE_H, bob = calm ? 0 : Math.abs(stride) * Math.min(3.2, speed * 0.16);
      g.save();
      g.translate(p.x, p.y - bob + 13 * k);
      g.scale(a.face, 1);
      if (!calm && a.pose === "run") g.rotate(Math.min(0.12, speed * 0.004));
      g.drawImage(img, (-img.width * k) / 2, -img.height * k, img.width * k, img.height * k);
      g.restore();
    } else {
      // 그림이 아직 안 왔을 때
      g.fillStyle = TEAM[a.side];
      g.beginPath(); g.arc(p.x, p.y - 14, 10, 0, 7); g.fill();
    }
  }
  if (!drawn) ball();
  goal(g, at(41, 100), at(59, 100), 24);
  // 이름과 체력은 선수 그림에 가리지 않게 마지막에 쓴다.
  for (const a of order) {
    const p = at(a.x, a.y);
    const label = a.name;
    g.font = "800 11.5px 'Pretendard Variable', Pretendard, sans-serif";
    g.textAlign = "center";
    const max = 78, text = g.measureText(label).width > max ? cut(g, label, max) : label;
    g.lineWidth = 3;
    g.strokeStyle = "rgba(4,10,7,.85)";
    g.strokeText(text, p.x, p.y + 13);
    g.fillStyle = a.side === "home" ? "#fff" : "#ffb3a3";
    g.fillText(text, p.x, p.y + 13);
    g.fillStyle = "rgba(0,0,0,.6)";
    g.fillRect(p.x - 17, p.y + 16, 34, 3);
    g.fillStyle = a.sta < 45 ? "#ff8a72" : "#6fd39a";
    g.fillRect(p.x - 17, p.y + 16, 0.34 * a.sta, 3);
  }
}
function goal(g: CanvasRenderingContext2D, l: { x: number; y: number }, r: { x: number; y: number }, h: number) {
  g.strokeStyle = "rgba(255,255,255,.16)";
  g.lineWidth = 0.8;
  g.beginPath();
  for (let x = l.x; x <= r.x; x += 6) { g.moveTo(x, l.y - h); g.lineTo(x, l.y); }
  for (let y = 0; y <= h; y += 6) { g.moveTo(l.x, l.y - y); g.lineTo(r.x, l.y - y); }
  g.stroke();
  g.strokeStyle = "rgba(255,255,255,.9)";
  g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(l.x, l.y); g.lineTo(l.x, l.y - h); g.lineTo(r.x, r.y - h); g.lineTo(r.x, r.y); g.stroke();
}
function cut(g: CanvasRenderingContext2D, s: string, max: number) {
  let t = s;
  while (t.length > 1 && g.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
