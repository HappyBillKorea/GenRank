import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY, type Conditions } from "../src/lib/sim/conditions";
import { computeRisk, gradeOf, rankByRisk } from "../src/lib/sim/risk";
import type { Bundle, Candidate } from "../src/lib/sim/types";

const S = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, name: `AI ${id}` }));
const ai = (m: number[]) => S.map((s, i) => ({ id: s.id, mentions: m[i], trials: 20 }));
const total = (m: number[]) => ({ mentions: m.reduce((t, x) => t + x, 0), trials: 120 });
const cand = (key: string, m: number[], rank: number | null, prev: number | null): Candidate => ({
  key, id: key, slug: key, name: key, origin: "ranking", query: null, measured: true, rank, previousRank: prev, inRanking: rank != null,
  ai: ai(m), total: total(m), aiSource: "matrix", detail: null,
});
const ctx: Pick<Bundle, "surfaces" | "questions" | "category" | "results"> = {
  surfaces: S,
  category: { key: "k", name: "무선 이어폰", slug: "무선이어폰" },
  questions: [
    { slug: "gift", text: "부모님 선물용 무선 이어폰 추천" },
    { slug: "value", text: "가성비 좋은 무선 이어폰 추천" },
  ],
  results: {
    gift: { slug: "gift", text: "부모님 선물용 무선 이어폰 추천", weekStart: "2026-12-20", window: { from: null, to: null },
      cells: S.map((s) => ({ entityId: "strong", modelId: s.id, trials: 4, mentions: 3, meanRank: 1.5 })) },
    value: { slug: "value", text: "가성비 좋은 무선 이어폰 추천", weekStart: "2026-12-20", window: { from: null, to: null },
      cells: [{ entityId: "weak", modelId: "a", trials: 4, mentions: 4, meanRank: 1 }] },
  },
};
const cond = (q: string | null): Conditions => ({ ...EMPTY, question: q });

test("추천한 AI 수: 6곳 중 1곳만 언급하면 위험 1, 모두면 0", () => {
  const one = computeRisk(cand("weak", [8, 0, 0, 0, 0, 0], 3, 3), ctx, cond(null));
  const all = computeRisk(cand("strong", [5, 5, 5, 5, 5, 5], 1, 1), ctx, cond(null));
  assert.equal(one.factors.find((f) => f.key === "coverage")!.risk, 1);
  assert.match(one.factors.find((f) => f.key === "coverage")!.sentence, /AI 6곳 중 AI a 1곳만 추천/);
  assert.equal(all.factors.find((f) => f.key === "coverage")!.risk, 0);
});

test("질문을 고르지 않으면 목적 일치는 빼고, 이유를 남긴다", () => {
  const r = computeRisk(cand("strong", [5, 5, 5, 5, 5, 5], 1, 1), ctx, cond(null));
  assert.ok(!r.factors.some((f) => f.key === "purpose"));
  assert.ok(r.skipped.some((s) => s.key === "purpose"));
});

test("목적 질문을 바꾸면 위험도와 순서가 다시 계산된다", () => {
  const strong = cand("strong", [3, 3, 2, 2, 1, 1], 2, 2);
  const weak = cand("weak", [9, 0, 1, 0, 0, 0], 1, 1);
  const order = (q: string) => rankByRisk([strong, weak].map((c) => ({ c, r: computeRisk(c, ctx, cond(q)) }))).map((x) => [x.c.key, x.r.score] as const);
  const onGift = order("gift");
  const onValue = order("value");
  assert.equal(onGift[0][0], "strong");
  const weakGift = onGift.find((x) => x[0] === "weak")![1]!;
  const weakValue = onValue.find((x) => x[0] === "weak")![1]!;
  assert.ok(weakGift > weakValue, `weak 은 선물 질문에서 더 위험해야 한다 (${weakGift} > ${weakValue})`);
  const strongGift = onGift.find((x) => x[0] === "strong")![1]!;
  const strongValue = onValue.find((x) => x[0] === "strong")![1]!;
  assert.ok(strongValue > strongGift);
});

test("순위 변동: 떨어지면 위험이 커진다", () => {
  const up = computeRisk(cand("x", [1, 1, 1, 1, 1, 1], 2, 5), ctx, cond(null)).factors.find((f) => f.key === "trend")!;
  const down = computeRisk(cand("x", [1, 1, 1, 1, 1, 1], 6, 2), ctx, cond(null)).factors.find((f) => f.key === "trend")!;
  assert.equal(up.risk, 0);
  assert.ok(down.risk >= 0.7);
  assert.match(down.sentence, /2위에서 이번 주 6위로 4계단 내려갔어요/);
});

test("AI마다 갈림: 언급률이 고르면 0, 한 곳에 몰리면 1", () => {
  const even = computeRisk(cand("x", [4, 4, 4, 4, 4, 4], 1, 1), ctx, cond(null)).factors.find((f) => f.key === "split")!;
  const skew = computeRisk(cand("x", [12, 0, 0, 0, 0, 0], 1, 1), ctx, cond(null)).factors.find((f) => f.key === "split")!;
  assert.equal(even.risk, 0);
  assert.equal(skew.risk, 1);
});

test("GenRank 에서 찾지 못한 후보는 점수를 매기지 않는다", () => {
  const c: Candidate = { ...cand("n", [0, 0, 0, 0, 0, 0], null, null), id: null, measured: false, ai: null, total: null, query: "없는브랜드" };
  const r = computeRisk(c, ctx, cond("gift"));
  assert.equal(r.score, null);
  assert.equal(r.grade, "none");
  assert.match(r.summary, /아직 측정 데이터가 없어요/);
});

test("예산·가격은 점수에 영향이 없다", () => {
  const c = cand("strong", [3, 3, 2, 2, 1, 1], 2, 2);
  const a = computeRisk(c, ctx, cond("gift"));
  const b = computeRisk(c, ctx, { ...cond("gift"), budget: { min: 10, max: 20 }, prices: { strong: 90 }, who: "parents", gift: true });
  assert.equal(a.score, b.score);
});

test("등급 경계", () => {
  assert.equal(gradeOf(34), "low");
  assert.equal(gradeOf(35), "mid");
  assert.equal(gradeOf(60), "high");
  assert.equal(gradeOf(null), "none");
});
