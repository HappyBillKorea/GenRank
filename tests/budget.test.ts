import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITS } from "../src/config/site";
import { canSpend, startOfKstDay, type BudgetStatus } from "../src/lib/genrank/budget";

const budget = (over: Partial<BudgetStatus> = {}): BudgetStatus => ({
  usedToday: 0, usedBatch: 0, usedFav: 0, usedMonth: 0, usedLastMinute: 0,
  remainingToday: 100, remainingBatch: 15, remainingFav: LIMITS.genrankDailyFav, remainingMonth: 1000, ...over,
});

test("하루 예산은 한국 시간 자정에 넘어간다", () => {
  assert.equal(startOfKstDay(new Date("2026-12-18T14:59:59Z")).toISOString(), "2026-12-17T15:00:00.000Z"); // KST 12/18 23:59
  assert.equal(startOfKstDay(new Date("2026-12-18T15:00:00Z")).toISOString(), "2026-12-18T15:00:00.000Z"); // KST 12/19 00:00
});

test("예산 구간: 주간 수집과 단골집 조회는 서로의 몫을 쓰지 않는다", () => {
  assert.equal(canSpend(budget(), "batch", 2), true); // 업종 하나: 순위 1건 + 1위 가게 정보 1건
  assert.equal(canSpend(budget({ remainingBatch: 1 }), "batch", 2), false);
  assert.equal(canSpend(budget({ remainingFav: 0 }), "batch", 2), true);
  assert.equal(canSpend(budget({ remainingBatch: 0 }), "fav", 1), true);
});

test("하루·월 전체 한도와 분당 한도를 넘는 호출은 어느 구간에서도 막는다", () => {
  assert.equal(canSpend(budget({ remainingToday: 1 }), "admin", 2), false);
  assert.equal(canSpend(budget({ remainingMonth: 0 }), "admin", 1), false);
  assert.equal(canSpend(budget({ usedLastMinute: LIMITS.genrankPerMinute }), "fav", 1), false);
  assert.equal(canSpend(budget({ usedLastMinute: LIMITS.genrankPerMinute - 1 }), "fav", 1), true);
});

test("초기 수집(seed)은 배치 몫을 넘겨 쓰되 단골집 조회 몫은 남긴다", () => {
  // 배치 몫(15)을 다 써도 초기 수집은 계속할 수 있다
  assert.equal(canSpend(budget({ remainingBatch: 0, remainingToday: 80 }), "seed", 2), true);
  // 하루 한도에서 단골집 조회 몫(genrankSeedReserve) 아래로는 내려가지 않는다
  assert.equal(canSpend(budget({ remainingToday: LIMITS.genrankSeedReserve + 2 }), "seed", 2), true);
  assert.equal(canSpend(budget({ remainingToday: LIMITS.genrankSeedReserve + 1 }), "seed", 2), false);
  // 분당 한도는 초기 수집에도 똑같이 적용된다
  assert.equal(canSpend(budget({ usedLastMinute: LIMITS.genrankPerMinute - 1 }), "seed", 2), false);
});

test("단골집 조회(fav)는 제 몫 안에서만 쓰고 주간 수집 몫을 남긴다", () => {
  assert.equal(canSpend(budget(), "fav", 1), true);
  assert.equal(canSpend(budget({ remainingFav: 0 }), "fav", 1), false); // 하루 몫을 다 씀
  assert.equal(canSpend(budget({ remainingToday: LIMITS.genrankFavDayReserve }), "fav", 1), false); // 오늘 남은 것은 주간 수집 몫
  assert.equal(canSpend(budget({ remainingToday: LIMITS.genrankFavDayReserve + 1 }), "fav", 1), true);
  assert.equal(canSpend(budget({ remainingMonth: LIMITS.genrankFavMonthReserve }), "fav", 1), false); // 이번 달 남은 것도 남겨 둔다
});

test("기본 설정: 단골집 조회와 주간 수집의 하루 몫을 합쳐도 하루 한도 안이다", () => {
  assert.ok(LIMITS.genrankDailyFav + LIMITS.genrankDailyBatch <= LIMITS.genrankDailyTotal);
  assert.ok(LIMITS.genrankFavMonthReserve < LIMITS.genrankMonthlyTotal);
});
