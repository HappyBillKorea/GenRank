import { test } from "node:test";
import assert from "node:assert/strict";
import { specOf, startFrom, type Spec } from "../src/game/challenge";
import { CATEGORIES } from "../src/game/config";
import { weaknessOf, withPlan } from "../src/game/clutch";
import { dailyOf, pinDays } from "../src/game/daily";
import { createMatch } from "../src/game/engine";
import { lossIn, lossOf } from "../src/game/reason";
import { playOut } from "../src/game/runner";
import { kstDay, myTeam, newSave, rivalOf, squadOf, startable } from "../src/game/save";
import { ladder } from "../src/game/season";
import { buildSnapshot } from "../src/game/server";
import { teamsOf } from "../src/game/stats";
import { friendly } from "../src/game/versus";

const snapOf = (week: string, shift = 0) => buildSnapshot(CATEGORIES.map(({ key }, i) => ({
  key, name: `부문${i}`, aiTotal: 6, trials: 100, questions: 8,
  rows: Array.from({ length: 12 }, (_, k) => ({ id: `b${(i + k * 3) % 16}`, slug: null, name: `브랜드${(i + k * 3) % 16}`, rank: k * 3 + 1 + shift, prev: k + 3, ai: (k % 6) + 1, mentions: 60 - k * 4, sources: 10 + k, old: null })),
})), new Map(), week, "a");
const snap = snapOf("2026-12-27"), teams = [...teamsOf(snap).values()], cards = new Map(teams.flatMap((t) => t.cards.map((c) => [c.id, c] as const))), names = new Map(teams.map((t) => [t.id, t.name]));
const wire = (s: Spec) => JSON.parse(JSON.stringify(s)) as Spec;

test("도전 주소: 친선경기도 리그 경기도 서버가 똑같은 조건으로 되살린다", () => {
  const [a, b] = startable(snap);
  for (let seed = 1; seed <= 40; seed++) {
    const m = friendly(a, b, seed * 7919), back = startFrom(wire(specOf(m, a.id, b.id)), cards, names);
    assert.deepEqual(back, JSON.parse(JSON.stringify(m)), `친선 ${seed}`);
  }
  for (const t of startable(snap).slice(0, 8)) {
    const v = newSave(snap, t, Date.now()), r = rivalOf(snap, v, ladder(v.league.season, v.team.name).target.id, Math.random)!;
    const m = createMatch(withPlan(myTeam(v), weaknessOf(r.team, squadOf(v))), r.team, 12345), back = startFrom(wire(specOf(m, v.team.id, r.id)), cards, names)!;
    assert.deepEqual([playOut(back).score, back.home.plan], [playOut(m).score, m.home.plan], `리그 ${t.name}`);
  }
});
test("도전 주소: 능력치를 꾸미거나 없는 선수, 맞지 않는 자리는 받지 않는다", () => {
  const [a, b] = startable(snap), good = wire(specOf(friendly(a, b, 1), a.id, b.id)), edit = (f: (s: Spec) => void) => { const s = wire(good); f(s); return startFrom(s, cards, names); };
  assert.ok(startFrom(good, cards, names));
  assert.equal(edit((s) => { s.home.field[1].c = "없는 선수"; }), null);
  assert.equal(edit((s) => { s.home.field[1].c = s.home.field[2].c; }), null, "같은 선수 둘");
  assert.equal(edit((s) => { s.home.field[1].role = "GK"; }), null);
  assert.equal(edit((s) => { s.home.formation = "toString" as never; }), null);
  assert.equal(edit((s) => { s.away.id = s.home.id; }), null);
  for (const bad of [null, {}, "x", { ...good, seed: 1.5 }]) assert.equal(startFrom(bad, cards, names), null);
});
test("진 이유: 가장 크게 밀린 변수를 말하고 GenRank 부문으로 잇는다", () => {
  const [a, b] = startable(snap);
  let seen = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const m = friendly(a, b, seed * 31), end = playOut(m), l = lossIn(m, end);
    if (end.score.home === end.score.away) assert.equal(l, null);
    else {
      seen += 1;
      assert.ok(l!.text.startsWith(end.score.home < end.score.away ? a.name : b.name) && l!.href.startsWith("https://www.genrank.com/ko-kr/c/") && /GenRank/.test(l!.label), l!.text);
      const late = l!.text.match(/후반에 (\d+)골/);
      if (late) assert.equal(Number(late[1]), end.goals.filter((g) => g.t >= 30 && g.side === (end.score.home < end.score.away ? "away" : "home")).length);
    }
  }
  assert.ok(seen > 10);
  assert.equal(lossOf({ ...friendly(a, b, 1).home, field: [] }, friendly(a, b, 1).away), null);
});
test("오늘의 경기: 예고한 내일의 대진이 새 측정이 나와도 그대로 열린다", () => {
  const now = Date.parse("2027-01-02T03:00:00Z"), DAY = 86_400_000, pins = pinDays(snap, {}, now), fresh = snapOf("2027-01-03", 1);
  assert.deepEqual(Object.keys(pins).sort(), [kstDay(now - DAY), kstDay(now), kstDay(now + DAY)]);
  const told = dailyOf(snap, now + DAY, pins), later = pinDays(fresh, pins, now + DAY), open = dailyOf(fresh, now + DAY, later);
  assert.deepEqual([open.mine.id, open.rival.id, open.match.seed], [told.mine.id, told.rival.id, told.match.seed]);
  assert.deepEqual(later[kstDay(now)], pins[kstDay(now)], "지난 경기의 점수는 다시 재지 않는다");
  assert.deepEqual(later[kstDay(now + DAY)].auto, open.auto);
  assert.equal(Object.keys(pinDays(fresh, later, now + 40 * DAY)).length, 3, "오래된 대진은 버린다");
});
