import { test } from "node:test";
import assert from "node:assert/strict";
import { answerOf } from "../src/game/asks";
import { bragOf, scoreOf } from "../src/game/board";
import { CATEGORIES } from "../src/game/config";
import { dailyOf } from "../src/game/daily";
import { managerRating, type Formation } from "../src/game/engine";
import { addWeek, lineOf, powerWeek, rankCats, shiftOf } from "../src/game/power";
import { readActs, replay } from "../src/game/replay";
import { MatchRunner } from "../src/game/runner";
import { collectable } from "../src/game/save";
import { seeded } from "../src/game/season";
import { buildSnapshot } from "../src/game/server";

const raw = CATEGORIES.map(({ key }, i) => ({
  key, name: `부문${i}`, aiTotal: 6, trials: 100, questions: 8,
  rows: Array.from({ length: 12 }, (_, k) => ({ id: `b${(i + k * 3) % 16}`, slug: null, name: `브랜드${(i + k * 3) % 16}`, rank: k * 3 + 1, prev: k + 3, ai: (k % 6) + 1, mentions: 60 - k * 4, sources: 10 + k, old: null })),
}));
const snap = buildSnapshot(raw, new Map(), "2026-12-20", "a");

/** 아무 때나 아무 지시나 내리는 감독 */
function play(n: number) {
  const start = dailyOf(snap, Date.UTC(2026, 11, 1 + n)).match, rnd = seeded(`play${n}`), run = new MatchRunner(start, rnd);
  const stop = rnd() < 0.3 ? rnd() * 60 : Infinity;
  if (rnd() < 0.5) run.setSpeed(2);
  while (!run.over && run.t < stop) {
    run.step(rnd() * 0.05);
    if (run.clutch && rnd() < 0.02) run.pick(run.clutch.choices[rnd() < 0.5 ? 0 : 1]);
    if (rnd() < 0.004) run.order({ kind: "formation", f: (["attack", "balanced", "defense"] as Formation[])[Math.floor(rnd() * 3)] });
    if (rnd() < 0.003 && run.m.home.bench.length) run.order({ kind: "sub", out: run.m.home.field[Math.floor(rnd() * 5)].card.id, inn: run.m.home.bench[Math.floor(rnd() * run.m.home.bench.length)].card.id, label: "" });
  }
  return { start, end: run.over ? run.m : run.finish(), log: run.log };
}
test("오늘의 순위: 서버가 지시 기록만으로 같은 점수와 평점을 다시 낸다", () => {
  const used = { sub: 0, formation: 0, offer: 0, pick: 0 };
  for (let n = 0; n < 200; n++) {
    const { start, end, log } = play(n), acts = readActs(JSON.parse(JSON.stringify(log)));
    assert.ok(acts, `기록을 읽는다 ${n}`);
    const again = replay(start, acts);
    assert.ok(again, `규칙에 맞는다 ${n}`);
    assert.deepEqual([again.score, managerRating(again), again.goals], [end.score, managerRating(end), end.goals], `경기 ${n}`);
    for (const a of log) used[a.k] += 1;
  }
  assert.ok(Object.values(used).every((v) => v > 20), JSON.stringify(used));
});
test("오늘의 순위: 모양이 틀리거나 때가 아닌 지시는 받지 않는다", () => {
  const { match } = dailyOf(snap, Date.UTC(2026, 11, 1));
  for (const bad of [null, "x", [{ t: -1, k: "offer" }], [{ t: 99, k: "offer" }], [{ t: 5, k: "goal" }], [{ t: 5, k: "offer" }, { t: 4, k: "offer" }], [{ t: 1, k: "formation", f: "toString" }], Array(61).fill({ t: 1, k: "offer" })]) assert.equal(readActs(bad), null);
  assert.equal(replay(match, [{ t: 1, k: "pick", i: 0 }]), null, "승부처가 뜨지 않았는데 고름");
  assert.equal(replay(match, [{ t: 1, k: "offer" }]), null, "승부처가 뜰 때가 아님");
  assert.ok(replay(match, [{ t: 1, k: "sub", out: "없는 선수", inn: "없는 선수" }]), "없는 선수 교체는 아무 일도 없다");
});
test("순위 순서: 평점 → 골득실 → 넣은 골", () => {
  const s = (rating: number, us: number, them: number) => scoreOf({ rating, us, them });
  assert.ok(s(8.1, 1, 0) > s(8, 5, 0) && s(8, 3, 1) > s(8, 1, 0) && s(8, 3, 1) > s(8, 2, 0) && s(8, 2, 1) === s(8, 2, 1));
});
test("자랑 숫자: 참여자가 적으면 빼고, 상위 절반이 아니면 비율을 말하지 않는다", () => {
  assert.equal(bragOf(7.5, null), "감독 평점 7.5");
  assert.equal(bragOf(7.5, { rank: 1, total: 2 }), "감독 평점 7.5");
  assert.equal(bragOf(7.5, { rank: 1, total: 19 }), "감독 평점 7.5 · 오늘 전국 1위");
  assert.equal(bragOf(7.5, { rank: 3, total: 40 }), "감독 평점 7.5 · 오늘 전국 3위 · 상위 8%");
  assert.equal(bragOf(5, { rank: 30, total: 40 }), "감독 평점 5.0 · 오늘 전국 30위");
  assert.equal(bragOf(8, null, { rank: 5, total: 100 }), "감독 평점 8.0 · 상위 5%");
  assert.equal(bragOf(8, null, { rank: 1, total: 19 }), "감독 평점 8.0");
});
test("주별 전력: 순위에서만 나오고, 바로 지난주가 없으면 비교하지 않는다", () => {
  const now = powerWeek("2026-12-20", rankCats(snap)), was = powerWeek("2026-12-13", rankCats(snap).map((c) => ({ ...c, rows: c.rows.map((r) => ({ ...r, rank: r.rank + 1 })) })));
  assert.equal(Object.keys(now.power).length, collectable(snap).length);
  assert.equal(shiftOf([now], "2026-12-20"), null);
  assert.equal(shiftOf([{ ...was, week: "2026-12-06" }, now], "2026-12-20"), null);
  const s = shiftOf(addWeek([now], was), "2026-12-20")!;
  assert.equal(s.up + s.down + s.same, Object.keys(now.power).length);
  assert.ok(s.up > 0 && s.down === 0 && s.best!.to > s.best!.from && s.worst === null);
  const id = Object.keys(now.power)[0];
  assert.deepEqual(lineOf(addWeek([now], was), id, "2026-12-20").map((x) => x.week), ["2026-12-13", "2026-12-20"]);
  assert.equal(lineOf([now], "없는 브랜드", "2026-12-20").length, 0);
});
test("질문별 답: AI마다 센 횟수를 더하고, 이름을 모르는 브랜드는 뺀다", () => {
  const cells = [{ model_id: "a", entity_id: "x", trials: 4, mentions: 3 }, { model_id: "b", entity_id: "x", trials: 4, mentions: 1 }, { model_id: "a", entity_id: "y", trials: 4, mentions: 4 }, { model_id: "a", entity_id: "z", trials: 4, mentions: 4 }];
  assert.deepEqual(answerOf(cells, new Map([["x", "엑스"], ["y", "와이"]])), { trials: 8, ai: 2, rows: [["x", "엑스", 4, 2], ["y", "와이", 4, 1]] });
  assert.equal(answerOf([], new Map()), null);
});
