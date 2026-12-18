import assert from "node:assert/strict";
import { test } from "node:test";
import { guardAgainstSource, type Generated } from "../src/lib/generate";

const source = "별빛미용실 메뉴: 여성 커트 25,000원, 남성 커트 18,000원, 셋팅펌 (가격 상담). 전화 02-000-1234. 화~토 10:00-19:00";
const base: Generated = { tagline: "", intro: "", services: [], hours: "", address: "", phone: "", faqs: [] };

test("원문에 없는 메뉴는 지운다", () => {
  const out = guardAgainstSource({ ...base, services: [{ name: "여성 커트", description: "", price: "25,000원" }, { name: "두피 스케일링", description: "", price: "70,000원" }] }, source);
  assert.deepEqual(out.services.map((s) => s.name), ["여성 커트"]);
});

test("원문에 없는 가격은 비운다 (메뉴 이름은 남긴다)", () => {
  const out = guardAgainstSource({ ...base, services: [{ name: "셋팅펌", description: "", price: "99,000원" }, { name: "남성 커트", description: "", price: "18000원" }] }, source);
  assert.deepEqual(out.services, [{ name: "셋팅펌", description: "", price: "" }, { name: "남성 커트", description: "", price: "18000원" }]);
});

test("원문 숫자의 일부와 겹치는 가격도 통과시키지 않는다", () => {
  const out = guardAgainstSource({ ...base, services: [{ name: "여성 커트", description: "", price: "5,000원" }] }, source);
  assert.equal(out.services[0].price, "");
});

test("원문에 없는 전화번호는 비우고, 있는 번호는 표기가 달라도 남긴다", () => {
  assert.equal(guardAgainstSource({ ...base, phone: "02-999-9999" }, source).phone, "");
  assert.equal(guardAgainstSource({ ...base, phone: "02 000 1234" }, source).phone, "02 000 1234");
});
