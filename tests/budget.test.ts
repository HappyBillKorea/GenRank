import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITS } from "../src/config/site";
import { canSpend, startOfKstDay, type BudgetStatus } from "../src/lib/genrank/budget";

const budget = (over: Partial<BudgetStatus> = {}): BudgetStatus => ({
  usedToday: 0, usedBatch: 0, usedUser: 0, usedMonth: 0, usedLastMinute: 0,
  remainingToday: 100, remainingBatch: 15, remainingUser: 80, remainingMonth: 1000, ...over,
});

test("하루 예산은 한국 시간 자정에 넘어간다", () => {
  assert.equal(startOfKstDay(new Date("2026-12-18T14:59:59Z")).toISOString(), "2026-12-17T15:00:00.000Z"); // KST 12/18 23:59
  assert.equal(startOfKstDay(new Date("2026-12-18T15:00:00Z")).toISOString(), "2026-12-18T15:00:00.000Z"); // KST 12/19 00:00
});

test("예산 구간: 배치와 사용자 조회는 서로의 몫을 쓰지 않는다", () => {
  assert.equal(canSpend(budget(), "user", 2), true);
  assert.equal(canSpend(budget({ remainingUser: 1 }), "user", 2), false); // 검색+개요 2건이 모자라면 시작하지 않는다
  assert.equal(canSpend(budget({ remainingUser: 0 }), "batch", 3), true);
  assert.equal(canSpend(budget({ remainingBatch: 2 }), "batch", 3), false);
});

test("하루·월 전체 한도와 분당 한도를 넘는 호출은 어느 구간에서도 막는다", () => {
  assert.equal(canSpend(budget({ remainingToday: 1 }), "admin", 2), false);
  assert.equal(canSpend(budget({ remainingMonth: 0 }), "user", 1), false);
  assert.equal(canSpend(budget({ usedLastMinute: LIMITS.genrankPerMinute }), "user", 1), false);
  assert.equal(canSpend(budget({ usedLastMinute: LIMITS.genrankPerMinute - 1 }), "user", 1), true);
});
