import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY } from "../src/lib/sim/conditions";
import { buildChecklist } from "../src/lib/sim/checklist";
import { computeRisk } from "../src/lib/sim/risk";
import { buildScenes } from "../src/lib/sim/scenes";
import type { Bundle, Candidate } from "../src/lib/sim/types";

const S = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, name: `AI ${id}` }));
const b: Bundle = {
  category: { key: "k", name: "무선 이어폰", slug: "무선이어폰" }, weekStart: "2026-12-20", previousWeek: "2026-12-13", total: 8,
  window: { from: "2026-11-29", to: "2026-12-20" }, surfaces: S, questions: [{ slug: "gift", text: "부모님 선물용 무선 이어폰 추천" }],
  candidates: [], results: { gift: { slug: "gift", text: "부모님 선물용 무선 이어폰 추천", weekStart: null, window: { from: null, to: null }, cells: [] } },
  fetchedAt: "", stale: false, problems: [],
};
const weak: Candidate = {
  key: "q", id: "q", slug: "QCY", name: "QCY", origin: "user", query: "QCY", measured: true, rank: 6, previousRank: 9, inRanking: true,
  ai: S.map((s, i) => ({ id: s.id, mentions: i === 0 ? 8 : 0, trials: 28 })), total: { mentions: 8, trials: 168 }, aiSource: "matrix", detail: null,
};

test("근거가 약한 지점이 장면이 되고, 장면마다 데이터 근거가 붙는다", () => {
  const cond = { ...EMPTY, question: "gift", who: "parents" as const, gift: true };
  const r = computeRisk(weak, b, cond);
  const scenes = buildScenes(weak, r, b, cond);
  assert.ok(scenes.some((s) => s.key === "coverage" && /AI 한 곳의 추천만 믿고/.test(s.title)));
  assert.ok(scenes.some((s) => s.key === "purpose"));
  for (const s of scenes) assert.ok(s.basis.length > 0);
});

test("가격을 넣었을 때만 예산 장면과 예산 대비 가격 항목", () => {
  const base = { ...EMPTY, budget: { min: 10, max: 30 } };
  const r = computeRisk(weak, b, base);
  assert.ok(!buildScenes(weak, r, b, base).some((s) => s.key === "price"));
  assert.match(buildChecklist(weak, r, b, base).find((i) => i.id === "price")!.text, /예산 10~30만원 안에서/);
  const priced = { ...base, prices: { qcy: 45 } };
  assert.ok(buildScenes(weak, r, b, priced).some((s) => s.key === "price"));
  assert.match(buildChecklist(weak, r, b, priced).find((i) => i.id === "price")!.text, /15만원 많아요/);
});

test("체크리스트 기본 항목: 후기 · 가격 · 반품 · A/S · 사용 환경", () => {
  const items = buildChecklist(weak, computeRisk(weak, b, EMPTY), b, EMPTY).map((i) => i.id);
  for (const id of ["review", "price", "return", "as", "env"]) assert.ok(items.includes(id), id);
});
