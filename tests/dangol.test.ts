import assert from "node:assert/strict";
import { test } from "node:test";
import {
  aiRankLabel, cleanShopName, dangolStory, dangolSummary, dangolTitle, feedLine, FIND_HREF, findInDongHref, firstBadge, gemBadge, heroCaption, isGem, isRanked, rankBasis, REVIEW_NOTE,
  similarInRanking, sortFound, statusLabel, tileLegend, tileLevel, timeAgo, townHref, type FoundEntity,
} from "../src/lib/dangol-core";

const KOREAN = { key: "places-dining-korean", name: "한식당" };
const CAFE = { key: "places-cafes", name: "카페 및 베이커리" };
const ent = (id: string, name: string, over: Partial<FoundEntity> = {}): FoundEntity => ({
  id, name, aliases: [], categories: [KOREAN], regionId: null,
  mentions4w: 24, trials4w: 96, questions: 6, matchKind: "name", ...over,
});
const FAMILY = new Set(["places-dining-korean", "places-dining"]);

test("가게 이름 확인: 평범한 가게 이름은 받고, 공백만 다듬는다", () => {
  for (const name of ["달빛밥집", "  골목   밥집 ", "Cafe 1984", "김밥천국 역삼점", "토토네 분식", "문의양조장", "할인마트 24", "3대째 손두부"]) {
    const r = cleanShopName(name);
    assert.equal(r.ok, true, name);
  }
  const r = cleanShopName("  골목   밥집 ");
  assert.deepEqual(r, { ok: true, name: "골목 밥집" });
});

test("가게 이름 확인: 욕설·광고 문구는 막고 이유를 알려 준다", () => {
  for (const name of ["씨발식당", "개새끼네", "대출 문의 환영", "카톡 상담 주세요", "오픈채팅 들어오세요", "FUCK 치킨", "최저가 보장 클릭"]) {
    const r = cleanShopName(name);
    assert.equal(r.ok, false, name);
    if (!r.ok) assert.match(r.error, /욕설이나 광고 문구/);
  }
});

test("가게 이름 확인: 연락처·링크·주소처럼 사람을 알아볼 수 있는 내용은 받지 않는다", () => {
  for (const name of ["밥집 010-1234-5678", "http://a.com 밥집", "www.shop.kr", "abc@naver 치킨", "가게 02 555 1234"]) {
    const r = cleanShopName(name);
    assert.equal(r.ok, false, name);
    if (!r.ok) assert.match(r.error, /연락처·주소·링크/);
  }
});

test("가게 이름 확인: 너무 짧거나 길거나, 장난 입력이면 받지 않는다", () => {
  for (const name of ["", " ", "가", "ㅋㅋㅋㅋ", "ㅎㅎ", "가가가가", "!!!!", "맛집!!!", "가".repeat(31)]) assert.equal(cleanShopName(name).ok, false, JSON.stringify(name));
});

test("검색 결과 가리기: 이름이 똑같은 결과가 하나면 그 가게다", () => {
  const r = sortFound("골목 밥집", [ent("a", "골목밥집", { matchKind: "exact" }), ent("b", "골목밥집 2호점")], FAMILY);
  assert.equal(r.kind, "known");
  if (r.kind === "known") assert.equal(r.entity.id, "a");
  // 별칭이 같아도 같은 가게
  const alias = sortFound("BBQ", [ent("a", "비비큐", { aliases: ["bbq"] })], FAMILY);
  assert.equal(alias.kind, "known");
  // 맞는 GenRank 카테고리가 없는 카테고리(치킨 등)는 계열이 비어 있어도 이름이 같으면 그 가게다
  assert.equal(sortFound("가상치킨", [ent("a", "가상치킨", { categories: [{ key: "services-restaurant-brands", name: "외식 프랜차이즈" }] })], new Set()).kind, "known");
});

test("검색 결과 가리기: 같은 이름이 여럿이면 선택한 카테고리 계열의 것이 하나일 때만 그 가게로 본다", () => {
  const korean = ent("a", "달빛");
  const cafe = ent("b", "달빛", { categories: [CAFE] });
  const one = sortFound("달빛", [korean, cafe], FAMILY);
  assert.equal(one.kind, "known");
  if (one.kind === "known") assert.equal(one.entity.id, "a");
  const two = sortFound("달빛", [korean, ent("c", "달빛")], FAMILY);
  assert.equal(two.kind, "candidates");
  const none = sortFound("달빛", [cafe, ent("d", "달빛", { categories: [{ key: "places-dining-chinese", name: "중식당" }] })], FAMILY);
  assert.equal(none.kind, "candidates");
});

test("검색 결과 가리기: 이름이 비슷하기만 하면 후보로 묻고, 뜻만 비슷한 결과는 버린다", () => {
  const similar = sortFound("가상한식", [ent("a", "가상한식 본점"), ent("b", "가상한식 2호점", { categories: [CAFE] })], FAMILY);
  assert.equal(similar.kind, "candidates");
  if (similar.kind === "candidates") assert.deepEqual(similar.entities.map((e) => e.id), ["a", "b"]);
  // 선택한 카테고리 계열의 후보가 앞에 온다
  const ordered = sortFound("가상", [ent("x", "가상커피", { categories: [CAFE] }), ent("y", "가상한식 본점")], FAMILY);
  if (ordered.kind === "candidates") assert.equal(ordered.entities[0].id, "y");
  // 후보는 5곳까지
  const many = sortFound("가상", Array.from({ length: 8 }, (_, i) => ent(`e${i}`, `가상${i}호점`)), FAMILY);
  if (many.kind === "candidates") assert.equal(many.entities.length, 5);
  assert.equal(sortFound("달빛밥집", [ent("s", "전혀다른가게", { matchKind: "semantic" })], FAMILY).kind, "none");
  assert.equal(sortFound("달빛밥집", [], FAMILY).kind, "none");
});

test("순위 목록에서 이름이 겹치는 가게만 후보로 본다(똑같은 이름은 제외)", () => {
  const rows = [{ name: "가상한식 본점" }, { name: "모의밥상" }, { name: "가상" }];
  assert.deepEqual(similarInRanking("가상한식", rows).map((r) => r.name), ["가상한식 본점", "가상"]);
  assert.deepEqual(similarInRanking("모의밥상", rows), []);
  assert.deepEqual(similarInRanking("가", rows), []);
});

test("칭호: 순위권이면 'AI도 인정한 단골집', 이름만 알면 '아는 사람은 아는 집', 모르면 '나만 아는 단골집'", () => {
  // AI 순위권(전국 10위 안)이면 "AI도 인정한 단골집", 이름은 알지만 순위권 밖이면 "아는 사람은 아는 집"
  assert.equal(dangolTitle({ status: "known", rank: 1 }), "AI도 인정한 단골집");
  assert.equal(dangolTitle({ status: "known", rank: 3 }), "AI도 인정한 단골집");
  assert.equal(dangolTitle({ status: "known", rank: 10 }), "AI도 인정한 단골집");
  assert.equal(dangolTitle({ status: "known", rank: 11 }), "아는 사람은 아는 집");
  assert.equal(dangolTitle({ status: "known", rank: null }), "아는 사람은 아는 집");
  assert.equal(dangolTitle({ status: "unknown", rank: null }), "나만 아는 단골집");
  assert.equal(dangolTitle({ status: "unchecked", rank: null }), "아직 확인 전인 단골집");
  assert.equal(isRanked({ rank: 10 }), true);
  assert.equal(isRanked({ rank: 11 }), false);
  assert.equal(isRanked({ rank: null }), false);
  assert.equal(statusLabel({ status: "known" }), "AI가 아는 집");
  assert.equal(statusLabel({ status: "unknown" }), "AI가 아직 모르는 집");
  assert.equal(statusLabel({ status: "unchecked" }), "아직 확인 전인 집");
});

test("첫 등록 배지는 그 동에 처음 찍힌 단골집에만 붙는다", () => {
  assert.equal(firstBadge({ firstInDong: true, dongName: "역삼1동" }), "역삼1동 첫 단골 등록");
  assert.equal(firstBadge({ firstInDong: false, dongName: "역삼1동" }), null);
  assert.equal(firstBadge({ firstInDong: true, dongName: "" }), null);
});

// 한식: GenRank '한식당'에 바로 맞는 카테고리
const base = { coverage: 5, categoryKey: "food-korean", categoryName: "한식", rankCategory: "한식당", mentions4w: null, trials4w: null, questions: null };
// 치킨: 맞는 GenRank 카테고리가 없는 카테고리 (순위 없음)
const chicken = { coverage: null, categoryKey: "food-chicken", categoryName: "치킨", rankCategory: null, mentions4w: null, trials4w: null, questions: null };
// 국밥·해장: 더 넓은 '한식당' 순위를 쓰는 카테고리
const gukbap = { coverage: 5, categoryKey: "food-gukbap", categoryName: "국밥·해장", rankCategory: "한식당", mentions4w: null, trials4w: null, questions: null };

test("한줄평 · 아는 집: 음식 말투로, 순위는 GenRank 카테고리 이름으로 적는다", () => {
  const top = dangolStory({ ...base, status: "known", rank: 1 });
  assert.equal(top.headline, "AI도 인정한 한식집이에요.");
  assert.equal(top.brag, "줄 서기 전에 가세요.");
  assert.equal(top.review, "AI도 인정한 한식집이에요. 줄 서기 전에 가세요.");
  assert.equal(top.rankLine, "한식당 전국 1위");
  assert.deepEqual(top.facts, []); // 받지 않은 숫자는 만들지 않는다
  assert.equal(dangolStory({ ...gukbap, status: "known", rank: 3 }).review, "AI도 인정한 국밥집이에요. 줄 서기 전에 가세요.");
  assert.equal(dangolStory({ ...base, status: "known", rank: 10 }).headline, "AI도 인정한 한식집이에요.");
  // 순위권(전국 10위 안) 밖이거나 순위가 없으면 "인정한"이라고 하지 않는다
  assert.equal(dangolStory({ ...base, status: "known", rank: 15 }).review, "AI도 이름은 아는 한식집이에요. 더 유명해지기 전에 가 보세요.");
  const named = dangolStory({ ...base, status: "known", rank: null, mentions4w: 24, trials4w: 96, questions: 6 });
  assert.equal(named.review, "AI도 이름은 아는 한식집이에요. 더 유명해지기 전에 가 보세요.");
  assert.equal(named.rankLine, "한식당 상위 5곳 안에는 아직 없어요");
  assert.equal(named.facts.length, 2);
  assert.match(named.facts[0], /10번 중 3번/);
  assert.match(named.facts[1], /질문은 6개/);
  assert.equal(dangolStory({ ...base, status: "known", rank: null, coverage: null }).rankLine, null);
  // 받침이 없는 말: "카페예요"
  assert.equal(dangolStory({ ...base, categoryKey: "food-cafe", categoryName: "카페·디저트", rankCategory: "카페 및 베이커리", status: "known", rank: 2 }).headline, "AI도 인정한 카페예요.");
});

test("한줄평 · 모르는 집: 자랑하는 말투, 확인 전: 확인한 만큼만", () => {
  const unknown = dangolStory({ ...chicken, status: "unknown", rank: null });
  assert.equal(unknown.headline, "AI는 이 치킨집을 아직 몰라요.");
  assert.equal(unknown.brag, "동네 사람들만 아는 집이에요.");
  assert.equal(unknown.review, "AI는 이 치킨집을 아직 몰라요. 동네 사람들만 아는 집이에요.");
  assert.equal(unknown.rankLine, null);
  assert.equal(dangolStory({ ...base, categoryKey: "food-cafe", categoryName: "카페·디저트", rankCategory: "카페 및 베이커리", status: "unknown", rank: null }).headline, "AI는 이 카페를 아직 몰라요.");
  const unchecked = dangolStory({ ...base, status: "unchecked", rank: null });
  assert.equal(unchecked.headline, "AI가 자주 추천하는 한식당 상위 5곳에는 없어요.");
  assert.equal(unchecked.brag, "동네 사람들만 아는 집일지도 몰라요.");
  assert.equal(unchecked.review, null);
  const blind = dangolStory({ ...chicken, status: "unchecked", rank: null });
  assert.equal(blind.headline, "AI가 이 치킨집을 아는지 아직 확인하지 못했어요.");
  assert.equal(blind.brag, null);
});

test("순위가 어디서 왔는지: 순위 자료가 없는 카테고리는 순위를 적지 않고, 넓은 분류의 순위는 그렇다고 적는다", () => {
  // 치킨: GenRank에 맞는 카테고리가 없다 → 순위 줄이 없고, 없다는 사실을 적는다
  const known = dangolStory({ ...chicken, status: "known", rank: null, mentions4w: 24, trials4w: 96, questions: 6 });
  assert.equal(known.rankLine, null);
  assert.equal(known.review, "AI도 이름은 아는 치킨집이에요. 더 유명해지기 전에 가 보세요.");
  assert.match(known.facts.at(-1)!, /^치킨은 AI 전국 순위 자료가 아직 없어요\. 그래서 순위 없이/);
  assert.match(dangolStory({ ...chicken, status: "unknown", rank: null }).facts.at(-1)!, /순위 자료가 아직 없어요/);
  assert.equal(aiRankLabel({ status: "known", rank: null, rankCategory: null }), "AI가 이름은 알아요"); // 밖이라고 할 순위가 없다
  assert.equal(dangolSummary({ status: "known", rank: null, rankCategory: null }), "AI가 이름을 아는 집");
  // 국밥·해장: 더 넓은 '한식당' 순위
  const broad = dangolStory({ ...gukbap, status: "known", rank: 3 });
  assert.equal(broad.rankLine, "한식당 전국 3위");
  assert.equal(broad.facts.at(-1), "국밥·해장만 따로 모은 순위는 없어서, 더 넓은 ‘한식당’ 전국 순위로 보여 드려요.");
  // 바로 맞는 카테고리(한식)는 덧붙이는 말이 없다
  assert.deepEqual(dangolStory({ ...base, status: "known", rank: 3 }).facts, []);
  assert.equal(dangolStory({ ...base, status: "known", rank: 3 }).basis, null);
  // 결과 카드에 따로 보여 주는 한 줄(basis)은 근거 목록의 그 말과 같다
  assert.equal(known.basis, known.facts.at(-1));
  assert.equal(broad.basis, broad.facts.at(-1));
  // 치킨: 아직 확인 전이어도 순위 자료가 없다는 사실은 알린다
  const blind = dangolStory({ ...chicken, status: "unchecked", rank: null });
  assert.match(blind.basis!, /^치킨은 AI 전국 순위 자료가 아직 없어요/);
  assert.equal(blind.facts.at(-1), blind.basis);
  // 국밥·해장: 순위 자료를 아직 보지 못했으면 넓은 분류 얘기를 꺼내지 않는다
  assert.equal(rankBasis({ ...gukbap, rank: null, coverage: null }), null);
  assert.match(rankBasis({ ...gukbap, rank: null, coverage: 5 })!, /더 넓은 ‘한식당’ 전국 순위/);
});

test("결과 문장은 AI가 한 말처럼 꾸미지 않고, 순위를 약속하지 않는다", () => {
  const cases = [
    { ...base, status: "known" as const, rank: 1 }, { ...base, status: "known" as const, rank: 8, mentions4w: 10, trials4w: 100, questions: 3 },
    { ...base, status: "known" as const, rank: null }, { ...base, status: "unknown" as const, rank: null }, { ...base, status: "unchecked" as const, rank: null },
    { ...chicken, status: "known" as const, rank: null }, { ...chicken, status: "unknown" as const, rank: null }, { ...chicken, status: "unchecked" as const, rank: null },
    { ...gukbap, status: "known" as const, rank: 2 }, { ...gukbap, status: "unchecked" as const, rank: null },
  ];
  for (const c of cases) {
    const s = dangolStory(c);
    const text = [s.headline, s.brag, s.rankLine, s.review, ...s.facts, dangolSummary(c)].filter(Boolean).join(" ");
    assert.doesNotMatch(text, /(으)?로 알고 있어요|라고 (말|소개|설명)|보장|반드시|오릅니다/, text);
    assert.doesNotMatch(text, /언급률|인용|인덱스|엔티티|진단/, text);
    // 순위 자료가 없는 카테고리에는 순위 숫자가 나오지 않는다
    if (!c.rankCategory) assert.doesNotMatch(text, /\d+위|상위 \d+곳/, text);
  }
  assert.match(REVIEW_NOTE, /저희가 붙인 풀이/);
  assert.match(REVIEW_NOTE, /AI가 직접 한 말이 아니에요/);
});

test("공유 카드 한 줄 요약", () => {
  assert.equal(dangolSummary({ status: "known", rank: 2, rankCategory: "한식당" }), "AI가 아는 집 · 한식당 전국 2위");
  assert.equal(dangolSummary({ status: "known", rank: null, rankCategory: "한식당" }), "AI가 이름을 아는 집");
  assert.equal(dangolSummary({ status: "unknown", rank: null, rankCategory: null }), "AI는 아직 모르는, 동네 사람들만 아는 집");
  assert.equal(dangolSummary({ status: "unchecked", rank: null, rankCategory: "한식당" }), "AI 순위에는 아직 없는 집");
});

test("피드 한 줄: 처음이면 '등록됐어요', 다시 찍히면 '또 찍혔어요'", () => {
  const now = Date.parse("2026-12-19T03:00:00Z");
  const at = (sec: number) => new Date(now - sec * 1000).toISOString();
  assert.equal(timeAgo(at(10), now), "방금");
  assert.equal(timeAgo(at(300), now), "5분 전");
  assert.equal(timeAgo(at(7200), now), "2시간 전");
  assert.equal(timeAgo(at(3 * 86400), now), "3일 전");
  assert.equal(timeAgo(at(-60), now), "방금"); // 시계가 어긋나도 음수는 없다
  assert.equal(feedLine({ regionName: "서울 강남구 역삼1동", lookups: 1, lastSeenAt: at(5) }, now), "방금 서울 강남구 역삼1동에서 단골집이 등록됐어요");
  assert.equal(feedLine({ regionName: "서울 강남구 역삼1동", lookups: 3, lastSeenAt: at(600) }, now), "10분 전 서울 강남구 역삼1동에서 단골집이 또 찍혔어요");
});

test("지도 타일: 단골집이 많을수록 진한 단계, 범례는 단계와 맞는다", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 9, 10, 250].map(tileLevel), [0, 1, 2, 2, 3, 3, 4, 4]);
  assert.deepEqual(tileLegend(), ["아직 아무도 안 찍은 동네", "1곳", "2~3곳", "4~9곳", "10곳 이상"]);
});

test("화면 사이의 길: 조회 입력칸은 메인에 있고, 지도에서 고른 동은 주소로 넘긴다", () => {
  assert.equal(FIND_HREF, "/#find");
  assert.equal(findInDongHref("1168064000"), "/?dong=1168064000#find");
  assert.equal(townHref("11680"), "/dangol/map?r=11680");
  assert.equal(townHref("11680", "1168064000"), "/dangol/map?r=11680&d=1168064000");
  assert.equal(townHref("11680", null), "/dangol/map?r=11680");
  // 음식 종류를 골랐으면 주소에 싣는다. 10가지에 없는 값은 싣지 않는다
  assert.equal(townHref("11680", null, "food-chicken"), "/dangol/map?r=11680&c=food-chicken");
  assert.equal(townHref("11680", "1168064000", "food-chicken"), "/dangol/map?r=11680&d=1168064000&c=food-chicken");
  assert.equal(townHref("11680", null, "services-beauty-hair"), "/dangol/map?r=11680");
});

test("숨은 보석: AI가 이름을 모르는 것이 확인된 집만 (제목이 'AI가 모르는 ○○집'이므로)", () => {
  assert.equal(isGem({ status: "unknown" }), true);
  // 이름은 아는 집, 아직 가게 이름까지 찾아보지 못한 집은 보석이라고 하지 않는다
  assert.equal(isGem({ status: "known" }), false);
  assert.equal(isGem({ status: "unchecked" }), false);
});

test("보석 배지는 AI가 모르는 집에만, 랭킹의 AI 순위는 확인된 숫자만", () => {
  assert.equal(gemBadge({ status: "unknown" }), "나만 아는 보석");
  assert.equal(gemBadge({ status: "known" }), null);
  assert.equal(gemBadge({ status: "unchecked" }), null);
  assert.equal(aiRankLabel({ status: "known", rank: 3, rankCategory: "한식당" }), "AI 한식당 전국 3위");
  assert.equal(aiRankLabel({ status: "known", rank: null, rankCategory: "한식당" }), "AI 순위 밖");
  assert.equal(aiRankLabel({ status: "unknown", rank: null, rankCategory: null }), "AI는 아직 몰라요");
  assert.equal(aiRankLabel({ status: "unchecked", rank: null, rankCategory: "한식당" }), "AI 확인 전");
});

test("첫 화면 지도 위 한 줄: 찍힌 수를 그대로, 없으면 빈 상태 그대로", () => {
  assert.equal(heroCaption(0, 0, 3559), "전국 3,559개 동 · 아직 아무도 안 찍은 동네");
  assert.equal(heroCaption(1234, 87, 3559), "지금까지 1,234곳 · 87개 동에 찍혔어요");
});
