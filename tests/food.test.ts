import assert from "node:assert/strict";
import { test } from "node:test";
import { eul, eun, euro, FOOD_CATEGORIES, FOOD_GENRANK_KEYS, FOOD_KEYS, foodCategory, ieyo, iga, isFoodGenrankKey } from "../src/config/food";
import {
  categoryQuery, cleanShopName, FOOD_ONLY_MESSAGE, foodNoun, gemTitle, isNonFoodEntity, isNonFoodName, mapTitle, rankText, shopWord, sortFound, tileLegend, type FoundEntity,
} from "../src/lib/dangol-core";

test("카테고리는 음식 10가지뿐이고, 정해진 순서대로다. '그 외'·'기타'는 없다", () => {
  assert.deepEqual(FOOD_CATEGORIES.map((c) => c.name), ["한식", "고기·구이", "치킨", "중식", "일식·초밥", "양식·파스타", "분식", "카페·디저트", "술집·포차", "국밥·해장"]);
  assert.equal(new Set(FOOD_KEYS).size, 10);
  for (const c of FOOD_CATEGORIES) {
    assert.doesNotMatch(c.name, /기타|그 외|etc/i);
    assert.match(c.key, /^food-[a-z]+$/);
  }
  assert.equal(foodCategory("food-chicken")?.name, "치킨");
  // 10가지에 없는 값(예전 카테고리, 빈 값)은 카테고리가 아니다
  for (const key of ["services-beauty-hair", "places-dining", "food-etc", "", null, undefined]) assert.equal(foodCategory(key), null, String(key));
});

test("GenRank 카테고리와 맞추는 표: 맞는 것이 있는 카테고리만 순위를 가져온다", () => {
  const table = Object.fromEntries(FOOD_CATEGORIES.map((c) => [c.name, c.genrankName]));
  assert.deepEqual(table, {
    "한식": "한식당", "고기·구이": null, "치킨": null, "중식": "중식당", "일식·초밥": "일식당",
    "양식·파스타": "양식당", "분식": null, "카페·디저트": "카페 및 베이커리", "술집·포차": null, "국밥·해장": "한식당",
  });
  // key 와 이름은 늘 함께 있거나 함께 없다
  for (const c of FOOD_CATEGORIES) assert.equal(c.genrank == null, c.genrankName == null, c.name);
  // 더 넓은 분류에 맞춘 것은 국밥·해장 하나
  assert.deepEqual(FOOD_CATEGORIES.filter((c) => c.broader).map((c) => c.name), ["국밥·해장"]);
  // 매주 받아 두는 GenRank 카테고리: 겹치는 것은 한 번
  assert.deepEqual(FOOD_GENRANK_KEYS, ["places-dining-korean", "places-dining-chinese", "places-dining-japanese", "places-dining-western", "places-cafes"]);
  for (const k of FOOD_GENRANK_KEYS) assert.equal(isFoodGenrankKey(k), true, k);
});

test("순위 표기는 늘 GenRank 카테고리 이름으로: 우리 이름으로 바꿔 적지 않는다", () => {
  assert.equal(rankText({ rank: 3, rankCategory: "한식당" }), "한식당 전국 3위");
  assert.equal(rankText({ rank: null, rankCategory: "한식당" }), null);
  assert.equal(rankText({ rank: null, rankCategory: null }), null);
});

test("음식점이 아닌 가게는 이름에서 막는다", () => {
  for (const name of ["별빛미용실", "준오헤어 강남점", "달빛머리방", "골목 미용실", "튼튼치과", "연세의원 역삼점", "클릭PC방", "모두의 학원", "바른병원 본점", "행복안경점", "온누리약국", "힐링요가 2호점", "커피학원", "제과제빵학원 강남점"]) {
    assert.equal(isNonFoodName(name), true, name);
    const r = cleanShopName(name);
    assert.equal(r.ok, false, name);
    if (!r.ok) assert.equal(r.error, FOOD_ONLY_MESSAGE);
  }
  assert.match(FOOD_ONLY_MESSAGE, /음식점만/);
});

test("음식점 이름은 막지 않는다: 이름 중간에만 들어간 말, 음식 말이 함께 있는 이름", () => {
  for (const name of ["학원앞분식", "학원앞분식 본점", "세탁소옆집", "약국포차", "카페 병원", "미용실옆치킨 강남점", "헤어질결심포차점", "병원밥집", "별빛국밥", "김밥천국 역삼점", "모의살롱", "노을식당", "Cafe 1984"]) {
    assert.equal(isNonFoodName(name), false, name);
    assert.equal(cleanShopName(name).ok, true, name);
  }
});

const HAIR = { key: "services-beauty-hair", name: "미용실" };
const KOREAN = { key: "places-dining-korean", name: "한식당" };
const ent = (id: string, name: string, categories: FoundEntity["categories"], matchKind = "exact"): FoundEntity => ({
  id, name, aliases: [], categories, regionId: null, mentions4w: 1, trials4w: 10, questions: 1, matchKind,
});

test("GenRank 자료에서 음식점이 아닌 것으로 확인된 가게는 단골집으로 올리지 않는다", () => {
  for (const key of ["places-dining", "places-dining-korean", "places-cafes", "services-restaurant-brands", "services-food-delivery", "products-food", "products-food-snacks"]) assert.equal(isFoodGenrankKey(key), true, key);
  for (const key of ["services-beauty-hair", "places-study-cafes", "services-education-english", "products-beauty-nails", "places", "products-foodware"]) assert.equal(isFoodGenrankKey(key), false, key);
  assert.equal(isNonFoodEntity({ categories: [HAIR] }), true);
  assert.equal(isNonFoodEntity({ categories: [HAIR, KOREAN] }), false);
  // 카테고리가 비어 있으면 알 수 없으므로 막지 않는다
  assert.equal(isNonFoodEntity({ categories: [] }), false);

  // 이름이 똑같은 가게가 음식점이 아니면 "음식점이 아니다"
  const salon = sortFound("모의살롱", [ent("a", "모의살롱", [HAIR])], new Set(["places-dining-korean"]));
  assert.equal(salon.kind, "nonfood");
  if (salon.kind === "nonfood") assert.equal(salon.entity.categories[0].name, "미용실");
  // 같은 이름의 음식점이 함께 있으면 음식점 쪽을 본다
  const both = sortFound("달빛", [ent("a", "달빛", [HAIR]), ent("b", "달빛", [KOREAN])], new Set(["places-dining-korean"]));
  assert.equal(both.kind, "known");
  if (both.kind === "known") assert.equal(both.entity.id, "b");
  // 이름이 비슷하기만 한 음식점 아닌 가게는 후보에 넣지 않는다 → 모르는 집으로 올라간다(막지 않는다)
  assert.equal(sortFound("모의", [ent("a", "모의살롱", [HAIR], "name")], new Set()).kind, "none");
  const mixed = sortFound("모의", [ent("a", "모의살롱", [HAIR], "name"), ent("b", "모의밥상", [KOREAN], "name")], new Set());
  assert.equal(mixed.kind, "candidates");
  if (mixed.kind === "candidates") assert.deepEqual(mixed.entities.map((e) => e.id), ["b"]);
});

test("카테고리별 화면의 제목과 말", () => {
  assert.equal(gemTitle("food-chicken"), "AI가 모르는 치킨집 TOP 10");
  assert.equal(gemTitle("food-gukbap", 5), "AI가 모르는 국밥집 TOP 5");
  assert.equal(mapTitle("우리 동네", "food-chicken"), "우리 동네 치킨 단골 지도");
  assert.equal(mapTitle("서울 강남구", "food-cafe"), "서울 강남구 카페·디저트 단골 지도");
  assert.equal(mapTitle("서울 강남구"), "서울 강남구 단골집 지도");
  assert.equal(mapTitle("서울 강남구", "services-beauty-hair"), "서울 강남구 단골집 지도");
  assert.equal(shopWord("food-chicken"), "치킨 단골집");
  assert.equal(shopWord(null), "단골집");
  assert.equal(foodNoun("food-bar"), "술집");
  assert.equal(foodNoun("services-beauty-hair"), "가게");
  assert.equal(categoryQuery("food-chicken"), "&c=food-chicken");
  assert.equal(categoryQuery("food-chicken", "mc"), "&mc=food-chicken");
  assert.equal(categoryQuery("nope"), "");
  assert.equal(tileLegend("아직 치킨 단골집이 없는 동네")[0], "아직 치킨 단골집이 없는 동네");
});

test("조사: 받침에 따라 바르게 붙는다", () => {
  assert.equal(eul("치킨집"), "치킨집을");
  assert.equal(eul("카페"), "카페를");
  assert.equal(iga("국밥집"), "국밥집이");
  assert.equal(iga("카페"), "카페가");
  assert.equal(ieyo("고깃집"), "고깃집이에요");
  assert.equal(ieyo("카페"), "카페예요");
  assert.equal(eun("치킨"), "치킨은");
  assert.equal(eun("카페·디저트"), "카페·디저트는");
  assert.equal(eun("모의살롱", true), "‘모의살롱’은");
  assert.equal(euro("한식당"), "‘한식당’으로");
  assert.equal(euro("미용실"), "‘미용실’로");
  assert.equal(euro("치과"), "‘치과’로");
  // 문장에 넣는 말은 10가지 모두 자연스럽게 이어진다
  for (const c of FOOD_CATEGORIES) assert.match(ieyo(c.noun), /(이에요|예요)$/);
});
