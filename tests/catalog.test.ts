import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCatalog, resolveEntry, searchWords } from "../src/lib/catalog";

// GenRank /categories 응답 모양(문서 필드)으로 만든 실제 이름 몇 개
const raw = {
  categories: [
    { key: "products-baby-strollers", name_ko: "유모차 및 카시트", level: 2, parent_key: "products-baby", questions: 8, brands: 40 },
    { key: "products-electronics-audio", name_ko: "오디오 및 헤드폰", level: 2, parent_key: "products-electronics", questions: 8, brands: 50 },
    { key: "products-home-vacuums", name_ko: "청소기 및 로봇청소기", level: 2, parent_key: "products-home", questions: 8, brands: 30 },
    { key: "products-health-massage", name_ko: "마사지 및 리커버리 기기", level: 2, parent_key: "products-health", questions: 6, brands: 20 },
  ],
};
const entries = buildCatalog(raw);

test("이름 그대로·부분·흔히 부르는 이름으로 GenRank 제품군을 찾는다", () => {
  assert.deepEqual(resolveEntry(entries, "유모차및카시트")?.via, "exact");
  assert.equal(resolveEntry(entries, encodeURIComponent("유모차"))?.entry.key, "products-baby-strollers");
  assert.equal(resolveEntry(entries, "유모차")?.via, "part");
  assert.equal(resolveEntry(entries, "로봇청소기")?.entry.key, "products-home-vacuums");
  assert.equal(resolveEntry(entries, "무선이어폰")?.entry.key, "products-electronics-audio");
  assert.equal(resolveEntry(entries, "무선 이어폰")?.via, "alias");
  assert.equal(resolveEntry(entries, "안마의자")?.entry.key, "products-health-massage");
  assert.equal(resolveEntry(entries, "냉장고"), null);
});

test("검색창용 다른 이름", () => {
  const audio = entries.find((e) => e.key === "products-electronics-audio")!;
  assert.ok(searchWords(audio).includes("무선이어폰"));
  assert.ok(searchWords(audio).includes("헤드폰"));
});
