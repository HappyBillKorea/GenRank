import { test } from "node:test";
import assert from "node:assert/strict";
import { conditionsQuery, describeChange, EMPTY, parseConditions, priceOf, priceVsBudget } from "../src/lib/sim/conditions";
import { eul, ro } from "../src/lib/sim/ko";

test("주소 쿼리와 조건이 서로 바뀐다", () => {
  const c = parseConditions(new URLSearchParams("q=wireless-earbuds-gift&b=10-30&pr=소니~35|QCY~3&who=parents&gift=1&note=출퇴근&c=소니|QCY"));
  assert.equal(c.question, "wireless-earbuds-gift");
  assert.deepEqual(c.budget, { min: 10, max: 30 });
  assert.deepEqual(c.prices, { 소니: 35, qcy: 3 });
  assert.equal(c.who, "parents");
  assert.equal(c.gift, true);
  assert.deepEqual(c.cands, ["소니", "QCY"]);
  const again = parseConditions(new URLSearchParams(conditionsQuery(c, {}, { 소니: "소니", qcy: "QCY" }).slice(1)));
  assert.deepEqual(again, c);
});

test("잘못된 값은 버린다", () => {
  const c = parseConditions(new URLSearchParams("q=<script>&b=abc-&who=boss&c=a|<b>"));
  assert.equal(c.question, null);
  assert.deepEqual(c.budget, { min: null, max: null });
  assert.equal(c.who, null);
  assert.deepEqual(c.cands, []);
});

test("예산 대비 가격은 가격을 넣었을 때만", () => {
  assert.equal(priceVsBudget(null, { min: 10, max: 30 }), null);
  assert.deepEqual(priceVsBudget(45, { min: 10, max: 30 }), { over: 15, under: 0 });
  assert.equal(priceOf({ prices: { 소니: 35 } }, "소 니"), 35);
});

test("바뀐 조건을 문장으로: 목적 질문은 점수에 영향, 예산은 아님", () => {
  const t = (s: string | null) => ({ a: "가성비 좋은 무선 이어폰 추천", b: "부모님 선물용 무선 이어폰 추천" })[s as "a" | "b"] ?? null;
  const q = describeChange({ ...EMPTY, question: "a" }, { ...EMPTY, question: "b" }, t)!;
  assert.equal(q.affectsScore, true);
  assert.match(q.sentence, /목적 질문을 ‘가성비 좋은 무선 이어폰 추천’에서 ‘부모님 선물용 무선 이어폰 추천’으로 바꿨어요/);
  const b = describeChange(EMPTY, { ...EMPTY, budget: { min: 10, max: 30 } }, t)!;
  assert.equal(b.affectsScore, false);
});

test("조사", () => {
  assert.equal(eul("소니"), "소니를");
  assert.equal(eul("애플"), "애플을");
  assert.equal(ro("‘10~30만원’"), "‘10~30만원’으로");
  assert.equal(ro("‘부모님 선물’"), "‘부모님 선물’로");
});
