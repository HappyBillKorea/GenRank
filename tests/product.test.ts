import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCatalog } from "../src/lib/catalog";
import { allowedUrl, publicIp } from "../src/lib/product/fetch";
import { extractPage, guessBrand, guessCategory, guessQuestion, splitInput, wonPrice } from "../src/lib/product/parse";

const entries = buildCatalog({
  categories: [
    ["products-baby-strollers", "유모차 및 카시트"], ["products-electronics-audio", "오디오 및 헤드폰"], ["products-electronics-phones", "스마트폰 및 태블릿"],
    ["products-home-vacuums", "청소기 및 로봇청소기"], ["products-electronics-tv", "TV 및 디스플레이"], ["products-electronics-laptops", "노트북"],
  ].map(([key, name_ko]) => ({ key, name_ko, level: 2, parent_key: null, questions: 5, brands: 10 })),
});
const cat = (t: string, c: string[] = []) => guessCategory(entries, t, c)?.name ?? null;

test("JSON-LD 상품 정보를 읽는다", () => {
  const ld = { "@graph": [{ "@type": "BreadcrumbList", itemListElement: [{ name: "가전" }, { item: { name: "이어폰" } }] }, { "@type": "Product", name: "소니 WF-1000XM5 &amp; 케이스", brand: { name: "SONY" }, offers: [{ price: "359,000", priceCurrency: "KRW" }] }] };
  const p = extractPage(`<script>var a=1</script><script type="application/ld+json">{깨짐</script><script type="application/ld+json">${JSON.stringify(ld)}</script>`);
  assert.deepEqual(p, { title: "소니 WF-1000XM5 & 케이스", brand: "SONY", priceWon: 359000, crumbs: ["가전", "이어폰"] });
});

test("메타 태그만 있는 상점: 할인가 우선, 상점 이름은 뗀다", () => {
  const p = extractPage(`<meta property="og:site_name" content="좋은상점"><meta content='리안 솔로 유모차 | 좋은상점' property='og:title'><meta property="product:price:amount" content="500000"><meta property="product:sale_price:amount" content="429000"><meta property="product:brand" content="상세설명 참조">`);
  assert.deepEqual(p, { title: "리안 솔로 유모차", brand: null, priceWon: 429000, crumbs: [] });
});

test("막힌 페이지 제목은 제품 이름으로 쓰지 않고, 원화가 아닌 가격은 버린다", () => {
  assert.equal(extractPage("<title>Access Denied</title>").title, null);
  assert.equal(wonPrice("299.99", "USD"), null);
  assert.equal(wonPrice("299"), null);
  assert.equal(wonPrice("29,900원"), 29900);
});

test("공유 문구에서 링크와 이름을 나눈다", () => {
  assert.deepEqual(splitInput("쿠팡을 추천합니다!\n로보락 S8 로봇청소기\nhttps://link.coupang.com/a/abc"), { url: "https://link.coupang.com/a/abc", text: "로보락 S8 로봇청소기" });
  assert.deepEqual(splitInput("www.example.com/p/1?x=2"), { url: "https://www.example.com/p/1?x=2", text: null });
  assert.deepEqual(splitInput("소니 무선 이어폰"), { url: null, text: "소니 무선 이어폰" });
});

test("제품 이름·분류로 제품군을 찾는다", () => {
  assert.equal(cat("소니 WF-1000XM5 블루투스 이어폰"), "오디오 및 헤드폰");
  assert.equal(cat("Apple 에어팟 프로 2세대"), "오디오 및 헤드폰");
  assert.equal(cat("삼성 갤럭시 S26 자급제"), "스마트폰 및 태블릿");
  assert.equal(cat("로보락 S8 로봇 청소기"), "청소기 및 로봇청소기");
  assert.equal(cat("모델명 ABC", ["출산/육아", "유모차"]), "유모차 및 카시트");
  assert.equal(cat("LG 올레드 TV 65"), "TV 및 디스플레이");
  assert.equal(cat("ABTV12 거치대"), null);
  assert.equal(cat("애플워치 호환 스트랩"), null);
});

// 2026-12-20 주 GenRank 제품군 가운데 일부(이름은 실제 목록 그대로)
const real = buildCatalog({
  categories: "대형가전|소형 주방가전|커피|커피머신|김치|시계|웨어러블 및 스마트워치|휴대폰 케이스 및 액세서리|스마트폰 및 태블릿|오디오 및 헤드폰|아우터 및 재킷|선케어 및 자외선 차단제|가구|TV 및 디스플레이|컴퓨터 및 노트북|식품 및 음료|차(티)|신발 및 스니커즈|충전기 및 보조배터리|청소기 및 로봇청소기|저장장치 및 메모리"
    .split("|").map((name_ko, i) => ({ key: `products-x-${i}`, name_ko, level: 2, parent_key: null, questions: 5, brands: 10 })),
});
test("실제 GenRank 제품군에서 흔한 상품 이름을 찾는다", () => {
  for (const [title, want] of [
    ["LG 디오스 김치냉장고 K416", "대형가전"], ["필립스 에어프라이어 XXL", "소형 주방가전"], ["드롱기 전자동 커피머신", "커피머신"], ["네스카페 커피믹스 100T", "커피"],
    ["Apple 애플워치 시리즈 11 GPS", "웨어러블 및 스마트워치"], ["아이폰 17 실리콘 폰케이스", "휴대폰 케이스 및 액세서리"], ["Apple 아이폰 17 256GB 자급제", "스마트폰 및 태블릿"],
    ["노스페이스 눕시 숏패딩", "아우터 및 재킷"], ["라운드랩 자작나무 수분 선크림", "선케어 및 자외선 차단제"], ["LG 울트라기어 게이밍 모니터 27", "TV 및 디스플레이"],
    ["Apple 맥북 에어 13 M4", "컴퓨터 및 노트북"], ["나이키 에어포스 운동화", "신발 및 스니커즈"], ["삼성 T7 외장 SSD 1TB", "저장장치 및 메모리"], ["Apple 에어팟 프로 3", "오디오 및 헤드폰"],
  ]) assert.equal(guessCategory(real, title)?.name, want, title);
  assert.equal(guessCategory(real, "브랜드 우유 200ml", ["식품", "우유"])?.name, "식품 및 음료");
});

test("브랜드: 순위에 있는 이름 → 제품 라인 → 페이지 브랜드 → 첫 낱말", () => {
  assert.equal(guessBrand("소니 WF-1000XM5", "SONY", ["애플", "소니"]), "소니");
  assert.equal(guessBrand("갤럭시 버즈3 프로", null, []), "삼성전자");
  assert.equal(guessBrand("[무료배송] 브리츠 이어폰", null, ["소니"]), "브리츠");
  assert.equal(guessBrand("아이폰 호환 이어폰", "신지모루", ["애플"]), "신지모루");
});

test("질문: 구분되는 낱말·가격대로 고르고, 없으면 고르지 않는다", () => {
  const qs = [["a", "가성비 좋은 이어폰 추천"], ["b", "노이즈 캔슬링 이어폰 추천"], ["c", "10만원대 이어폰 추천"], ["d", "110만원대 이어폰"]].map(([slug, text]) => ({ slug, text }));
  assert.equal(guessQuestion("소니 노이즈캔슬링 이어폰", 359000, qs)?.slug, "b");
  assert.equal(guessQuestion("QCY 이어폰", 129000, qs)?.slug, "c");
  assert.equal(guessQuestion("QCY 이어폰", null, qs), null);
});

test("서버 안쪽 주소는 열지 않는다", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.0.1", "100.64.0.1", "::1", "fd00::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::"]) assert.equal(publicIp(ip), false, ip);
  assert.equal(publicIp("223.130.200.104"), true);
  for (const u of ["file:///etc/passwd", "http://localhost/", "http://127.1/", "http://0x7f000001/", "http://[::1]/", "http://a:b@example.com/", "http://example.com:5432/"]) assert.equal(allowedUrl(u), null, u);
  assert.ok(allowedUrl("https://example.com/p"));
});
