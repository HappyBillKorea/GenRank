import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES } from "../src/game/config";
import { attack, changeFormation, createMatch, rand, substitute, type Match, type Side } from "../src/game/engine";
import { advance, createScene, paceOf, REVEAL } from "../src/game/motion";
import { myTeam, newSave, offerTeams, rivalFor } from "../src/game/save";
import { buildSnapshot } from "../src/game/server";

const snap = buildSnapshot(CATEGORIES.map(({ key }, c) => ({ key, name: key, aiTotal: 6, trials: 24, questions: 6, rows: Array.from({ length: 60 }, (_, i) => i).filter((i) => (c * 7 + i * 5) % CATEGORIES.length < (i % 14) + 2).map((i, r) => ({ id: `b${i}`, name: `시험${i}`, rank: r + 1, prev: r + 1, ai: 6, mentions: 12, sources: r % 25, old: null })) })), new Map(), "2026-12-20", "");

function play(seed: number, intervene: boolean) {
  const s = { seed }, rnd = () => rand(s);
  const v = newSave(snap, offerTeams(snap, rnd)[0], 1);
  let m: Match = createMatch(myTeam(v), rivalFor(snap, v, rnd).team, seed);
  const scene = createScene(m), dt = 1 / 60;
  const checked = new Set<number>();
  let passes = 0, holder = scene.holder, moved = 0, prev = { ...scene.ball };
  for (let t = 0; t < 60; t += dt) {
    while (m.schedule.length && m.schedule[0] <= t) m = attack(m, m.schedule[0]);
    if (intervene && Math.abs(t - 20.5) < dt / 2) m = changeFormation(m, m.home.formation === "attack" ? "defense" : "attack", t)!.match;
    if (intervene && Math.abs(t - 30.5) < dt / 2) m = substitute(m, m.home.field[1].card.id, m.home.bench[0].card.id, t)!.match;
    const next = m.schedule[0], expect: Side | null = next != null && next - t < 2.2 ? (attack(m, next).events.find((e) => e.t === next && e.p != null)?.side ?? null) : null;
    advance(scene, m, t, dt, expect, rnd);
    if (scene.holder && scene.holder !== holder) { passes += 1; holder = scene.holder; }
    moved += Math.hypot(scene.ball.x - prev.x, scene.ball.y - prev.y);
    prev = { ...scene.ball };
    for (const a of scene.actors) {
      assert.ok(Number.isFinite(a.x + a.y) && a.x > -5 && a.x < 112 && a.y > -5 && a.y < 105, `${a.role} ${a.x},${a.y} t=${t}`);
    }
    // 점수를 보여 주는 순간 공은 골문(골) · 골키퍼 앞(선방) · 골대 밖(빗나감)에 있어야 한다.
    for (const e of m.events) {
      if (e.p == null || checked.has(e.t) || t < e.t + REVEAL) continue;
      checked.add(e.t);
      const y = e.side === "home" ? scene.ball.y : 100 - scene.ball.y, off = Math.abs(scene.ball.x - 50);
      if (e.kind === "goal") assert.ok(y < 1.5 && off < 9, `골인데 공이 ${scene.ball.x},${scene.ball.y}`);
      if (e.kind === "miss") assert.ok(y < 1 && off > 9, `빗나갔는데 공이 ${scene.ball.x},${scene.ball.y}`);
      if (e.kind === "save") assert.ok(y > 2 && y < 12, `선방인데 공이 ${scene.ball.x},${scene.ball.y}`);
    }
  }
  const on = scene.actors.filter((a) => !a.leaving);
  for (const side of ["home", "away"] as Side[]) assert.deepEqual(on.filter((a) => a.side === side).map((a) => a.id).sort(), m[side].field.map((p) => p.card.id).sort());
  assert.deepEqual([scene.log.goal, scene.log.shot], [m.events.filter((e) => e.kind === "goal").length, m.events.filter((e) => e.p != null).length], "엔진의 골·슛과 재생한 골·슛의 수가 같다");
  return { log: scene.log, passes, moved, checked: checked.size, total: m.events.filter((e) => e.p != null).length };
}

test("장면은 계산된 결과와 같은 곳에서 끝나고, 공은 계속 돈다", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const r = play(seed, seed % 2 === 0);
    assert.equal(r.checked, r.total);
    assert.ok(r.passes > 22, `패스 ${r.passes}`);
    assert.ok(r.log.run >= 5 && r.log.tackle >= 2, JSON.stringify(r.log));
    assert.ok(r.moved > 600, `공 이동 ${r.moved}`);
  }
});

test("지치면 느려지고, 올라운더는 더 늦게 느려진다", () => {
  assert.equal(paceOf(60, false), 1);
  assert.ok(paceOf(25, false) < 0.6 && paceOf(10, false) < 0.5);
  for (const sta of [50, 35, 20]) assert.ok(paceOf(sta, true) > paceOf(sta, false));
});
