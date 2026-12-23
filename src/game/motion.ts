// 경기 장면의 움직임. 결과는 engine 이 정하고, 여기서는 그 결과에 맞춰 선수와 공을 움직이기만 한다.
// 경기장 좌표: x 0~100(왼→오), y 0~100(0 = 상대 골문, 100 = 우리 골문)
import type { Pos } from "./config";
import type { Match, MatchEvent, Side } from "./engine";
import { spots } from "./layout";

/** 공격이 계산된 뒤 슛이 골문에 닿을 때까지 걸리는 시간(초). 점수와 중계는 이만큼 늦게 보여 준다. */
export const REVEAL = 1.45;
const SHOOT_AT = 1.0;

export type Actor = { id: string; name: string; cat: string; side: Side; role: Pos; sta: number; x: number; y: number; vx: number; vy: number; face: 1 | -1; pose: "run" | "kick" | "dive"; poseLeft: number; step: number; leaving: boolean; phase: number };
type Vec = { x: number; y: number };
type Flight = { from: Vec; to: Vec; t: number; dur: number; high: number; toId: string | null };
export type Scene = { actors: Actor[]; ball: Vec & { z: number }; holder: string | null; flight: Flight | null; hold: number; play: { e: MatchEvent; shot: boolean; spot: Vec; target: Vec } | null; last: number; calm: number; clock: number };

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** 그 팀이 공격하는 방향: 우리 팀은 위(-1), 상대는 아래(+1) */
const dir = (s: Side) => (s === "home" ? -1 : 1);
const goalY = (attacker: Side) => (attacker === "home" ? 0 : 100);

function bases(m: Match, side: Side) {
  const field = m[side].field;
  const at = spots(field.map((p) => p.role), true);
  return field.map((p, i) => ({ p, x: side === "home" ? at[i].x : 100 - at[i].x, y: side === "home" ? 50 + at[i].y / 2 : 50 - at[i].y / 2 }));
}

export function createScene(m: Match): Scene {
  const actors = (["home", "away"] as Side[]).flatMap((side) => bases(m, side).map(({ p, x, y }, i): Actor => ({
    id: p.card.id, name: p.card.label, cat: p.card.cat, side, role: p.role, sta: p.sta, x, y, vx: 0, vy: 0, face: side === "home" ? 1 : -1, pose: "run", poseLeft: 0, step: i, leaving: false, phase: i * 1.7 + (side === "home" ? 0 : 0.9),
  })));
  const first = actors.find((a) => a.side === "home" && a.role === "MF")!;
  return { actors, ball: { x: 50, y: 50, z: 0 }, holder: first.id, flight: null, hold: 0.6, play: null, last: 0, calm: 0, clock: 0 };
}

const isShot = (e: MatchEvent) => e.kind === "goal" || e.kind === "save" || e.kind === "miss";

/** 장면을 dt 초만큼 움직인다. t 는 경기 시각, expect 는 다음 공격의 예상(있으면 그 팀이 공을 돌리며 준비한다). rnd 는 0~1 난수 */
export function advance(s: Scene, m: Match, t: number, dt: number, expect: Side | null, rnd: () => number = Math.random) {
  s.clock += dt;
  sync(s, m);
  const actor = (id: string | null) => s.actors.find((a) => a.id === id && !a.leaving);
  const keeper = (side: Side) => s.actors.find((a) => a.side === side && a.role === "GK" && !a.leaving)!;
  const kick = (to: Vec, toId: string | null, speed: number, high = 0) => {
    s.flight = { from: { ...s.ball }, to: { ...to }, t: 0, dur: Math.max(0.12, dist(s.ball, to) / speed), high, toId };
    s.holder = null;
  };

  // 새로 계산된 공격 → 슛 장면 시작
  const shots = m.events.filter(isShot);
  if (shots.length > s.last) {
    s.last = shots.length;
    const e = shots[shots.length - 1];
    const x = 34 + rnd() * 32, g = goalY(e.side), left = rnd() < 0.5 ? -1 : 1;
    s.play = { e, shot: false, spot: { x, y: g - dir(e.side) * 21 }, target: e.kind === "goal" ? { x: 50 + left * 6.5, y: g } : e.kind === "save" ? { x: 50 + left * 4, y: g - dir(e.side) * 5 } : { x: 50 + left * 15, y: g + dir(e.side) * 2 } };
    const shooter = actor(e.id);
    if (shooter && s.holder !== shooter.id) kick({ x: (shooter.x + s.play.spot.x) / 2, y: (shooter.y + s.play.spot.y) / 2 }, shooter.id, 110, 1.5);
  }

  const play = s.play;
  if (play) {
    const since = t - play.e.t, shooter = actor(play.e.id), gk = keeper(play.e.side === "home" ? "away" : "home");
    if (!play.shot && since >= SHOOT_AT) {
      play.shot = true;
      if (shooter) {
        s.ball = { x: shooter.x, y: shooter.y, z: 0 };
        shooter.pose = "kick";
        shooter.poseLeft = 0.45;
        shooter.face = play.target.x >= shooter.x ? 1 : -1;
      }
      kick(play.target, play.e.kind === "save" ? gk.id : null, 1, play.e.kind === "miss" ? 5 : 2);
      s.flight!.dur = REVEAL - SHOOT_AT;
      gk.pose = "dive";
      gk.poseLeft = 0.9;
      gk.face = play.target.x >= gk.x ? 1 : -1;
    }
    // 골이면 세리머니 뒤 가운데에서, 아니면 골키퍼가 잡아 다시 시작한다.
    if (since >= REVEAL + (play.e.kind === "goal" ? 1.1 : 0.5)) {
      s.play = null;
      const other: Side = play.e.side === "home" ? "away" : "home";
      s.flight = null;
      if (play.e.kind === "goal") {
        const mf = s.actors.find((a) => a.side === other && a.role === "MF" && !a.leaving)!;
        s.ball = { x: 50, y: 50, z: 0 };
        s.holder = mf.id;
        s.calm = 0.7;
        s.hold = 0.8;
      } else {
        s.holder = gk.id;
        s.hold = 0.35;
      }
    }
  }
  s.calm = Math.max(0, s.calm - dt);

  // 공
  if (s.flight) {
    const f = s.flight;
    f.t += dt;
    const k = Math.min(1, f.t / f.dur), to = f.toId && !play?.shot ? (actor(f.toId) ?? f.to) : f.to;
    s.ball = { x: f.from.x + (to.x - f.from.x) * k, y: f.from.y + (to.y - f.from.y) * k, z: Math.sin(k * Math.PI) * f.high };
    if (k >= 1) {
      if (f.toId) [s.holder, s.flight, s.hold] = [f.toId, null, 0.45 + rnd() * 0.55];
      else if (!play) s.flight = null;
    }
  }
  let holder = actor(s.holder);
  if (!holder && !s.flight) {
    // 공을 가진 선수가 교체로 나갔으면 가까운 동료가 이어받는다.
    holder = s.actors.filter((a) => !a.leaving && a.role !== "GK").sort((a, b) => dist(a, s.ball) - dist(b, s.ball))[0];
    s.holder = holder.id;
  }
  if (holder && !play && s.calm === 0) {
    s.hold -= dt;
    if (s.hold <= 0) {
      const mates = s.actors.filter((a) => a.side === holder!.side && a.id !== holder!.id && !a.leaving && a.role !== "GK");
      const rivals = s.actors.filter((a) => a.side !== holder!.side && !a.leaving && a.role !== "GK");
      // 다음 공격이 상대 차례면 공을 뺏기고, 아니면 앞쪽 동료를 더 자주 찾는다.
      if (expect && expect !== holder.side) {
        const thief = rivals.sort((a, b) => dist(a, holder!) - dist(b, holder!))[0];
        kick(thief, thief.id, 70);
      } else {
        const scored = mates.map((a) => ({ a, v: (a.y - holder!.y) * dir(a.side) * 0.5 - Math.abs(dist(a, holder!) - 24) * 0.6 + rnd() * 26 })).sort((p, q) => q.v - p.v);
        kick(scored[0].a, scored[0].a.id, 85, 1);
      }
    }
  }

  // 선수
  const base = new Map((["home", "away"] as Side[]).flatMap((side) => bases(m, side).map((b) => [b.p.card.id, b] as const)));
  const attacking: Side | null = play?.e.side ?? holder?.side ?? actor(s.flight?.toId ?? null)?.side ?? null;
  const carrier = holder ?? actor(s.flight?.toId ?? null);
  const pressing = carrier && s.actors.filter((a) => a.side !== carrier.side && a.role !== "GK" && !a.leaving).sort((a, b) => dist(a, carrier) - dist(b, carrier))[0];
  for (const a of s.actors) {
    const b = base.get(a.id);
    let tx: number, ty: number, speed = 17;
    if (a.leaving || !b) [tx, ty, speed] = [a.x < 50 ? -12 : 112, a.y, 34];
    else if (s.calm > 0) [tx, ty, speed] = [b.x, b.y, 40];
    else if (a.role === "GK") {
      [tx, ty] = [50 + (s.ball.x - 50) * 0.16, a.side === "home" ? 95 : 5];
      if (play?.shot && a.side !== play.e.side) [tx, ty, speed] = [play.e.kind === "save" ? play.target.x : 50 + Math.sign(play.target.x - 50) * 3, ty, 40];
    } else {
      const push = a.side === attacking ? 7 : -3;
      tx = b.x + (s.ball.x - 50) * 0.22 + Math.sin(s.clock * 0.9 + a.phase * 2.1) * 4;
      ty = b.y + (s.ball.y - 50) * 0.3 + dir(a.side) * push + Math.cos(s.clock * 0.7 + a.phase) * 3;
      if (play && a.id === play.e.id) [tx, ty, speed] = play.shot ? (play.e.kind === "goal" ? [a.x > 50 ? 84 : 16, a.y, 26] : [a.x, a.y, 6]) : [play.spot.x, play.spot.y, 46];
      else if (a === holder) [tx, ty] = [a.x + (50 - a.x) * 0.1, clamp(a.y + dir(a.side) * 14, 16, 84)];
      else if (a === pressing) [tx, ty, speed] = [carrier!.x + (a.x < carrier!.x ? -5 : 5), carrier!.y + dir(carrier!.side) * 5, 21];
    }
    const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
    const want = Math.min(speed, d * 4), ease = 1 - Math.exp(-dt * 9);
    a.vx += ((d > 0.01 ? (dx / d) * want : 0) - a.vx) * ease;
    a.vy += ((d > 0.01 ? (dy / d) * want : 0) - a.vy) * ease;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    // 필드 선수는 골라인 안쪽에 머문다.
    if (a.role !== "GK" && !a.leaving) a.y = clamp(a.y, 9, 91);
    a.step += Math.hypot(a.vx, a.vy) * dt * 0.34;
    a.poseLeft = Math.max(0, a.poseLeft - dt);
    if (a.poseLeft === 0) {
      a.pose = "run";
      if (Math.abs(a.vx) > 2.5) a.face = a.vx > 0 ? 1 : -1;
    }
  }
  // 겹치지 않게 살짝 밀어낸다.
  for (const a of s.actors) for (const c of s.actors) {
    const d = dist(a, c);
    if (a === c || a.leaving || c.leaving || d > 8 || d < 0.01) continue;
    a.x += ((a.x - c.x) / d) * (8 - d) * dt * 3;
    a.y += ((a.y - c.y) / d) * (8 - d) * dt * 3;
  }
  s.actors = s.actors.filter((a) => !(a.leaving && (a.x < -10 || a.x > 110)));
  if (holder && !s.flight) {
    const f = Math.abs(holder.vx) > 2.5 ? Math.sign(holder.vx) : holder.face;
    const k = 1 - Math.exp(-dt * 16);
    s.ball = { x: s.ball.x + (holder.x + f * 2.6 - s.ball.x) * k, y: s.ball.y + (holder.y + 0.8 - s.ball.y) * k, z: 0 };
  }
}

/** 교체와 체력을 장면에 반영한다: 나간 선수는 옆줄로 뛰어나가고 새 선수는 옆줄에서 들어온다. */
function sync(s: Scene, m: Match) {
  for (const side of ["home", "away"] as Side[]) {
    const now = new Map(m[side].field.map((p) => [p.card.id, p]));
    for (const a of s.actors) {
      if (a.side !== side) continue;
      const p = now.get(a.id);
      if (!p) a.leaving = true;
      else [a.role, a.sta] = [p.role, p.sta];
    }
    for (const p of m[side].field) {
      if (s.actors.some((a) => a.side === side && a.id === p.card.id)) continue;
      const out = s.actors.find((a) => a.side === side && a.leaving);
      s.actors.push({ id: p.card.id, name: p.card.label, cat: p.card.cat, side, role: p.role, sta: p.sta, x: (out?.x ?? 0) < 50 ? -6 : 106, y: out?.y ?? 50, vx: 0, vy: 0, face: 1, pose: "run", poseLeft: 0, step: 0, leaving: false, phase: s.actors.length * 1.3 });
    }
  }
}
