// 경기 장면의 움직임. 결과는 engine 이 정하고, 여기서는 그 이벤트를 재생하기만 한다(엔진의 값을 바꾸지 않는다).
// 경기장 좌표: x 0~100(왼→오), y 0~100(0 = 상대 골문, 100 = 우리 골문). 우리 팀은 위로 공격한다.
import type { Pos } from "./config";
import type { Match, MatchEvent, Side } from "./engine";
import { spots } from "./layout";
import { statsOf } from "./stats";

/** 연출의 시간 예산(경기 시계의 초). 공격 간격은 가장 짧아도 3.7초라 평소에는 밀리지 않는다. */
export const BUDGET = {
  /** 공을 받아 슛 자리로 가는 시간. 연출이 밀렸을 때는 rush 를 쓴다. */
  build: 1.0, rush: 0.45,
  /** 슛이 골문에 닿는 시간. 아래 넷은 밀려도 줄이지 않는다. */
  strike: 0.45, goal: 1.5, save: 0.55, miss: 0.6,
};
/** 벤치 자리(오른쪽 옆줄 밖) */
export const BENCH = { x: 109, home: 68, away: 32 };

export type Actor = {
  id: string; side: Side; role: Pos; sta: number; all: boolean;
  x: number; y: number; vx: number; vy: number; /** 천천히 따라가는 목표 자리와 다음에 돌아설 수 있을 때까지 남은 시간 */ gx: number; gy: number; turn: number; phase: number; leaving: boolean;
  /** 남은 시간(초): 몸싸움 흔들림 · 골 세리머니 · 몸 날리기 · 비틀거림 · 침투 */
  bump: number; jump: number; dive: number; stun: number; run: number; diveTo: number; runTo: Vec;
  /** 전신 그림: 바라보는 쪽, 달린 거리에 맞춘 걸음, 동작마다 남은 시간(슛 · 패스 · 받기 · 슬라이딩 · 아쉬움) */
  face: 1 | -1; step: number; kick: number; pass: number; trap: number; slide: number; regret: number;
};
type Vec = { x: number; y: number };
/** 특수효과: 생긴 자리, 지난 시간, 공이 나아가는 방향, 공격한 팀. big 은 승부처에서 고른 슛 */
export type Fx = { x: number; y: number; to: Vec; t: number; side: Side; big: boolean };
/** 특수효과가 보이는 시간(초) */
export const FX = { shot: 0.5, save: 0.7, goal: 1.4 };
type Flight = { from: Vec; to: Vec; t: number; dur: number; toId: string | null };
export type Scene = {
  actors: Actor[]; ball: Vec; holder: string | null; flight: Flight | null; hold: number;
  /** 재생을 기다리는 공격 이벤트 */
  queue: MatchEvent[];
  play: { e: MatchEvent; t: number; build: number; shot: boolean; done: boolean; spot: Vec; target: Vec } | null;
  tackle: { thief: string; victim: string; t: number } | null;
  /** 그리는 쪽에서 쓰는 효과: 슛 확대(남은 초), 골망 흔들림(남은 초와 어느 골문) */
  shotFx: Fx | null; saveFx: Fx | null; goalFx: Fx | null; zoom: number; net: { t: number; top: boolean } | null;
  calm: number; clock: number; nextRun: number;
  /** 무엇이 재생됐는지. 테스트와 화면 확인에 쓴다. */
  log: { pass: number; tackle: number; run: number; shot: number; save: number; goal: number };
};

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** 그 팀이 공격하는 방향: 우리 팀은 위(-1), 상대는 아래(+1) */
const dir = (s: Side) => (s === "home" ? -1 : 1);
const goalY = (attacker: Side) => (attacker === "home" ? 0 : 100);
const other = (s: Side): Side => (s === "home" ? "away" : "home");
export const isShot = (e: MatchEvent) => e.kind === "goal" || e.kind === "save" || e.kind === "miss";

/** 체력에 따른 움직임(0.3~1). 체력 58 위로는 그대로고 아래로 갈수록 느려진다. 올라운더는 더 늦게 느려진다. */
export const paceOf = (sta: number, all: boolean) => 0.3 + 0.7 * clamp((sta - (all ? -4 : 12)) / 46, 0, 1);

function bases(m: Match, side: Side) {
  const field = m[side].field;
  const at = spots(field.map((p) => p.role), true);
  return field.map((p, i) => ({ p, x: side === "home" ? at[i].x : 100 - at[i].x, y: side === "home" ? 50 + at[i].y / 2 : 50 - at[i].y / 2 }));
}
const actorOf = (p: Match["home"]["field"][number], side: Side, at: Vec, phase: number): Actor => ({
  id: p.card.id, side, role: p.role, sta: p.sta, all: statsOf(p.card).all, ...at, vx: 0, vy: 0, gx: at.x, gy: at.y, turn: 0, phase, leaving: false,
  bump: 0, jump: 0, dive: 0, stun: 0, run: 0, diveTo: 0, runTo: at,
  face: side === "home" ? 1 : -1, step: phase, kick: 0, pass: 0, trap: 0, slide: 0, regret: 0,
});

export function createScene(m: Match): Scene {
  const actors = (["home", "away"] as Side[]).flatMap((side) => bases(m, side).map(({ p, x, y }, i) => actorOf(p, side, { x, y }, i * 1.7 + (side === "home" ? 0 : 0.9))));
  const first = actors.find((a) => a.side === "home" && a.role === "MF")!;
  return {
    actors, ball: { x: 50, y: 50 }, holder: first.id, flight: null, hold: 0.6, queue: [], play: null, tackle: null, shotFx: null, saveFx: null, goalFx: null, zoom: 0, net: null, calm: 0, clock: 0, nextRun: 1.2,
    log: { pass: 0, tackle: 0, run: 0, shot: 0, save: 0, goal: 0 },
  };
}

/**
 * 장면을 경기 시계로 dt 초만큼 움직인다. m 은 화면에 서 있는 선수 구성, expect 는 곧 있을 공격을 할 팀(있으면 그 팀이 공을 갖게 한다).
 * 이번에 결과가 드러난(공이 골문에 닿은) 이벤트를 돌려준다. 점수와 중계는 이때 바꾼다.
 */
export function advance(s: Scene, m: Match, dt: number, expect: Side | null, rnd: () => number = Math.random): MatchEvent | null {
  let revealed: MatchEvent | null = null;
  // 연출이 2개 이상 밀리면 평상시 움직임과 패스를 건너뛰고 따라잡는다.
  const behind = s.queue.length >= 2;
  s.clock += dt;
  sync(s, m);
  const on = s.actors.filter((a) => !a.leaving);
  const actor = (id: string | null | undefined) => on.find((a) => a.id === id);
  // 벤치에서 아직 들어오는 중인 선수에게는 공을 주지 않는다.
  const field = (side: Side) => on.filter((a) => a.side === side && a.role !== "GK" && a.x <= 100);
  const loose = () => on.filter((a) => a.role !== "GK" && a.x <= 100);
  const keeper = (side: Side) => on.find((a) => a.side === side && a.role === "GK")!;
  const nearest = (list: Actor[], to: Vec) => [...list].sort((a, b) => dist(a, to) - dist(b, to))[0];
  const kick = (to: Vec, toId: string | null, speed: number) => {
    s.flight = { from: { ...s.ball }, to: { x: to.x, y: to.y }, t: 0, dur: Math.max(0.12, dist(s.ball, to) / speed), toId };
    s.holder = null;
  };
  const take = (a: Actor) => {
    [s.holder, s.flight] = [a.id, null];
    s.hold = 0.35 + rnd() * 0.5;
  };

  // ── 기다리던 공격 → 슛 장면 시작 ──
  if (!s.play && s.queue.length) {
    const e = s.queue.shift()!;
    s.tackle = null;
    const d = dir(e.side), g = goalY(e.side), left = rnd() < 0.5 ? -1 : 1;
    s.play = {
      e, t: 0, build: behind ? BUDGET.rush : BUDGET.build, shot: false, done: false, spot: { x: 34 + rnd() * 32, y: g - d * 24 },
      target: e.kind === "goal" ? { x: 50 + left * 6.5, y: g + d * 2.6 } : e.kind === "save" ? { x: 50 + left * 7, y: g - d * 4.5 } : { x: 50 + left * 16, y: g + d * 3 },
    };
    const shooter = actor(e.id);
    if (shooter && s.holder !== shooter.id) kick({ x: (shooter.x + s.play.spot.x) / 2, y: (shooter.y + s.play.spot.y) / 2 }, shooter.id, 115);
  }

  // ── 슛 → 골 · 선방 · 빗나감 ──
  const play = s.play;
  if (play) {
    play.t += dt;
    const since = play.t, end = play.build + BUDGET.strike, gk = keeper(other(play.e.side)), shooter = actor(play.e.id), d = dir(play.e.side);
    if (!play.shot && since >= play.build) {
      play.shot = true;
      s.log.shot += 1;
      s.zoom = 0.3;
      if (shooter) {
        shooter.kick = 0.45;
        shooter.face = play.target.x >= shooter.x ? 1 : -1;
        s.ball = { x: shooter.x + shooter.face * 5, y: shooter.y };
      }
      s.shotFx = { ...s.ball, to: play.target, t: 0, side: play.e.side, big: !!play.e.parts?.choice };
      kick(play.target, null, 1);
      s.flight!.dur = BUDGET.strike;
      gk.dive = 0.75;
      gk.diveTo = play.target.x >= gk.x ? 1 : -1;
    }
    if (!play.done && since >= end) {
      play.done = true;
      if (shooter && play.e.kind !== "goal") shooter.regret = 0.6;
      revealed = play.e;
      s.ball = { ...play.target };
      if (play.e.kind === "goal") {
        s.log.goal += 1;
        s.goalFx = { ...play.target, to: { x: play.target.x, y: play.target.y - d }, t: 0, side: play.e.side, big: !!play.e.parts?.choice };
        s.net = { t: 0.7, top: play.e.side === "home" };
        if (shooter) shooter.jump = 1.3;
        s.flight = null;
      } else if (play.e.kind === "save") {
        // 골키퍼 손에 맞고 옆으로 튕겨 나간다.
        s.log.save += 1;
        s.saveFx = { ...play.target, to: { x: play.target.x, y: play.target.y - d }, t: 0, side: other(play.e.side), big: !!play.e.parts?.choice };
        gk.bump = 0.25;
        kick({ x: clamp(play.target.x + (play.target.x > 50 ? 1 : -1) * (16 + rnd() * 10), 8, 92), y: play.target.y - d * (12 + rnd() * 8) }, null, 62);
      }
    }
    if (since >= end + BUDGET[play.e.kind as "goal" | "save" | "miss"]) {
      const side = other(play.e.side);
      s.play = null;
      if (play.e.kind === "goal") {
        s.ball = { x: 50, y: 50 };
        take(on.find((a) => a.side === side && a.role === "MF")!);
        s.calm = s.queue.length ? 0 : 0.6;
      } else if (play.e.kind === "save") {
        const a = nearest(field(side), s.ball);
        kick(a, a.id, 60);
      } else {
        s.ball = { x: gk.x, y: gk.y };
        take(gk);
        s.hold = 0.35;
      }
    }
  }
  s.calm = Math.max(0, s.calm - dt);
  s.zoom = Math.max(0, s.zoom - dt);
  if (s.shotFx && (s.shotFx.t += dt) > FX.shot) s.shotFx = null;
  if (s.saveFx && (s.saveFx.t += dt) > FX.save) s.saveFx = null;
  if (s.goalFx && (s.goalFx.t += dt) > FX.goal) s.goalFx = null;
  if (s.net && (s.net.t -= dt) <= 0) s.net = null;

  // ── 공 ──
  if (s.flight) {
    const f = s.flight;
    f.t += dt;
    const k = Math.min(1, f.t / f.dur), ease = f.toId ? k : 1 - (1 - k) * (1 - k), to = actor(f.toId) ?? f.to;
    s.ball = { x: f.from.x + (to.x - f.from.x) * ease, y: f.from.y + (to.y - f.from.y) * ease };
    if (k >= 1) {
      const got = actor(f.toId);
      if (got) {
        take(got);
        got.trap = 0.2;
        // 받는 선수가 앞으로 튀어나간다.
        got.vy += dir(got.side) * 26 * paceOf(got.sta, got.all);
      } else if (!play) take(nearest(loose(), s.ball));
      else s.flight = null;
    }
  }
  let holder = actor(s.holder);
  if (!holder && !s.flight && !play) {
    // 공을 가진 선수가 교체로 나갔으면 가까운 선수가 이어받는다.
    holder = nearest(loose(), s.ball);
    take(holder);
  }

  // ── 태클: 공을 뺏을 선수가 달려들어 부딪히고 소유가 바뀐다 ──
  if (s.tackle) {
    const thief = actor(s.tackle.thief), victim = actor(s.tackle.victim);
    s.tackle.t += dt;
    if (!thief || !victim || play || s.holder !== victim.id) s.tackle = null;
    else if (dist(thief, victim) < 9 || s.tackle.t > 0.7) {
      thief.slide = Math.max(thief.slide, 0.3);
      for (const a of [thief, victim]) a.bump = 0.32;
      victim.stun = 0.45;
      s.log.tackle += 1;
      s.tackle = null;
      take(thief);
      holder = thief;
    }
  }

  if (s.tackle) {
    // 부딪히기 직전에 몸을 던진다.
    const thief = actor(s.tackle.thief)!;
    if (thief.slide === 0 && dist(thief, actor(s.tackle.victim)!) < 19) thief.slide = 0.45;
  }

  // ── 공을 가진 선수의 판단 ──
  if (holder && !play && !s.tackle && s.calm === 0) {
    s.hold -= dt;
    const mine = holder.side;
    if (expect && expect !== mine) {
      const thief = nearest(field(expect), holder);
      s.tackle = { thief: thief.id, victim: holder.id, t: 0 };
    } else if (s.hold <= 0) {
      if (!expect && holder.role !== "GK" && rnd() < 0.16) {
        const thief = nearest(field(other(mine)), holder);
        if (dist(thief, holder) < 22) s.tackle = { thief: thief.id, victim: holder.id, t: 0 };
      }
      if (!s.tackle) {
        const from = holder;
        const best = field(mine).filter((a) => a !== from)
          .map((a) => ({ a, v: (a.y - from.y) * dir(mine) * 0.5 - Math.abs(dist(a, from) - 26) * 0.5 + (a.run > 0 ? 22 : 0) + rnd() * 24 })).sort((p, q) => q.v - p.v)[0].a;
        s.log.pass += 1;
        from.pass = 0.24;
        if (Math.abs(best.x - from.x) > 3) from.face = best.x > from.x ? 1 : -1;
        kick(best, best.id, 110);
      }
    }
  }
  const owner: Side | null = play?.e.side ?? holder?.side ?? actor(s.flight?.toId)?.side ?? null;
  const carrier = holder ?? actor(s.flight?.toId);

  // ── 침투: 공격수 한 명이 빈 공간으로 달린다. 지친 선수는 드물게 달린다 ──
  s.nextRun -= dt;
  if (owner && !play && s.calm === 0 && s.nextRun <= 0) {
    const fit = field(owner).filter((a) => a !== holder && a.run === 0).sort((a, b) => Number(b.role === "FW") - Number(a.role === "FW") || b.sta - a.sta)[0];
    if (fit) {
      const pace = paceOf(fit.sta, fit.all), foes = field(other(owner)), y = goalY(owner) - dir(owner) * 16;
      fit.runTo = [18, 34, 50, 66, 82].map((x) => ({ x, y })).sort((p, q) => Math.min(...foes.map((f) => dist(f, q))) - Math.min(...foes.map((f) => dist(f, p))))[0];
      fit.run = 1.2;
      s.log.run += 1;
      s.nextRun = (1.5 + rnd() * 0.8) / (pace * pace);
    } else s.nextRun = 0.5;
  }

  // ── 선수마다 갈 곳 ──
  const base = new Map((["home", "away"] as Side[]).flatMap((side) => bases(m, side).map((b) => [b.p.card.id, b] as const)));
  const pressing = carrier && nearest(field(other(carrier.side)), carrier);
  const runner = on.find((a) => a.run > 0 && a.side === owner);
  const marker = runner && nearest(field(other(runner.side)).filter((a) => a !== pressing), runner);
  for (const a of s.actors) {
    const b = base.get(a.id), pace = paceOf(a.sta, a.all), d = dir(a.side), own = a.side === "home" ? 100 : 0;
    let tx: number, ty: number, speed = 32 * pace, direct = true;
    for (const k of ["bump", "jump", "dive", "turn", "stun", "run", "kick", "pass", "trap", "slide", "regret"] as const) a[k] = Math.max(0, a[k] - dt);
    if (a.leaving || !b) [tx, ty, speed] = [BENCH.x, BENCH[a.side], 48];
    else if (a.x > 100) [tx, ty, speed] = [b.x, b.y, 52];
    else if (s.calm > 0) [tx, ty, speed] = [b.x, b.y, 46];
    else if (a.role === "GK") {
      [tx, ty] = [50 + (s.ball.x - 50) * 0.18, own === 100 ? 94.5 : 5.5];
      if (a.dive > 0 && play) [tx, speed] = [play.e.kind === "save" ? play.target.x : 50 + a.diveTo * 5, 46];
    } else {
      // 평상시: 자리 주변에서 흔들리며 공 쪽으로 쏠린다.
      tx = b.x + (s.ball.x - 50) * 0.3 + Math.sin(s.clock * 0.55 + a.phase * 2.1) * 2.2;
      direct = false;
      ty = b.y + (s.ball.y - 50) * 0.42 + Math.cos(s.clock * 0.45 + a.phase) * 1.8 + (a.side === owner ? d * 8 : 0);
      if (owner && a.side !== owner) {
        // 수비: 공과 우리 골문 사이로 좁힌다.
        const k = a.role === "DF" ? 0.38 : 0.26;
        tx += ((s.ball.x + 50) / 2 - tx) * k;
        ty += ((s.ball.y * 0.55 + own * 0.45) - ty) * k * 0.7;
      }
      if (play && a.id === play.e.id) [tx, ty, speed] = !play.shot ? [play.spot.x, play.spot.y, 30 + 26 * pace] : play.e.kind === "goal" && play.done ? [a.x > 50 ? 80 : 20, goalY(a.side) - d * 20, 26] : [a.x, a.y, 8];
      else if (s.tackle?.thief === a.id) [tx, ty, speed] = [carrier!.x, carrier!.y, 62];
      else if (a.run > 0 && a.side === owner) [tx, ty, speed] = [a.runTo.x, a.runTo.y, 58 * pace];
      else if (a === holder) [tx, ty, speed] = [a.x + (50 - a.x) * 0.15, clamp(a.y + d * 16, 18, 82), 34 * pace];
      else if (a === pressing) [tx, ty, speed] = [carrier!.x + (a.x < carrier!.x ? -8 : 8), carrier!.y + dir(carrier!.side) * 9, 42 * pace];
      else if (a === marker) [tx, ty, speed] = [runner!.x + (runner!.x < 50 ? 9 : -9), runner!.y + dir(runner!.side) * 6, 50 * pace];
      if (a.stun > 0) speed = 3;
    }
    // 특별한 일이 없는 선수는 목표를 천천히 따라가고, 거의 다 왔으면 선다. 공이 오갈 때마다 모두가 꿈틀대지 않는다.
    direct ||= (play != null && a.id === play.e.id) || a === holder || a === pressing || a === marker || s.tackle?.thief === a.id || a.run > 0;
    const follow = direct ? 1 : 1 - Math.exp(-dt * 3.2);
    a.gx += (tx - a.gx) * follow;
    a.gy += (ty - a.gy) * follow;
    const dx = a.gx - a.x, dy = a.gy - a.y, far = Math.hypot(dx, dy), near = direct ? 0.4 : Math.hypot(a.vx, a.vy) < 4 ? 4.5 : 1.6;
    const want = far < near ? 0 : Math.min(speed, far * (a.role === "GK" || a.leaving ? 4 : 1 + 2.6 * pace));
    // 속도는 다리 힘만큼만 바뀐다: 천천히 붙고, 멈출 때는 조금 빨리 줄고, 방향은 휘어 돈다.
    const ax = (far > 0.01 ? (dx / far) * want : 0) - a.vx, ay = (far > 0.01 ? (dy / far) * want : 0) - a.vy, gap = Math.hypot(ax, ay);
    const urgent = a.role === "GK" || a.x > 100 || a.leaving || s.tackle?.thief === a.id || (play != null && a.id === play.e.id), most = (urgent ? 260 : direct ? 175 : 125) * (0.6 + 0.4 * pace) * dt, step = Math.min(1, most / Math.max(gap, 0.001));
    a.vx += ax * step;
    a.vy += ay * step;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.step += Math.hypot(a.vx, a.vy) * dt * 0.4;
    if (a.kick === 0 && a.pass === 0 && a.dive === 0 && a.slide === 0) {
      // 달릴 때는 가는 쪽을, 서 있을 때는 공을 본다.
      const v = Math.hypot(a.vx, a.vy), to = Math.abs(a.vx) > Math.max(6, v * 0.28) ? Math.sign(a.vx) : v < 6 && a !== holder && Math.abs(s.ball.x - a.x) > 9 ? Math.sign(s.ball.x - a.x) : a.face;
      // 한 번 돌아서면 잠깐은 다시 돌아서지 않는다.
      if (to !== a.face && a.turn === 0) [a.face, a.turn] = [to as 1 | -1, 0.55];
    }
    if (a.role !== "GK" && !a.leaving) a.y = clamp(a.y, 11, 89);
    if (!a.leaving && a.x < 100) a.x = clamp(a.x, 3, 97);
  }
  // 토큰이 겹치지 않게 밀어낸다(가로가 좁은 화면이라 가로 거리는 조금 작게 친다).
  for (const a of on) for (const c of on) {
    const dx = (a.x - c.x) * 0.85, dy = a.y - c.y, d = Math.hypot(dx, dy);
    if (a === c || d > 14 || d < 0.01 || a.x > 100 || c.x > 100) continue;
    if (s.tackle && [s.tackle.thief, s.tackle.victim].every((id) => id === a.id || id === c.id)) continue;
    // 밀어내는 힘을 속도에 더해, 미끄러지지 않고 걸어서 비켜선다. 많이 겹쳤을 때만 자리를 바로 고친다.
    const force = (14 - d) * dt * 26, fix = Math.max(0, 8 - d) * dt * 7;
    a.vx += (dx / d) * force;
    a.x += (dx / d) * fix;
    if (a.role !== "GK") {
      a.vy += (dy / d) * force;
      a.y += (dy / d) * fix;
    }
  }
  s.actors = s.actors.filter((a) => !(a.leaving && Math.abs(a.x - BENCH.x) < 2 && Math.abs(a.y - BENCH[a.side]) < 3));
  if (holder && !s.flight) {
    // 드리블: 공은 바라보는 쪽 발 앞에 붙는다.
    const k = 1 - Math.exp(-dt * 14), stride = Math.abs(Math.sin(holder.step * Math.PI / 4));
    s.ball = { x: s.ball.x + (holder.x + holder.face * (6 + stride * 2.5) - s.ball.x) * k, y: s.ball.y + (holder.y + 0.6 - s.ball.y) * k };
  }
  return revealed;
}

/** 교체와 체력을 장면에 반영한다: 나간 선수는 벤치로, 새 선수는 벤치에서 뛰어 들어온다. */
function sync(s: Scene, m: Match) {
  for (const side of ["home", "away"] as Side[]) {
    const now = new Map(m[side].field.map((p) => [p.card.id, p]));
    for (const a of s.actors) {
      if (a.side !== side) continue;
      const p = now.get(a.id);
      if (!p) a.leaving = true;
      else [a.role, a.sta] = [p.role, p.sta];
    }
    for (const p of m[side].field) if (!s.actors.some((a) => a.id === p.card.id)) s.actors.push(actorOf(p, side, { x: BENCH.x, y: BENCH[side] }, s.actors.length * 1.3));
  }
}
