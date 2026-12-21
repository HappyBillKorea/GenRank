import assert from "node:assert/strict";
import { test } from "node:test";
import {
  aiRankLabel, cleanShopName, dangolStory, dangolSummary, dangolTitle, feedLine, FIND_HREF, findInDongHref, firstBadge, gemBadge, heroCaption, isGem, isRanked, REVIEW_NOTE,
  similarInRanking, sortFound, statusLabel, tileLegend, tileLevel, timeAgo, townHref, type FoundEntity,
} from "../src/lib/dangol-core";

const ent = (id: string, name: string, over: Partial<FoundEntity> = {}): FoundEntity => ({
  id, name, aliases: [], categories: [{ key: "services-beauty-hair", name: "미용실" }], regionId: null,
  mentions4w: 24, trials4w: 96, questions: 6, matchKind: "name", ...over,
});
const HAIR = new Set(["services-beauty-hair"]);

test("가게 이름 확인: 평범한 가게 이름은 받고, 공백만 다듬는다", () => {
  for (const name of ["달빛머리방", "  골목   미용실 ", "Cafe 1984", "김밥천국 역삼점", "클릭PC방", "토토네 분식", "문의양조장", "행복광고기획", "할인마트 24", "3대째 손두부"]) {
    const r = cleanShopName(name);
    assert.equal(r.ok, true, name);
  }
  const r = cleanShopName("  골목   미용실 ");
  assert.deepEqual(r, { ok: true, name: "골목 미용실" });
});

test("가게 이름 확인: 욕설·광고 문구는 막고 이유를 알려 준다", () => {
  for (const name of ["씨발미용실", "개새끼네", "대출 문의 환영", "카톡 상담 주세요", "오픈채팅 들어오세요", "FUCK 헤어", "최저가 보장 클릭"]) {
    const r = cleanShopName(name);
    assert.equal(r.ok, false, name);
    if (!r.ok) assert.match(r.error, /욕설이나 광고 문구/);
  }
});

test("가게 이름 확인: 연락처·링크·주소처럼 사람을 알아볼 수 있는 내용은 받지 않는다", () => {
  for (const name of ["미용실 010-1234-5678", "http://a.com 미용실", "www.shop.kr", "abc@naver 헤어", "가게 02 555 1234"]) {
    const r = cleanShopName(name);
    assert.equal(r.ok, false, name);
    if (!r.ok) assert.match(r.error, /연락처·주소·링크/);
  }
});

test("가게 이름 확인: 너무 짧거나 길거나, 장난 입력이면 받지 않는다", () => {
  for (const name of ["", " ", "가", "ㅋㅋㅋㅋ", "ㅎㅎ", "가가가가", "!!!!", "맛집!!!", "가".repeat(31)]) assert.equal(cleanShopName(name).ok, false, JSON.stringify(name));
});

test("검색 결과 가리기: 이름이 똑같은 결과가 하나면 그 가게다", () => {
  const r = sortFound("골목 미용실", [ent("a", "골목미용실", { matchKind: "exact" }), ent("b", "골목미용실 2호점")], HAIR);
  assert.equal(r.kind, "known");
  if (r.kind === "known") assert.equal(r.entity.id, "a");
  // 별칭이 같아도 같은 가게
  const alias = sortFound("JUNO", [ent("a", "준오헤어", { aliases: ["Juno"] })], HAIR);
  assert.equal(alias.kind, "known");
});

test("검색 결과 가리기: 같은 이름이 여럿이면 선택한 업종의 것이 하나일 때만 그 가게로 본다", () => {
  const hair = ent("a", "달빛");
  const cafe = ent("b", "달빛", { categories: [{ key: "places-cafes", name: "카페" }] });
  const one = sortFound("달빛", [hair, cafe], HAIR);
  assert.equal(one.kind, "known");
  if (one.kind === "known") assert.equal(one.entity.id, "a");
  const two = sortFound("달빛", [hair, ent("c", "달빛")], HAIR);
  assert.equal(two.kind, "candidates");
  const none = sortFound("달빛", [cafe, ent("d", "달빛", { categories: [{ key: "places-dining", name: "식당" }] })], HAIR);
  assert.equal(none.kind, "candidates");
});

test("검색 결과 가리기: 이름이 비슷하기만 하면 후보로 묻고, 뜻만 비슷한 결과는 버린다", () => {
  const similar = sortFound("가상헤어", [ent("a", "가상헤어 본점"), ent("b", "가상헤어 2호점", { categories: [{ key: "places-cafes", name: "카페" }] })], HAIR);
  assert.equal(similar.kind, "candidates");
  if (similar.kind === "candidates") assert.deepEqual(similar.entities.map((e) => e.id), ["a", "b"]);
  // 선택한 업종의 후보가 앞에 온다
  const ordered = sortFound("가상", [ent("x", "가상커피", { categories: [{ key: "places-cafes", name: "카페" }] }), ent("y", "가상헤어 본점")], HAIR);
  if (ordered.kind === "candidates") assert.equal(ordered.entities[0].id, "y");
  // 후보는 5곳까지
  const many = sortFound("가상", Array.from({ length: 8 }, (_, i) => ent(`e${i}`, `가상${i}호점`)), HAIR);
  if (many.kind === "candidates") assert.equal(many.entities.length, 5);
  assert.equal(sortFound("달빛머리방", [ent("s", "전혀다른가게", { matchKind: "semantic" })], HAIR).kind, "none");
  assert.equal(sortFound("달빛머리방", [], HAIR).kind, "none");
});

test("순위 목록에서 이름이 겹치는 가게만 후보로 본다(똑같은 이름은 제외)", () => {
  const rows = [{ name: "가상헤어 본점" }, { name: "모의살롱" }, { name: "가상" }];
  assert.deepEqual(similarInRanking("가상헤어", rows).map((r) => r.name), ["가상헤어 본점", "가상"]);
  assert.deepEqual(similarInRanking("모의살롱", rows), []);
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

const base = { coverage: 5, categoryName: "미용실", mentions4w: null, trials4w: null, questions: null };

test("결과 문장 · 아는 집: 순위와 횟수만 말한다", () => {
  const top = dangolStory({ ...base, status: "known", rank: 1 });
  assert.equal(top.headline, "AI가 아는 집이에요.");
  assert.equal(top.rankLine, "미용실 전국 1위");
  assert.equal(top.review, "AI에게 미용실 추천을 물으면 가장 먼저 나오는 집");
  assert.deepEqual(top.facts, []); // 받지 않은 숫자는 만들지 않는다
  assert.equal(dangolStory({ ...base, status: "known", rank: 2 }).review, "AI가 미용실 추천에서 손꼽는 집");
  assert.equal(dangolStory({ ...base, status: "known", rank: 7 }).review, "AI가 미용실 추천에서 자주 꺼내는 집");
  assert.equal(dangolStory({ ...base, status: "known", rank: 15 }).review, "AI 답변에 이름이 오르내리는 집");
  const named = dangolStory({ ...base, status: "known", rank: null, mentions4w: 24, trials4w: 96, questions: 6 });
  assert.equal(named.rankLine, "미용실 상위 5곳 안에는 아직 없어요");
  assert.equal(named.review, "순위에는 없어도 AI가 이름은 아는 집");
  assert.equal(named.facts.length, 2);
  assert.match(named.facts[0], /10번 중 3번/);
  assert.match(named.facts[1], /질문은 6개/);
  assert.equal(dangolStory({ ...base, status: "known", rank: null, coverage: null }).rankLine, null);
});

test("결과 문장 · 모르는 집: 자랑하는 말투, 확인 전: 확인한 만큼만", () => {
  const unknown = dangolStory({ ...base, status: "unknown", rank: null });
  assert.equal(unknown.headline, "AI는 아직 몰라요.");
  assert.equal(unknown.brag, "당신만 아는 집이에요.");
  assert.equal(unknown.rankLine, null);
  const unchecked = dangolStory({ ...base, status: "unchecked", rank: null });
  assert.equal(unchecked.headline, "AI가 자주 추천하는 미용실 상위 5곳에는 없어요.");
  assert.equal(unchecked.brag, "당신만 아는 집일지도 몰라요.");
  assert.equal(unchecked.review, null);
  const blind = dangolStory({ ...base, status: "unchecked", rank: null, coverage: null });
  assert.equal(blind.headline, "AI가 이 가게를 아는지 아직 확인하지 못했어요.");
  assert.equal(blind.brag, null);
});

test("결과 문장은 AI가 한 말처럼 꾸미지 않고, 순위를 약속하지 않는다", () => {
  const cases = [
    { ...base, status: "known" as const, rank: 1 }, { ...base, status: "known" as const, rank: 8, mentions4w: 10, trials4w: 100, questions: 3 },
    { ...base, status: "known" as const, rank: null }, { ...base, status: "unknown" as const, rank: null }, { ...base, status: "unchecked" as const, rank: null },
  ];
  for (const c of cases) {
    const s = dangolStory(c);
    const text = [s.headline, s.brag, s.rankLine, s.review, ...s.facts, dangolSummary(c)].filter(Boolean).join(" ");
    assert.doesNotMatch(text, /(으)?로 알고 있어요|라고 (말|소개|설명)|보장|반드시|오릅니다/, text);
    assert.doesNotMatch(text, /언급률|인용|인덱스|엔티티|진단/, text);
  }
  assert.match(REVIEW_NOTE, /저희가 붙인 풀이/);
  assert.match(REVIEW_NOTE, /AI가 직접 한 말이 아니에요/);
});

test("공유 카드 한 줄 요약", () => {
  assert.equal(dangolSummary({ status: "known", rank: 2, categoryName: "미용실" }), "AI가 아는 집 · 미용실 전국 2위");
  assert.equal(dangolSummary({ status: "known", rank: null, categoryName: "미용실" }), "AI가 이름을 아는 집");
  assert.equal(dangolSummary({ status: "unknown", rank: null, categoryName: "미용실" }), "AI는 아직 모르는, 나만 아는 집");
  assert.equal(dangolSummary({ status: "unchecked", rank: null, categoryName: "미용실" }), "AI 순위에는 아직 없는 집");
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
});

test("숨은 보석: AI 순위권(전국 10위 안) 밖이라고 확인된 집만", () => {
  // 순위권 가게는 보석이 아니다
  assert.equal(isGem({ status: "known", rank: 1, coverage: 10 }), false);
  assert.equal(isGem({ status: "known", rank: 10, coverage: 10 }), false);
  // AI가 이름은 알지만 순위권 밖, AI가 모르는 집
  assert.equal(isGem({ status: "known", rank: 11, coverage: 20 }), true);
  assert.equal(isGem({ status: "known", rank: null, coverage: 5 }), true);
  assert.equal(isGem({ status: "unknown", rank: null, coverage: null }), true);
  // 확인 전인 집은 순위 목록을 10위까지 확인했을 때만 (그래야 순위권 밖이라고 말할 수 있다)
  assert.equal(isGem({ status: "unchecked", rank: null, coverage: 10 }), true);
  assert.equal(isGem({ status: "unchecked", rank: null, coverage: 5 }), false);
  assert.equal(isGem({ status: "unchecked", rank: null, coverage: null }), false);
});

test("보석 배지는 AI가 모르는 집에만, 랭킹의 AI 순위는 확인된 숫자만", () => {
  assert.equal(gemBadge({ status: "unknown" }), "나만 아는 보석");
  assert.equal(gemBadge({ status: "known" }), null);
  assert.equal(gemBadge({ status: "unchecked" }), null);
  assert.equal(aiRankLabel({ status: "known", rank: 3 }), "AI 전국 3위");
  assert.equal(aiRankLabel({ status: "known", rank: null }), "AI 순위 밖");
  assert.equal(aiRankLabel({ status: "unknown", rank: null }), "AI는 아직 몰라요");
  assert.equal(aiRankLabel({ status: "unchecked", rank: null }), "AI 확인 전");
});

test("첫 화면 지도 위 한 줄: 찍힌 수를 그대로, 없으면 빈 상태 그대로", () => {
  assert.equal(heroCaption(0, 0, 3559), "전국 3,559개 동 · 아직 아무도 안 찍은 동네");
  assert.equal(heroCaption(1234, 87, 3559), "지금까지 1,234곳 · 87개 동에 찍혔어요");
});
