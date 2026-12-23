// 선수의 관절 동작. 그림을 넘기지 않고 부위(몸통 · 팔 · 다리)를 실시간으로 돌려 이어지는 움직임을 만든다.
// 부위 그림은 scripts/rig-parts.py 가 만든 -r.webp 이고, 칸의 순서와 관절 자리(222×240 기준)가 그 파일과 같다.
import { paceOf, type Actor, type Scene } from "../motion";

export const CELL = { w: 160, h: 172 }, PARTS = 8;
const K = CELL.w / 222, GROUND = 233, FOOT = 8;
type P2 = readonly [number, number];
type Box = readonly [x0: number, y0: number, x1: number, y1: number];
type Limb = { up: Box; low: Box; j: readonly [P2, P2, P2] };
type Rig = { torso: Box; pelvis: P2; shoulders: readonly [P2, P2]; hips: readonly [P2, P2]; armN: Limb; armF: Limb | null; leg: Limb };
const FIELD: Rig = {
  torso: [14, 0, 196, 164], pelvis: [104, 144], shoulders: [[80, 91], [118, 91]], hips: [[100, 147], [109, 147]],
  armN: { up: [40, 72, 96, 128], low: [12, 92, 72, 152], j: [[80, 91], [56, 110], [33, 137]] },
  armF: { up: [104, 72, 156, 112], low: [132, 78, 182, 118], j: [[118, 91], [142, 99], [164, 103]] },
  leg: { up: [82, 128, 132, 196], low: [86, 168, 146, 240], j: [[104, 147], [112, 181], [106, 226]] },
};
// 골키퍼 그림은 앞팔이 가슴 앞에 붙어 있어 몸통과 함께 움직인다.
const KEEPER: Rig = {
  torso: [54, 0, 206, 166], pelvis: [112, 144], shoulders: [[104, 90], [128, 92]], hips: [[106, 147], [118, 147]],
  armN: { up: [60, 68, 118, 114], low: [54, 86, 104, 146], j: [[104, 90], [80, 99], [80, 126]] }, armF: null,
  leg: { up: [66, 128, 134, 196], low: [14, 164, 98, 240], j: [[106, 147], [82, 180], [46, 219]] },
};
const len = (a: P2, b: P2) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const legOf = (r: Rig) => len(r.leg.j[0], r.leg.j[1]) + len(r.leg.j[1], r.leg.j[2]);

/** 자세: 각도는 도(0 = 아래, + = 앞). hip 은 땅에서 골반까지의 높이, x 는 앞뒤 치우침 */
export type Pose = { lean: number; nT: number; nS: number; fT: number; fS: number; nU: number; nL: number; fU: number; fL: number; hip: number; x: number };
const KEYS = ["lean", "nT", "nS", "fT", "fS", "nU", "nL", "fU", "fL", "hip", "x"] as const;
const mix = (a: Pose, b: Pose, k: number): Pose => {
  const o = {} as Pose;
  for (const q of KEYS) o[q] = a[q] + (b[q] - a[q]) * k;
  return o;
};
const smooth = (k: number) => k * k * (3 - 2 * k);
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const rad = Math.PI / 180;
/** 더 낮은 발이 땅에 닿는 골반 높이 */
function stand(r: Rig, p: Omit<Pose, "hip">, lift = 0): Pose {
  const [a, b, c] = r.leg.j, t = len(a, b), s = len(b, c), reach = (T: number, S: number) => Math.max(t * Math.cos(T * rad), t * Math.cos(T * rad) + s * Math.cos(S * rad));
  return { ...p, hip: Math.max(14, reach(p.nT, p.nS), reach(p.fT, p.fS)) + FOOT + lift };
}
const make = (lean: number, near: P2, far: P2, armN: P2, armF: P2, x = 0) => ({ lean, nT: near[0], nS: near[1], fT: far[0], fS: far[1], nU: armN[0], nL: armN[1], fU: armF[0], fL: armF[1], x });
/** 시각마다 정해 둔 자세 사이를 부드럽게 잇는다 */
function along(k: number, keys: [number, Pose][]): Pose {
  const i = keys.findIndex(([t]) => t >= k);
  if (i <= 0) return keys[i < 0 ? keys.length - 1 : 0][1];
  const [t0, a] = keys[i - 1], [t1, b] = keys[i];
  return mix(a, b, smooth((k - t0) / (t1 - t0)));
}

/**
 * 걷기에서 전력 질주까지 이어지는 걸음. phase 한 바퀴가 두 걸음이고, power 0 은 걷기, 1 은 전력 질주다.
 * 디딘 발은 앞에서 뒤로 거의 편 채 밀고, 뒤로 간 발은 무릎을 접어 앞으로 가져온다. 몸은 두 발이 벌어져 떠 있을 때 가장 높다.
 */
function gait(r: Rig, phase: number, power: number, tired: number): Pose {
  const wide = (17 + 27 * power) * (1 - tired * 0.22), base = 3 + 8 * power, fold = (38 + 74 * power) * (1 - tired * 0.3), swing = (13 + 35 * power) * (1 - tired * 0.35), elbow = 24 + 66 * power - tired * 22;
  const leg = (f: number): P2 => {
    // 발을 떼는 순간(0.93)부터 무릎을 접고, 접은 채 앞으로 들어 올린 뒤 펴면서 몸 가까이에 딛는다.
    const u = (((f / Math.PI) % 2) + 2) % 2, t = base + wide * Math.cos(f), w = ((u - 0.93 + 2) % 2) / (1.08 + 0.26 * power);
    return [t, t - 7 - 12 * Math.sin(Math.min(1, u) * Math.PI) ** 2 - (w < 1 ? fold * Math.sin(Math.PI * w ** 0.86) : 0)];
  };
  const arm = (f: number): P2 => {
    const u = -5 + swing * Math.cos(f);
    return [u, u + elbow + 9 * power * Math.cos(f)];
  };
  const p = make(2 + 13 * power + tired * 13 + 1.5 * Math.cos(phase * 2), leg(phase), leg(phase + Math.PI), arm(phase + Math.PI), arm(phase));
  return { ...p, hip: legOf(r) * (0.965 - 0.03 * power - 0.03 * tired) + FOOT + (1 + 5.5 * power * (1 - tired * 0.6)) * (Math.cos(phase) ** 2 - 0.35) };
}
function rest(r: Rig, t: number, keeper: boolean, tired: number): Pose {
  const breath = Math.sin(t * (1.9 + tired)), sway = Math.sin(t * 0.8);
  if (keeper) return stand(r, make(6 + sway * 2, [-24 - breath * 2, 8 + breath * 3], [30 + breath * 2, -8 - breath * 3], [-46 + sway * 5, 6 + breath * 5], [0, 0]));
  if (tired > 0.6) return stand(r, make(30 + breath * 4, [15, -8], [-8, -24], [16 + breath * 3, 6], [26 + breath * 3, 10])); // 무릎을 짚고 숨을 고른다
  return stand(r, make(5 + breath * 1.4, [12 + sway * 2, -3], [-9 + sway * 2, -20], [-12 - breath * 3, 20 + breath * 3], [14 + breath * 3, 44 + breath * 3]));
}

export type Kind = "move" | "wind" | "kick" | "pass" | "trap" | "slide" | "stun" | "cheer" | "regret" | "crouch" | "dive";
/** 자세가 바뀔 때 이어 붙이는 시간(초) */
const BLEND: Record<Kind, number> = { move: 0.2, wind: 0.13, kick: 0.06, pass: 0.09, trap: 0.1, slide: 0.1, stun: 0.08, cheer: 0.16, regret: 0.22, crouch: 0.09, dive: 0 };
/** 선수마다 이어 가는 값: 걸음 위치, 매끈하게 한 속도, 바라보는 쪽(-1~1), 직전 자세 */
export type Anim = { clock: number; phase: number; speed: number; yaw: number; tilt: number; kind: Kind; from: Pose | null; since: number; last: Pose | null; still: number; /** 다이빙에서 일어나는 시간(초) */ rise: number };
export const newAnim = (a: Actor): Anim => ({ clock: -1, phase: a.phase * 2, speed: 0, yaw: a.face, tilt: 0, kind: "move", from: null, since: 1, last: null, still: 0, rise: 0 });

function kindOf(s: Pick<Scene, "play">, a: Actor): Kind {
  if (a.jump > 0) return "cheer";
  if (a.role === "GK") return a.dive > 0.64 ? "crouch" : a.dive > 0.1 ? "dive" : "move";
  if (a.kick > 0) return "kick";
  if (s.play && !s.play.shot && s.play.e.id === a.id && s.play.t > s.play.build - 0.2) return "wind";
  if (a.slide > 0) return "slide";
  if (a.stun > 0) return "stun";
  if (a.regret > 0) return "regret";
  if (a.pass > 0) return "pass";
  return a.trap > 0 ? "trap" : "move";
}

/** 이번 순간의 자세. 걸음은 실제로 움직인 거리만큼만 나아가 발이 미끄러지지 않는다. */
export function animate(n: Anim, s: Pick<Scene, "play" | "clock">, a: Actor): { kind: Kind; pose: Pose } {
  const r = a.role === "GK" ? KEEPER : FIELD, dt = n.clock < 0 ? 0 : clamp(s.clock - n.clock, 0, 0.1), v = Math.hypot(a.vx, a.vy);
  n.clock = s.clock;
  n.speed += (v - n.speed) * (1 - Math.exp(-dt * 9));
  n.still = v < 3 ? n.still + dt : 0;
  const tired = clamp((0.72 - paceOf(a.sta, a.all)) / 0.34), power = clamp((n.speed - 7) / 42), back = a.vx * a.face < -5 ? -1 : 1;
  n.phase += (back * v * dt * Math.PI * 2) / (13 + 20 * power);
  // 옆으로 달리면 옆모습, 위아래로 달리면 몸을 비스듬히 돌린 모습이 되게 폭을 줄인다. 돌아설 때도 이 값이 이어져 획 뒤집히지 않는다.
  const across = v > 4 ? Math.abs(a.vx) / v : 0.8, yaw = a.face * (0.84 + 0.16 * across);
  n.yaw += (yaw - n.yaw) * (1 - Math.exp(-dt * 13));

  const kind = kindOf(s, a);
  if (kind !== n.kind) {
    // 다이빙 뒤에는 웅크렸다가 일어난다.
    n.from = n.kind === "dive" ? { ...stand(r, make(52, [66, -62], [30, -96], [54, 30], [0, 0])), hip: 44 } : n.last;
    n.rise = n.kind === "dive" ? 0.5 : 0;
    n.since = 0;
    n.kind = kind;
  }
  n.since += dt;
  const calm = rest(r, s.clock + a.phase, a.role === "GK", tired * clamp(n.still * 1.5 - 0.3));
  const walk = gait(r, n.phase, power, tired), move = mix(calm, walk, smooth(clamp((n.speed - 1.5) / 5)));
  let pose = move;
  if (kind !== "move" && kind !== "dive") {
    const at = (lean: number, a1: P2, b: P2, c: P2, d: P2, x = 0, lift = 0) => stand(r, make(lean, a1, b, c, d, x), lift);
    const wind = at(-3, [-46, -112], [15, -4], [54, 84], [-50, -24]), hit = at(-12, [50, 45], [6, -8], [-44, -16], [46, 82]), through = at(-19, [96, 82], [-3, -20], [-70, -50], [60, 102], 0, 4);
    const done = (total: number, leftover: number) => clamp(1 - leftover / total);
    if (kind === "wind") pose = wind;
    if (kind === "kick") pose = along(done(0.45, a.kick), [[0, hit], [0.26, through], [0.5, through], [1, move]]);
    if (kind === "pass") pose = along(done(0.24, a.pass), [[0, mix(move, wind, 0.55)], [0.4, mix(move, hit, 0.8)], [1, move]]);
    if (kind === "trap") pose = along(done(0.2, a.trap), [[0, at(-2, [44, 18], [-4, -14], [-40, -14], [36, 66])], [1, move]]);
    if (kind === "slide") pose = along(done(0.45, a.slide), [[0, at(-22, [58, 34], [20, -58], [-50, -24], [48, 88])], [0.3, { ...at(-50, [80, 86], [74, -76], [-44, -30], [22, 70], -8), hip: 27 }], [0.75, { ...at(-46, [78, 84], [76, -80], [-42, -26], [28, 74], -8), hip: 27 }], [1, at(-14, [58, 0], [30, -54], [-28, 6], [34, 70])]]);
    if (kind === "stun") pose = along(done(0.45, a.stun), [[0, at(26, [-26, -58], [40, -10], [70, 96], [54, 50], -6)], [0.45, at(34, [30, -40], [-22, -60], [40, 74], [76, 98], -8)], [1, move]]);
    if (kind === "cheer") {
      const up = Math.abs(Math.sin((1.3 - a.jump) * 7.2)), wave = Math.sin(s.clock * 13) * 8;
      pose = mix(at(-6, [15, 2], [-13, -18], [-138 + wave, -176 + wave], [136 - wave, 178 - wave]), at(-9, [30, -56], [-12, -72], [-158 + wave, -178], [156 - wave, 176]), up);
    }
    if (kind === "regret") pose = at(18 + Math.sin(s.clock * 5) * 3, [11, -4], [-9, -18], [146, -34], [138, -26]);
    if (kind === "crouch") pose = at(24, [-34, -46], [50, -14], [40, 96], [0, 0]);
  }
  const join = n.rise || BLEND[kind];
  if (n.from && n.since < join) pose = mix(n.from, pose, smooth(n.since / join));
  // 빨라질 때는 앞으로, 멈출 때는 뒤로 몸이 쏠린다.
  const push = clamp((v - n.speed) * 0.7, -9, 9);
  n.tilt += (push - n.tilt) * (1 - Math.exp(-dt * 10));
  n.last = pose;
  return { kind, pose: { ...pose, lean: pose.lean + (kind === "move" ? n.tilt : 0) } };
}

const STEPS = 20, RESTS = 8, POWERS = [0.42, 0.85, 0.1] as const;
const page = (keeper: boolean, kind: "s" | "g", i: number, power: number, tired: number): { key: string; pose: Pose } => {
  const r = keeper ? KEEPER : FIELD;
  return kind === "s" ? { key: `s${i}`, pose: rest(r, ((i / RESTS) * Math.PI * 2) / 1.9, keeper, 0) } : { key: `g${i}/${power}/${tired}`, pose: gait(r, (i / STEPS) * Math.PI * 2, power, tired) };
};
/** 경기 전에 미리 그려 둘 자세(지치지 않은 걸음과 서 있기) */
export const pages = (keeper: boolean) => [...POWERS.slice(0, 2).flatMap((p) => Array.from({ length: STEPS }, (_, i) => page(keeper, "g", i, p, 0))), ...Array.from({ length: RESTS }, (_, i) => page(keeper, "s", i, 0, 0)), ...Array.from({ length: STEPS }, (_, i) => page(keeper, "g", i, POWERS[2], 0))];
/** 느린 기기용: 걷고 달리고 서 있는 자세를 몇 가지로 추려, 한 번 그린 그림을 다시 쓸 수 있게 한다. 다른 동작이면 null */
export function repeated(n: Anim, a: Actor, clock: number): { key: string; pose: Pose } | null {
  if (n.kind !== "move" || (n.from && n.since < (n.rise || BLEND.move))) return null;
  const keeper = a.role === "GK", turn = Math.PI * 2, tired = paceOf(a.sta, a.all) < 0.55 ? 0.8 : 0;
  if (n.speed < 3) return page(keeper, "s", Math.floor((((clock + a.phase) * 1.9) % turn) / turn * RESTS), 0, 0);
  const v = (n.speed - 7) / 42;
  return page(keeper, "g", Math.floor(((((n.phase % turn) + turn) % turn) / turn) * STEPS), v < 0.22 ? POWERS[2] : v < 0.62 ? POWERS[0] : POWERS[1], tired);
}

/**
 * 부위 그림을 자세대로 그린다. sheet 는 세 줄(그대로 · 어둡게 · 팀 색 외곽선)이다.
 * 외곽선을 모두 먼저 그려, 겹친 팔다리 사이에는 선이 생기지 않는다.
 */
export function drawRig(g: CanvasRenderingContext2D, sheet: ImageBitmap, keeper: boolean, p: Pose) {
  const r = keeper ? KEEPER : FIELD, lean = p.lean * (keeper ? 0.6 : 1) * rad, cos = Math.cos(lean), sin = Math.sin(lean), root: P2 = [111 + p.x, GROUND - p.hip];
  const joint = (q: P2): P2 => { const x = q[0] - r.pelvis[0], y = q[1] - r.pelvis[1]; return [root[0] + x * cos - y * sin, root[1] + x * sin + y * cos]; };
  const list: { cell: number; box: Box; from: P2; at: P2; turn: number; far: boolean }[] = [];
  const limb = (l: Limb, cell: number, at: P2, up: number, low: number, far: boolean) => {
    const [a, b, c] = l.j, face = (x: P2, y: P2) => Math.atan2(y[0] - x[0], y[1] - x[1]), n = len(a, b), knee: P2 = [at[0] + Math.sin(up * rad) * n, at[1] + Math.cos(up * rad) * n];
    list.push({ cell: cell + 1, box: l.low, from: b, at: knee, turn: face(b, c) - low * rad, far }, { cell, box: l.up, from: a, at, turn: face(a, b) - up * rad, far });
  };
  const near = () => limb(r.leg, 5, joint(r.hips[0]), p.nT, p.nS, false);
  if (r.armF) limb(r.armF, 3, joint(r.shoulders[1]), p.fU, p.fL, true);
  limb(r.leg, 5, joint(r.hips[1]), p.fT, p.fS, true);
  const under = p.nT < -34;
  if (under) near();
  list.push({ cell: 0, box: r.torso, from: r.pelvis, at: root, turn: lean, far: false });
  if (!under) near();
  limb(r.armN, 1, joint(r.shoulders[0]), p.nU, p.nL, false);

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, CELL.w, CELL.h);
  for (const line of [true, false]) for (const q of list) {
    const c = Math.cos(q.turn), s = Math.sin(q.turn), [x0, y0, x1, y1] = q.box, w = (x1 - x0) * K, h = (y1 - y0) * K;
    g.setTransform(c, s, -s, c, q.at[0] * K, q.at[1] * K);
    g.drawImage(sheet, q.cell * CELL.w + x0 * K, (line ? 2 : q.far ? 1 : 0) * CELL.h + y0 * K, w, h, (x0 - q.from[0]) * K, (y0 - q.from[1]) * K, w, h);
  }
}
/** 골키퍼의 다이빙은 그림 한 장을 기울여 그린다. left 는 다이빙이 끝나기까지 남은 시간 */
export function drawDive(g: CanvasRenderingContext2D, sheet: ImageBitmap, left: number) {
  const k = clamp((0.64 - left) / 0.54), turn = (-14 + 40 * k) * rad, up = Math.sin(Math.min(1, k * 1.5) * Math.PI) * 16;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, CELL.w, CELL.h);
  for (const row of [2, 0]) {
    g.setTransform(Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), 100 * K, 190 * K - up);
    g.drawImage(sheet, 7 * CELL.w, row * CELL.h, CELL.w, CELL.h, -100 * K, -190 * K, CELL.w, CELL.h);
  }
}
