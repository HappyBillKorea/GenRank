import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES } from "../src/game/config";
import { attack, createMatch, rand, type Match, type Side } from "../src/game/engine";
import { BUDGET, paceOf } from "../src/game/motion";
import { MatchRunner } from "../src/game/runner";
import { myTeam, newSave, offerTeams, rivalOf } from "../src/game/save";
import { buildSnapshot } from "../src/game/server";
import { statsOf } from "../src/game/stats";

// 시즌 상대를 정하는 난수를 고정해 시험이 늘 같은 경기로 돈다.
let ids = 0;
crypto.randomUUID = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}` as const;
const snap = buildSnapshot(CATEGORIES.map(({ key }, c) => ({ key, name: key, aiTotal: 6, trials: 24, questions: 6, rows: Array.from({ length: 60 }, (_, i) => i).filter((i) => (c * 7 + i * 5) % CATEGORIES.length < (i % 14) + 2).map((i, r) => ({ id: `b${i}`, name: `시험${i}`, rank: r + 1, prev: r + 1, ai: 6, mentions: 12, sources: r % 25, old: null })) })), new Map(), "2026-12-20", "");

// 시즌 상대는 새 저장본마다 달라지므로, 같은 시드는 같은 경기를 쓴다.
const games = new Map<number, Match>();
const kickoff = (seed: number): Match => structuredClone(games.get(seed) ?? games.set(seed, deal(seed)).get(seed)!);
const deal = (seed: number): Match => {
  const s = { seed }, rnd = () => rand(s), v = newSave(snap, offerTeams(snap, rnd)[0], 1);
  return createMatch(myTeam(v), rivalOf(snap, v, v.league.season.teams[6].id, rnd)!.team, seed);
};
const rng = (seed: number) => { const s = { seed }; return () => rand(s); };
const FRAME = 1 / 60;
/** 끝까지 돌린다. 프레임마다 확인할 것이 있으면 each 로 받는다. */
function watch(r: MatchRunner, each?: (r: MatchRunner) => void, frame = FRAME) {
  let real = 0;
  while (!r.over && real < 90) { r.step(frame); r.pick(null); real += frame; each?.(r); }
  assert.ok(r.over, "경기가 끝나지 않음");
  return real;
}

test("장면은 계산된 결과와 같은 곳에서 끝나고, 공은 계속 돈다", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const r = new MatchRunner(kickoff(seed), rng(seed));
    let shown = 0, asked = 0;
    const fx = { shot: 0, save: 0, goal: 0 }, last: Record<string, unknown> = {};
    watch(r, (r) => {
      if (seed % 2 === 0 && r.t > 20 && asked === 0) { asked = 1; r.order({ kind: "formation", f: r.m.home.formation === "attack" ? "defense" : "attack" }); }
      if (seed % 2 === 0 && r.t > 30 && asked === 1) { asked = 2; r.order({ kind: "sub", out: r.m.home.field[1].card.id, inn: r.m.home.bench[0].card.id, label: "x" }); }
      for (const a of r.scene.actors) assert.ok(Number.isFinite(a.x + a.y) && a.x > -5 && a.x < 112 && a.y > -5 && a.y < 105, `${a.role} ${a.x},${a.y}`);
      const { shotFx, saveFx, goalFx } = r.scene;
      if (goalFx && goalFx !== last.goal) fx.goal += 1;
      last.goal = goalFx;
      if (shotFx && shotFx !== last.shot) fx.shot += 1;
      if (saveFx && saveFx !== last.save) fx.save += 1;
      [last.shot, last.save] = [shotFx, saveFx];
      const shots = r.feed.filter((l) => l.e.p != null);
      if (shots.length === shown) return;
      shown = shots.length;
      // 점수를 보여 주는 순간 공은 골문(골) · 골키퍼 앞(선방) · 골대 밖(빗나감)에 있어야 한다.
      const e = shots[shown - 1].e, b = r.scene.ball, y = e.side === "home" ? b.y : 100 - b.y, off = Math.abs(b.x - 50);
      if (e.kind === "goal") assert.ok(y < 1.5 && off < 9, `골인데 공이 ${b.x},${b.y}`);
      if (e.kind === "miss") assert.ok(y < 1 && off > 9, `빗나갔는데 공이 ${b.x},${b.y}`);
      if (e.kind === "save") assert.ok(y > 2 && y < 12, `선방인데 공이 ${b.x},${b.y}`);
    });
    const goals = r.m.events.filter((e) => e.kind === "goal").length, all = r.m.events.filter((e) => e.p != null).length, log = r.scene.log;
    assert.deepEqual([log.goal, log.shot, shown], [goals, all, all], "엔진의 골·슛과 재생한 골·슛의 수가 같다");
    assert.deepEqual([fx.shot, fx.save, fx.goal], [all, r.m.events.filter((e) => e.kind === "save").length, goals], "슛과 선방, 골마다 효과가 한 번씩 나온다");
    assert.deepEqual(r.score, r.m.score);
    assert.ok(log.pass > 20 && log.run >= 5 && log.tackle >= 1, JSON.stringify(log));
    for (const side of ["home", "away"] as Side[]) assert.deepEqual(r.lineup[side].field.map((p) => p.card.id).sort(), r.m[side].field.map((p) => p.card.id).sort());
  }
});

test("시계는 하나: 멈추면 연출도 멈추고, 2배속은 둘 다 2배다", () => {
  const a = new MatchRunner(kickoff(3), rng(3));
  while (a.t < 20) a.step(FRAME);
  const at = [a.t, JSON.stringify(a.scene.actors), a.scene.log.pass];
  // 탭이 숨겨진 동안에는 step 이 불리지 않는다. 돌아온 첫 프레임이 30초짜리여도 0.1초만 흐른다.
  a.step(30);
  assert.ok(a.t - (at[0] as number) <= 0.1001, `${a.t}`);
  const one = watch(new MatchRunner(kickoff(3), rng(3)));
  const fast = new MatchRunner(kickoff(3), rng(3));
  fast.speed = 2;
  const two = watch(fast);
  assert.ok(one > 59.9 && one < 63.1, `1배속 ${one}`);
  assert.ok(Math.abs(two * 2 - one) < 0.2, `1배속 ${one.toFixed(1)}초, 2배속 ${two.toFixed(1)}초`);
});

test("배속 · 프레임 · 결과 바로보기가 달라도 결과는 같다", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const end = (f: (r: MatchRunner) => void) => { const r = new MatchRunner(kickoff(seed), rng(seed)); f(r); return { score: r.m.score, goals: r.m.goals }; };
    const base = end((r) => watch(r));
    assert.deepEqual(end((r) => { r.speed = 2; watch(r); }), base);
    assert.deepEqual(end((r) => watch(r, undefined, 0.09)), base);
    assert.deepEqual(end((r) => { while (r.t < seed * 2.5) r.step(FRAME); r.finish(); }), base, "중간에 건너뛰어도 같은 규칙");
    assert.deepEqual(end((r) => r.finish()), base);
  }
});

test("골 연출 중 누른 교체는 연출이 끝난 직후 적용되고 씹히지 않는다", () => {
  let tried = 0;
  for (let seed = 1; seed <= 40 && tried < 8; seed++) {
    const r = new MatchRunner(kickoff(seed), rng(seed));
    let phase = 0, out = "", inn = "", pressed = 0;
    watch(r, (r) => {
      if (phase === 0 && r.scene.play?.e.kind === "goal" && r.scene.play.done && r.t < 50) {
        [phase, pressed, out, inn] = [1, r.t, r.m.home.field[1].card.id, r.m.home.bench.find((b) => statsOf(b.card).pos !== "GK")!.card.id];
        r.order({ kind: "sub", out, inn, label: "새 선수" });
        r.order({ kind: "formation", f: r.m.home.formation === "attack" ? "defense" : "attack" });
        assert.equal(r.orders.length, 2);
        assert.ok(r.m.home.field.some((p) => p.card.id === out), "연출 중에는 아직 바뀌지 않는다");
      } else if (phase === 1 && !r.busy) {
        phase = 2;
        assert.equal(r.orders.length, 0);
        assert.ok(r.m.home.field.some((p) => p.card.id === inn) && !r.m.home.field.some((p) => p.card.id === out));
        assert.ok(r.t - pressed < BUDGET.goal + 0.05, `${r.t - pressed}초 뒤 적용`);
        assert.equal(r.m.lastFormationAt, r.t, "포메이션도 같은 시계로 적용된다");
      }
    });
    if (phase === 2) tried += 1;
  }
  assert.equal(tried, 8);
});

test("종료 휘슬은 마지막 연출이 끝난 뒤에 분다", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const m = kickoff(seed);
    m.schedule = [58.9]; // 끝나기 직전에 공격이 나오는 경우
    const r = new MatchRunner(m, rng(seed));
    while (!r.closing) r.step(FRAME);
    assert.ok(!r.over && r.busy, "연출이 남았는데 끝났다");
    watch(r);
    assert.equal(r.scene.log.shot, 1);
    assert.ok(!r.busy && r.feed.some((l) => l.e.p != null));
  }
});

test("연출이 밀리면 패스를 줄여 따라잡고, 슛 · 선방 · 골은 줄이지 않는다", () => {
  const r = new MatchRunner(kickoff(5), rng(5));
  while (r.t < 2) r.step(FRAME);
  const m = attack(r.m, 3), e = m.events[0];
  r.scene.queue.push({ ...e, kind: "goal", side: "home", id: r.m.home.field[1].card.id }, { ...e, kind: "save", side: "home", id: r.m.home.field[1].card.id }, { ...e, kind: "goal", side: "home", id: r.m.home.field[2].card.id });
  const pass = r.scene.log.pass, parts: { build: number; after: number }[] = [];
  let cur = r.scene.play;
  for (let i = 0; i < 60 * 10 && (parts.length < 3 || r.busy); i++) {
    r.step(FRAME);
    if (r.scene.play !== cur) { if (cur) parts.push({ build: cur.build, after: cur.t - cur.build }); cur = r.scene.play; }
    if (r.t > 2.9) r.m = { ...r.m, schedule: [] };
  }
  assert.equal(r.scene.log.pass, pass, "밀린 동안 평상시 패스가 없다");
  assert.equal(parts[0].build, BUDGET.rush);
  assert.ok(parts[0].after >= BUDGET.strike + BUDGET.goal - 0.02 && parts[1].after >= BUDGET.strike + BUDGET.save - 0.02, JSON.stringify(parts));
});

test("지치면 느려지고, 올라운더는 더 늦게 느려진다", () => {
  assert.equal(paceOf(60, false), 1);
  assert.ok(paceOf(25, false) < 0.6 && paceOf(10, false) < 0.5);
  for (const sta of [50, 35, 20]) assert.ok(paceOf(sta, true) > paceOf(sta, false));
});
