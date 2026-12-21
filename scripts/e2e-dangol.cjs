/* eslint-disable @typescript-eslint/no-require-imports */
// 메인 화면(AI 단골집 지도) E2E. 모의 서버(scripts/mock-genrank.mjs)와 로컬 DB 를 상대로만 실행한다.
//   1) npm run mock      2) npm run seed (모의 서버 대상. 끝나고 1분 뒤에 시작)
//   3) DANGOL_IP_PER_DAY=5000 DANGOL_IP_NEW_PER_10MIN=500 npm run dev   ← 한 PC 에서 여러 기기를 흉내 내므로 IP 제한을 넉넉히 둔다
//   4) node --env-file=.env scripts/e2e-dangol.cjs      (E2E_SHOTS=<폴더> 를 주면 390px 캡처와 공유 카드 견본을 남긴다)
// 단골집·기기 확인 표·가게 이름 검색 캐시·오늘의 단골집 호출 기록을 비우고 시작한다(운영 DB 에는 쓰지 않도록 아래에서 막는다).
// 확인하는 것:
//   첫 화면(지도가 화면을 채우고 가게 이름 입력칸 하나, 스크롤 없이 조회) → 카드 앞면(음식 종류 10가지·동네) → 뒤집히는 결과 카드
//   음식 카테고리: 10가지만 정해진 순서로(기타 없음), 음식점이 아닌 가게는 등록되지 않음(이름 · GenRank 카테고리 · 보낸 값),
//   GenRank 카테고리와 맞춘 순위("한식당 전국 2위"), 맞는 카테고리가 없으면 순위 없이, 음식 말투 한줄평,
//   카테고리별 숨은 보석("AI가 모르는 치킨집 TOP 10") · 단골 랭킹 탭(전체/카테고리별) · 지도 카테고리 고르기("우리 동네 치킨 단골 지도"),
//   음식 카테고리가 아닌 기존 자료는 지우지 않고 공개 화면에서만 뺌(관리자 화면에서만 보임)
//   아는 집/모르는 집(보석 배지)/헷갈리는 집, 지도에 찍히는 점과 물결(동 단위 표시), 첫 등록 배지, 공유 카드 2종(내 단골집 · 동네 지도)
//   익명 저장과 24시간 중복 방지, 이름 걸러내기·연속 등록 제한·관리자 숨김, 빈 상태(가짜 자료 없음)
//   실시간 피드(흘러감) · 동네별 지도(동 타일, 가짜 핀 없음) · 숨은 보석(AI가 모르는 집) · 단골 랭킹(AI 순위 비교) · 동네 페이지
//   GenRank 호출 수(화면 조회 0건, 조회 1건 이하), 사장님용 화면을 없앤 뒤의 상태(입구 없음, 예전 주소는 메인으로, 관리자는 단골집·운영만)
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.E2E_BASE || "http://localhost:3000";
const MOCK = (process.env.GENRANK_BASE_URL || "").replace(/\/api\/v2\/?$/, "");
const SHOTS = process.env.E2E_SHOTS || "";
const SECRETS = [process.env.GENRANK_API_KEY, process.env.SESSION_SECRET, process.env.ADMIN_PASSWORD].filter((s) => s && s.length >= 6);
const FAV_BUDGET = Number(process.env.GENRANK_DAILY_FAV || 30);
const FORBIDDEN = /언급률|인용|인덱스|엔티티|진단/;
const VIEW = { width: 390, height: 844 };
const GANGNAM = "11680";
const DONG = { 역삼1동: "1168064000", 역삼2동: "1168065000", 청담동: "1168056500", 대치1동: "1168060000", 세곡동: "1168070000" };
// 음식 카테고리 10가지(이 순서). key 는 저장하는 값
const FOODS = [["food-korean", "한식"], ["food-grill", "고기·구이"], ["food-chicken", "치킨"], ["food-chinese", "중식"], ["food-japanese", "일식·초밥"], ["food-western", "양식·파스타"], ["food-bunsik", "분식"], ["food-cafe", "카페·디저트"], ["food-bar", "술집·포차"], ["food-gukbap", "국밥·해장"]];
const FOOD_NAMES = FOODS.map((f) => f[1]);
const FOOD_KEY = Object.fromEntries(FOODS.map(([k, n]) => [n, k]));
/** 음식 카테고리로 찍힌 단골집(공개되는 자료). 예전 카테고리로 찍힌 자료는 세지 않는다 */
const FOOD_ROWS = { categoryKey: { startsWith: "food-" } };
const FOOD_ONLY = "단골집 지도에는 음식점만 올릴 수 있어요. 미용실·학원·병원 같은 가게는 올리지 않아요.";

const local = (u) => /^[a-z]+:\/\/([^@/]*@)?(localhost|127\.0\.0\.1)[:/]/.test(u || "");
if (!local(MOCK) || !local(process.env.DATABASE_URL)) {
  console.error("GENRANK_BASE_URL 과 DATABASE_URL 이 모두 localhost 여야 합니다. 실제 API·운영 DB 를 상대로는 실행하지 않습니다.");
  process.exit(2);
}

const prisma = new PrismaClient();
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const calls = async () => (await (await fetch(`${MOCK}/__stats`)).json()).total;
const mockMode = (m) => fetch(`${MOCK}/__mode?m=${m}`);
const text = (page) => page.evaluate(() => document.body.innerText);
/** 사장님용 화면으로 가는 입구(카드·링크) 수. 사장님용 화면을 없앴으므로 어느 화면에서든 0이어야 한다 */
const ownerEntries = (page) => page.locator('[data-owner-link], [data-owner-entry], [data-owner-start], a[href^="/owner"], a[href^="/draft"], a[href^="/diagnosis"]').count();
const OWNER_WORDS = /사장님|시안/;

const leaked = [];
const consoleErrors = [];
function watch(page) {
  page.on("pageerror", (e) => check(`페이지 오류 없음 (${page.url()})`, false, e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) consoleErrors.push(`${new URL(page.url()).pathname}: ${m.text().slice(0, 200)}`); });
  page.on("response", async (res) => {
    const type = res.headers()["content-type"] || "";
    if (!res.url().startsWith(BASE) || !/text|json|javascript/.test(type)) return;
    const body = await res.text().catch(() => "");
    for (const s of SECRETS) if (body.includes(s)) leaked.push(`${res.url()} ← ${s.slice(0, 4)}…`);
  });
}
/** 새 기기(쿠키가 없는 브라우저) */
async function device(browser) {
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: SHOTS ? 2 : 1, locale: "ko-KR" });
  const page = await ctx.newPage();
  watch(page);
  return { ctx, page };
}
/** 전체 화면 캡처. 하단 고정 바는 문서 끝으로 내리고, 지연 로딩 이미지를 기다린다. */
async function shot(page, name, selector) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.addStyleTag({ content: `nextjs-portal{display:none!important} .fixed.bottom-0{position:static!important;transform:none!important}` });
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 600) { await page.evaluate((v) => window.scrollTo(0, v), y); await sleep(100); }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(() => Promise.all(Array.from(document.images).map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })))));
  await sleep(300);
  const file = path.join(SHOTS, `${name}.png`);
  if (selector) await page.locator(selector).first().screenshot({ path: file });
  else await page.screenshot({ path: file, fullPage: true });
}

/** 지금 보이는 화면만 캡처한다(하단 고정 버튼 포함). top: 맨 위로 올린 뒤 찍는다(첫 화면). 아니면 지금 위치 그대로(결과 카드). */
async function shotView(page, name, { top = true, wait = 300 } = {}) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.addStyleTag({ content: `nextjs-portal{display:none!important}` });
  if (top) await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(wait);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}
/** 응답을 그대로 파일로 남긴다(공유 카드 견본) */
function save(name, body) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.writeFileSync(path.join(SHOTS, name), body);
}
/** 첫 화면(스크롤 전)에 무엇이 들어오는지 잰다 */
const firstScreen = (page) => page.evaluate(() => {
  const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  const btn = document.querySelector("[data-find-cta]");
  const bar = btn?.closest(".fixed")?.getBoundingClientRect();
  return {
    scrollY: window.scrollY, height: window.innerHeight, barTop: bar ? Math.round(bar.top) : null,
    h1: box("h1"), name: box('input[name="name"]'), button: box("[data-find-cta]"), map: box('[data-hero-map="nation"]'), svg: box('[data-hero-map="nation"] svg'),
    inputs: document.querySelectorAll('#find input:not([type="hidden"])').length, selects: document.querySelectorAll("#find select").length,
    cta: btn?.textContent.trim() ?? null,
    order: ["#find", "#feed", "#map", "#gems", "#ranking"].map((sel) => { const e = document.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().top + window.scrollY) : -1; }),
  };
});

/** 디자인 방향 검증: 쉬운 말, 주 버튼 하나·56px, 가로 넘침, 배경·글꼴, 빨간색 없음 */
async function design(page, label) {
  const r = await page.evaluate(() => {
    const visible = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
    return {
      text: document.body.innerText,
      primary: [...document.querySelectorAll(".btn-primary")].filter(visible).map((el) => Math.round(el.getBoundingClientRect().height)),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      bg: getComputedStyle(document.body).backgroundColor,
      font: getComputedStyle(document.body).fontFamily,
      reds: [...document.querySelectorAll("*")].filter((el) => /\b(text|bg|border)-red-/.test(el.className?.toString?.() || "")).length,
      small: [...document.querySelectorAll("main p, main li, main span, main a, main button, main dt, main dd")].filter((el) => visible(el) && el.children.length === 0 && el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) < 12).length,
    };
  });
  const bad = r.text.match(FORBIDDEN);
  check(`[디자인] ${label}: 어려운 용어 없음`, !bad, bad ? `"${bad[0]}"` : "");
  check(`[디자인] ${label}: 주 버튼은 하나, 높이 56px 이상`, r.primary.length === 1 && r.primary[0] >= 56, `높이 ${r.primary.join(", ") || "주 버튼 없음"}`);
  check(`[디자인] ${label}: 390px 에서 가로 넘침 없음`, r.overflow <= 0, `넘침 ${r.overflow}px`);
  check(`[디자인] ${label}: 오프화이트 배경 + Pretendard, 빨간색 없음, 12px 미만 글자 없음`, r.bg === "rgb(250, 248, 245)" && /Pretendard/.test(r.font) && r.reds === 0 && r.small === 0, `${r.bg} / 작은 글자 ${r.small}개`);
}

/** 첫 화면에서 가게 이름만 넣고 "내 단골집 찍어보기". "ask"(카드 앞면이 나옴) | "error"(이름을 받지 않음) */
async function enterName(page, name, query = "") {
  await page.goto(BASE + "/" + query);
  await page.fill('input[name="name"]', name);
  await page.click('[data-find-cta="name"]');
  return (await page.waitForFunction(() => (document.querySelector("[data-ask-card]") ? "ask" : document.querySelector("[data-dangol-error]") ? "error" : null), null, { timeout: 15000 })).jsonValue();
}
/** 카드 앞면을 보낸 뒤의 결과. "saved"(카드가 뒤집혀 결과가 나옴) | "candidates" | "error" */
const outcome = async (page) =>
  (await page.waitForFunction(() => (document.querySelector("[data-result-card]") ? "saved" : document.querySelector("[data-dangol-candidates]") ? "candidates" : document.querySelector("[data-ask-card] [data-dangol-error]") ? "error" : null), null, { timeout: 20000 })).jsonValue();
/** 카드 앞면에서 음식 종류와 동네를 고른다 */
async function fillAsk(page, { cat = "한식", sido = "11", sgg = GANGNAM, dong = "역삼1동" }) {
  await page.click(`[data-ask-card] [data-food="${FOOD_KEY[cat]}"]`);
  await page.selectOption('select[aria-label="지역 (시/도)"]', sido);
  await page.selectOption('select[aria-label="시/군/구"]', sgg);
  await page.waitForFunction(() => document.querySelectorAll('select[name="dong"] option').length > 1);
  await page.selectOption('select[name="dong"]', { label: dong });
}
/** 내 단골집 조회: 이름 → 카드 앞면(음식 종류·동네) → 결과. "saved" | "candidates" | "error" */
async function lookup(page, { name, watchFlip = false, ...where }) {
  if ((await enterName(page, name)) === "error") return "error";
  await fillAsk(page, where);
  await sleep(1700); // 봇 차단: 폼을 받은 직후의 제출은 거절된다
  if (watchFlip)
    await page.evaluate(() => {
      // 카드가 넘어가는 순서를 적어 둔다: 앞면이 넘어가고(out) 뒷면이 넘어온다(in)
      window.__flip = [];
      const note = () => {
        const push = (k) => { if (window.__flip[window.__flip.length - 1] !== k) window.__flip.push(k); };
        if (document.querySelector("[data-ask-card].flip-out")) push("out");
        if (document.querySelector("[data-result-card].flip-in")) push("in");
      };
      new MutationObserver(note).observe(document.querySelector("#find"), { subtree: true, attributes: true, childList: true });
    });
  await page.click('[data-find-cta="ask"]');
  return outcome(page);
}
/** 메인 화면의 결과 카드(뒷면)와 지도에서 읽는다 */
const result = (page) => page.evaluate(() => {
  const card = document.querySelector("[data-result-card]");
  const t = (sel, root = card) => root?.querySelector(sel)?.textContent?.trim() ?? null;
  const dot = document.querySelector("[data-hero-map] [data-my-dot]");
  return {
    id: card?.getAttribute("data-shop-id") ?? null,
    path: location.pathname,
    flipIn: card ? getComputedStyle(card).animationName : "",
    flip: window.__flip ?? [],
    status: card?.querySelector("[data-dangol-status]")?.getAttribute("data-dangol-status") ?? null,
    title: t("[data-dangol-title]"), headline: t("[data-dangol-headline]"), brag: t("[data-dangol-brag]"), rank: t("[data-dangol-rank]"), basis: t("[data-dangol-basis]"),
    badge: t("[data-first-badge]"), gem: t("[data-gem-badge]"), review: card?.querySelector("[data-dangol-review]")?.getAttribute("data-dangol-review") || null,
    lookups: Number(card?.querySelector("[data-dangol-lookups]")?.getAttribute("data-dangol-lookups")),
    again: !!card?.querySelector("[data-dangol-again]"),
    shareCta: document.querySelector("[data-share-cta]")?.textContent?.trim() ?? null,
    map: document.querySelector("[data-hero-map]")?.getAttribute("data-hero-map") ?? null,
    dot: dot?.getAttribute("data-my-dot") ?? null,
    ripples: dot ? [...dot.querySelectorAll(".map-ripple")].map((c) => getComputedStyle(c).animationName) : [],
    dotAnim: dot ? getComputedStyle(dot.querySelector(".map-dot")).animationName : "",
    dotLabel: dot?.querySelector("text")?.textContent ?? null,
    mine: document.querySelector('[data-hero-map] [data-mine="1"]')?.getAttribute("data-tile") ?? null,
    // 내 단골집 점 말고는 지도에 원(핀처럼 보이는 것)이 없어야 한다
    strayCircles: document.querySelectorAll("[data-hero-map] svg circle, [data-hero-map] svg image, [data-hero-map] svg use").length - (dot ? dot.querySelectorAll("circle").length : 0),
    note: t("[data-stamp-note]", document), mapTitle: t("#stamp-title", document),
    owner: document.querySelectorAll('[data-owner-link], [data-owner-entry], a[href^="/owner"]').length, // 사장님용 입구 수(0이어야 한다)
    cardText: card?.innerText ?? "", text: document.body.innerText,
  };
});
/** 단골집 상세 화면에서 읽는다 */
async function detail(page, id) {
  const res = await page.goto(`${BASE}/dangol/shop/${id}`);
  await page.waitForLoadState("networkidle").catch(() => {});
  const d = await page.evaluate(() => {
    const t = (sel) => document.querySelector(sel)?.textContent?.replace(/\s+/g, " ").trim() ?? null;
    return {
      h1: t("h1"), status: document.querySelector("[data-dangol-status]")?.getAttribute("data-dangol-status") ?? null,
      title: t("[data-dangol-title]"), rank: t("[data-dangol-rank]"), badge: t("[data-first-badge]"), gem: t("[data-gem-badge]"), review: document.querySelector("[data-dangol-review]")?.getAttribute("data-dangol-review") || null, headline: t("[data-dangol-headline]"), brag: t("[data-dangol-brag]"), facts: t("[data-dangol-facts]"),
      info: t("[data-dangol-info]"), ai: document.querySelector("[data-dangol-ai]")?.getAttribute("data-dangol-ai") ?? null,
      lookups: Number(document.querySelector("[data-dangol-info] [data-dangol-lookups]")?.getAttribute("data-dangol-lookups")),
      share: [...document.querySelectorAll("#share [data-share]")].map((b) => b.getAttribute("data-share")).join(","),
      dot: document.querySelector("[data-my-dot]")?.getAttribute("data-my-dot") ?? null, legendMine: t("[data-legend-mine]"),
      town: document.querySelector("[data-town-link]")?.getAttribute("href") ?? null,
      robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "",
      owner: document.querySelectorAll('[data-owner-link], [data-owner-entry], a[href^="/owner"]').length,
      text: document.body.innerText,
    };
  });
  return { httpStatus: res.status(), ...d };
}
/** 지도 그림(타일 SVG). 아이콘 그림은 빼고 지도만 본다 */
const MAP_SVG = (scope) => `${scope} svg[role="group"]`;
/** 지도 타일. scope: 어느 지도인지(메인에는 지도가 둘이다: 첫 화면 지도와 동네 지도) */
const tiles = (page, scope = "") => page.$$eval(`${scope} [data-tile]`, (ts) => Object.fromEntries(ts.map((t) => [t.getAttribute("data-tile"), { count: Number(t.getAttribute("data-count")), level: Number(t.getAttribute("data-level")), ranked: t.getAttribute("data-ranked") === "1", fill: getComputedStyle(t).fill, stroke: getComputedStyle(t).stroke }])));
/** 목록 줄들을 한 줄 글자로 */
const rowsText = (page, sel) => page.$$eval(sel, (lis) => lis.map((li) => li.innerText.replace(/\s+/g, " ").trim()));
/** 탭 묶음(숨은 보석 · 단골 랭킹)을 읽는다 */
const tabsOf = (page, name, scope = "") => page.evaluate(({ name, scope }) => {
  const box = document.querySelector(`${scope} [data-tabs="${name}"]`);
  if (!box) return null;
  return {
    current: box.getAttribute("data-tab-current"),
    labels: [...box.querySelectorAll("[data-tab]")].map((b) => b.textContent.trim()),
    keys: [...box.querySelectorAll("[data-tab]")].map((b) => b.getAttribute("data-tab")),
    has: [...box.querySelectorAll('[data-tab][data-tab-has="1"]')].map((b) => b.getAttribute("data-tab")),
    selected: [...box.querySelectorAll('[data-tab][aria-selected="true"]')].map((b) => b.getAttribute("data-tab")),
    panel: box.querySelector("[data-tab-panel]")?.innerText.replace(/\s+/g, " ").trim() ?? "",
    rows: [...box.querySelectorAll("[data-tab-panel] [data-shop]")].map((li) => li.innerText.replace(/\s+/g, " ").trim()),
    wraps: (() => { const r = box.querySelector('[role="tablist"]'); return r.scrollWidth <= r.clientWidth + 1; })(),
  };
}, { name, scope });
/** 탭을 누르고 그 탭의 내용을 읽는다 */
async function pickTab(page, name, key, scope = "") {
  await page.click(`${scope} [data-tabs="${name}"] [data-tab="${key}"]`);
  await page.waitForSelector(`${scope} [data-tabs="${name}"] [data-tab-panel="${key}"]`);
  return tabsOf(page, name, scope);
}
/** 지도의 음식 종류 고르기를 읽는다 */
const filterOf = (page, scope = "") => page.evaluate((scope) => {
  const nav = document.querySelector(`${scope} [data-food-filter]`);
  if (!nav) return null;
  return {
    current: nav.getAttribute("data-food-filter"),
    labels: [...nav.querySelectorAll("[data-filter]")].map((a) => a.textContent.trim()),
    has: [...nav.querySelectorAll('[data-filter][data-filter-has="1"]')].map((a) => a.getAttribute("data-filter")),
    hrefs: Object.fromEntries([...nav.querySelectorAll("[data-filter]")].map((a) => [a.getAttribute("data-filter"), a.getAttribute("href")])),
  };
}, scope);
const png = async (page, url) => { const res = await page.request.get(BASE + url); const body = await res.body(); return { status: res.status(), type: res.headers()["content-type"] || "", size: body.length, body }; };

(async () => {
  // ── 준비 ──
  await prisma.dangolShop.deleteMany({});
  // 음식 카테고리를 정하기 전에 찍혀 있던 자료를 흉내 낸다(미용실). 9번이나 찍혔지만 공개 화면 어디에도 나오면 안 된다.
  const legacy = await prisma.dangolShop.create({
    data: {
      nameKey: "옛날미용실", name: "옛날미용실", categoryKey: "services-beauty-hair", regionCode: DONG.청담동, sidoCode: "11", sggCode: GANGNAM,
      regionName: "서울 강남구 청담동", dongName: "청담동", aiStatus: "unknown", lookups: 9, firstInDong: true, checkedAt: new Date(),
    },
  });
  await prisma.dangolGuard.deleteMany({});
  await prisma.entitySearchCache.deleteMany({});
  await prisma.apiCallLog.deleteMany({ where: { purpose: { startsWith: "fav:" } } });
  await mockMode("ok");
  // GenRank 카테고리와 맞추는 표: 우리 카테고리 → 순위를 가져오는 GenRank 카테고리(없으면 null)
  const MAPPING = { "한식": "places-dining-korean", "고기·구이": null, "치킨": null, "중식": "places-dining-chinese", "일식·초밥": "places-dining-japanese", "양식·파스타": "places-dining-western", "분식": null, "카페·디저트": "places-cafes", "술집·포차": null, "국밥·해장": "places-dining-korean" };
  const targets = (await prisma.category.findMany({ where: { prefetch: true }, select: { key: true }, orderBy: { key: "asc" } })).map((c) => c.key);
  const cached = (await prisma.categoryCache.findMany({ select: { categoryKey: true }, orderBy: { categoryKey: "asc" } })).map((c) => c.categoryKey);
  const wanted = [...new Set(Object.values(MAPPING).filter(Boolean))].sort();
  if (!wanted.every((k) => cached.includes(k))) {
    console.error("음식 카테고리의 순위 캐시가 없습니다. 먼저 `npm run seed` 를 모의 서버 대상으로 실행하세요."); process.exit(2);
  }
  check("[수집] 매주 순위를 받아 두는 GenRank 카테고리는 표에 적힌 5개뿐 (한식당·중식당·일식당·양식당·카페 및 베이커리)", targets.join(",") === wanted.join(",") && cached.join(",") === wanted.join(","), `대상 ${targets.join(", ")} / 캐시 ${cached.join(", ")}`);
  const today = await prisma.apiCallLog.count({ where: { provider: "genrank", createdAt: { gte: new Date(Date.now() - 24 * 3600e3) } } });
  if (today > 60) { console.error(`최근 24시간 GenRank 호출 기록이 ${today}건입니다. 단골집 조회 몫이 남도록 새로 시드한 DB 에서 실행하세요.`); process.exit(2); }
  for (let i = 0; i < 14 && (await prisma.apiCallLog.count({ where: { provider: "genrank", createdAt: { gte: new Date(Date.now() - 61e3) } } })) > 0; i++) {
    if (i === 0) console.log("분당 한도가 비워질 때까지 기다립니다 (최대 1분)…");
    await sleep(5000);
  }

  const browser = await chromium.launch();
  const a = await device(browser); // 기기 A
  const page = a.page;

  // ════ 0. 빈 상태: 지어낸 자료 없이, 비어 있는 대로 보여 준다 ════
  let before = await calls();
  await page.goto(BASE + "/");
  await page.waitForLoadState("networkidle");
  let body = await text(page);
  let fs0 = await firstScreen(page);
  check("[첫 화면] 헤드라인 'AI는 내 단골집을 알까?' + 가게 이름 입력칸 하나만 (음식 종류·지역 칸은 없음)", (await page.innerText("h1")) === "AI는 내 단골집을 알까?" && fs0.inputs === 1 && fs0.selects === 0 && (await page.locator('#find input[name="name"]').count()) === 1 && (await page.locator("#find [data-food]").count()) === 0, `입력칸 ${fs0.inputs}개 / 선택칸 ${fs0.selects}개`);
  check("[첫 화면] 스크롤 없이 입력칸과 조회 버튼이 보임", fs0.scrollY === 0 && fs0.h1.top >= 0 && fs0.name.bottom <= fs0.barTop && fs0.button.bottom <= fs0.height && fs0.cta === "내 단골집 찍어보기", `입력칸 ${fs0.name.top}~${fs0.name.bottom}px / 버튼 ${fs0.button.top}~${fs0.button.bottom}px / 화면 ${fs0.height}px`);
  check("[첫 화면] 단골집 지도가 화면을 채움 (입력칸 아래부터 조회 버튼 위까지)", !!fs0.map && fs0.map.top >= fs0.name.bottom && fs0.map.bottom <= fs0.barTop && fs0.barTop - fs0.map.bottom <= 24 && fs0.map.height >= 0.45 * fs0.height && fs0.svg.height >= fs0.map.height - 60, fs0.map ? `지도 ${fs0.map.top}~${fs0.map.bottom}px (높이 ${fs0.map.height}px) / 고정 버튼 ${fs0.barTop}px / 화면 ${fs0.height}px` : "지도 없음");
  let t = await tiles(page, "[data-hero-map]");
  check("[빈 상태] 첫 화면 지도: 전국 시·도 타일 16개, 전부 '아직 아무도 안 찍은 동네' (지어낸 점·물결 없음)", (await page.getAttribute("[data-hero-map]", "data-hero-map")) === "nation" && Object.keys(t).length === 16 && Object.values(t).every((x) => x.count === 0 && x.level === 0) && (await page.innerText("[data-hero-caption]")).trim() === "전국 3,559개 동 · 아직 아무도 안 찍은 동네" && (await page.locator(`${MAP_SVG("[data-hero-map]")} circle`).count()) === 0, (await page.innerText("[data-hero-caption]")).trim());
  check("[메인] 구성 순서: 지도·입력 → 실시간 피드 → 동네별 지도 → 숨은 보석 → 단골 랭킹", fs0.order.every((y, i) => y >= 0 && (i === 0 || y > fs0.order[i - 1])), fs0.order.join(" < "));
  check("[메인] 사장님용 입구가 없음 (카드·링크·머리말·꼬리말 어디에도)", (await ownerEntries(page)) === 0 && !OWNER_WORDS.test(body), `입구 ${await ownerEntries(page)}개`);
  check("[빈 상태] 피드: '아직 아무도 단골집을 안 찍었어요. 첫 번째로 찍어보세요'", (await page.locator('[data-feed="empty"]').count()) === 1 && /아직 아무도 단골집을 안 찍었어요\.\s*첫 번째로 찍어보세요/.test(body));
  check("[빈 상태] 저장 안내: 가게 이름·음식 종류·동만 저장, 누가 찍었는지는 저장하지 않음", (await page.innerText("[data-dangol-privacy]")) === "가게 이름·음식 종류·동만 저장해요. 누가 찍었는지는 저장 안 해요.");
  check("[빈 상태] 동네별 지도: 동네 고르기 + '전국 3,559개 동이 모두 아직 아무도 안 찍은 동네' + 첫 등록 배지 안내", (await page.getAttribute("[data-main-map]", "data-main-map")) === "none" && (await page.locator("#map [data-town-picker]").count()) === 1 && /전국 3,559개 동이 모두 ‘아직 아무도 안 찍은 동네’예요/.test(await page.innerText("[data-main-map-empty]")) && /우리 동네 첫 단골집을 찍으면 ‘○○동 첫 단골 등록’ 배지를 받아요/.test(await page.innerText("[data-main-map-empty]")), (await page.innerText("[data-main-map-empty]")).replace(/\s+/g, " "));
  check("[빈 상태] 숨은 보석·단골 랭킹: 가짜 항목 없이 비어 있다고 안내 (예전 미용실 자료는 9번 찍혔어도 나오지 않음)", (await page.getAttribute("[data-ranking]", "data-ranking")) === "empty" && /아직 1위 자리가 비어 있어요/.test(await page.innerText("[data-ranking]")) && (await page.locator("[data-shop-list]").count()) === 0 && (await page.getAttribute("[data-gems]", "data-gems")) === "0" && (await page.innerText("#gem-title")).trim() === "AI가 모르는 한식집 TOP 10" && /아직 여기에 오른 한식집이 없어요\. AI가 모르는 한식집이 2번 이상 찍히면 올라와요\./.test(await page.innerText("[data-gems-empty]")) && !/옛날미용실/.test(body), (await page.innerText("[data-gems-empty]")).trim());
  const tabs0 = { gems: await tabsOf(page, "gems"), ranking: await tabsOf(page, "ranking"), filter: await filterOf(page, "#map") };
  check("[카테고리] 숨은 보석 탭: 음식 10가지만 이 순서로 ('그 외'·기타 없음), 아직 보석이 없는 종류는 회색 점선", tabs0.gems.labels.join("|") === FOOD_NAMES.join("|") && tabs0.gems.has.length === 0 && tabs0.gems.selected.join() === "food-korean" && tabs0.gems.wraps, tabs0.gems.labels.join(" · "));
  check("[카테고리] 단골 랭킹 탭: '전체' + 음식 10가지 (처음에는 전체)", tabs0.ranking.labels.join("|") === ["전체", ...FOOD_NAMES].join("|") && tabs0.ranking.selected.join() === "all" && tabs0.ranking.wraps, tabs0.ranking.labels.join(" · "));
  check("[카테고리] 동네별 지도의 음식 종류 고르기: '전체' + 음식 10가지 (처음에는 전체)", tabs0.filter.labels.join("|") === ["전체", ...FOOD_NAMES].join("|") && tabs0.filter.current === "all" && tabs0.filter.has.length === 0 && tabs0.filter.hrefs["food-chicken"] === "/?mc=food-chicken#map" && tabs0.filter.hrefs.all === "/#map", tabs0.filter.labels.join(" · "));
  const mainDuels0 = await page.$$eval("[data-duel]", (ds) => ds.map((d) => ({ dangol: d.getAttribute("data-duel-dangol"), text: d.innerText })));
  check("[빈 상태] 비교 카드(메인): AI 1위만 보여 주고 단골 1위 자리는 비워 둠", mainDuels0.length === 2 && mainDuels0.every((d) => d.dangol === "0" && /AI 1위/.test(d.text) && /사람들 단골 1위는 아직 정해지지 않았어요/.test(d.text) && /출처: GenRank\.com/.test(d.text)) && /한식 AI 순위는 GenRank ‘한식당’ 기준이에요\./.test(mainDuels0[0].text.replace(/\s+/g, " ")) && /중식 AI 순위는 GenRank ‘중식당’ 기준이에요\./.test(mainDuels0[1].text.replace(/\s+/g, " ")), mainDuels0.map((d) => d.text.replace(/\s+/g, " ").slice(0, 40)).join(" | "));
  await page.setViewportSize({ width: 360, height: 640 });
  const small = await firstScreen(page);
  check("[첫 화면] 작은 휴대폰(360×640)에서도 스크롤 없이 입력칸·조회 버튼·지도가 보임", small.name.bottom <= small.barTop && small.button.bottom <= small.height && small.map.top < small.barTop - 150 && (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, `입력칸 하단 ${small.name.bottom}px / 지도 ${small.map.top}~${small.map.bottom}px / 고정 버튼 ${small.barTop}px`);
  await page.setViewportSize(VIEW);
  await design(page, "메인(빈 상태)");
  await shotView(page, "01-first-screen-empty");
  await shot(page, "02-main-empty-full");
  await shot(page, "03-empty-feed", "#feed");
  await shot(page, "04-empty-map", "#map");
  await shot(page, "05-empty-gems", "#gems");
  await shot(page, "06-empty-ranking", "[data-dangol-stats]");

  await page.goto(BASE + "/dangol/people");
  body = await text(page);
  check("[빈 상태] 다른 사람들 화면: 랭킹 자리는 비어 있다고 안내", (await page.getAttribute("[data-ranking]", "data-ranking")) === "empty" && /아직 1위 자리가 비어 있어요/.test(body) && (await page.locator("[data-shop-list]").count()) === 0);
  check("[빈 상태] 숨은 보석: 비어 있다고 안내", (await page.getAttribute("[data-gems]", "data-gems")) === "0" && /아직 여기에 오른 한식집이 없어요/.test(body));
  const emptyDuels = await page.$$eval("[data-duel]", (ds) => ds.map((d) => ({ dangol: d.getAttribute("data-duel-dangol"), text: d.innerText })));
  check("[빈 상태] 비교 카드: AI 1위만 보여 주고 '사람들 단골 1위는 아직 정해지지 않았어요'", emptyDuels.length >= 1 && emptyDuels.every((d) => d.dangol === "0" && /AI 1위/.test(d.text) && /사람들 단골 1위는 아직 정해지지 않았어요/.test(d.text) && /출처: GenRank\.com/.test(d.text) && /전국 기준/.test(d.text)), `${emptyDuels.length}개 카테고리`);
  check("[빈 상태] 비교 카드의 AI 1위는 저장된 순위 자료의 1위 (GenRank 카테고리와 딱 맞는 5가지만: 한식·중식·일식·양식·카페)", emptyDuels.length === 5 && emptyDuels.some((d) => /한식/.test(d.text) && /가상한식 본점/.test(d.text) && /한식당 전국 1위/.test(d.text)) && !emptyDuels.some((d) => /치킨|분식|고기·구이|술집·포차|국밥·해장/.test(d.text.split("\n")[0])), emptyDuels.map((d) => d.text.split("\n")[0]).join(", "));
  await design(page, "다른 사람들(빈 상태)");

  await page.goto(BASE + "/dangol/map");
  t = await tiles(page, "[data-map-level]");
  check("[빈 상태] 큰 지도(전국): 시·도 타일 16개, 전부 비어 있음", Object.keys(t).length === 16 && Object.values(t).every((x) => x.count === 0 && x.level === 0), `${Object.keys(t).length}개`);
  check("[빈 상태] 지도 안내: '3,559개 동이 모두 아직 아무도 안 찍은 동네'", /3,559개 동이 모두 ‘아직 아무도 안 찍은 동네’예요/.test(await page.innerText("[data-map-stats]")), (await page.innerText("[data-map-stats]")).replace(/\s+/g, " "));
  await page.goto(BASE + `/dangol/map?r=${GANGNAM}`);
  t = await tiles(page, "[data-map-level]");
  check("[빈 상태] 동네 페이지(서울 강남구): 동 타일 22개, 전부 비어 있음", Object.keys(t).length === 22 && Object.values(t).every((x) => x.count === 0));
  check("[빈 상태] 동네 페이지: 단골 목록·숨은 보석도 비어 있다고 안내 (가짜 가게 없음)", (await page.getAttribute("[data-town-stats]", "data-town-stats")) === "0" && /22개 동이 모두 ‘아직 아무도 안 찍은 동네’예요/.test(await page.innerText("[data-town-stats]")) && (await page.locator("[data-town-list-empty]").count()) === 1 && (await page.locator("[data-shop-list]").count()) === 0 && (await page.locator("[data-gems-empty]").count()) === 1, (await page.innerText("[data-town-stats]")).replace(/\s+/g, " "));
  const emptyTown = await png(page, `/dangol/map/card?r=${GANGNAM}`);
  check("[빈 상태] 동네 지도 카드: 빈 동네는 빈 지도 그대로 그려 줌", emptyTown.status === 200 && /image\/png/.test(emptyTown.type) && emptyTown.size > 15000, `${emptyTown.status} ${emptyTown.size}B`);
  save("card-town-empty.png", emptyTown.body);
  await page.click(`[data-tile="${DONG.청담동}"]`);
  await page.waitForSelector(`[data-dong-panel="${DONG.청담동}"]`);
  const emptyPanel = await page.innerText("[data-dong-panel]");
  check("[빈 상태] 빈 동을 누르면 '아직 아무도 안 찍은 동네' + '첫 단골 등록' 안내와 찍기 버튼", /청담동 · 아직 아무도 안 찍은 동네/.test(emptyPanel) && /청담동 첫 단골 등록/.test(emptyPanel) && (await page.getAttribute("[data-first-cta]", "href")) === `/?dong=${DONG.청담동}#find`);
  await design(page, "동네 페이지(빈 상태)");
  await shot(page, "07-town-empty");
  await page.click("[data-first-cta]");
  await page.waitForURL(/\/\?dong=/);
  await page.waitForSelector(`#map [data-dong-panel="${DONG.청담동}"]`);
  check("[빈 상태] '첫 단골집 찍기' → 메인: '서울 강남구 청담동에 찍으려는 중' + 동네 지도는 그 동네(강남구)의 그 동", /서울 강남구 청담동에 찍으려는 중/.test(await page.innerText("[data-main-sub]")) && (await page.getAttribute("[data-main-map]", "data-main-map")) === GANGNAM && Object.keys(await tiles(page, "#map")).length === 22, (await page.innerText("[data-main-sub]")).trim());
  // 이름을 적어 둔 채로, 같은 화면의 지도에서 다른 동을 고르면(주소만 바뀜) 이름은 그대로 남는다
  await page.fill('input[name="name"]', "입력해 둔 이름");
  await page.click(`#map [data-tile="${DONG.세곡동}"]`);
  await page.waitForSelector(`[data-dong-panel="${DONG.세곡동}"] [data-first-cta]`);
  await page.click("[data-first-cta]");
  await page.waitForFunction(() => /세곡동에 찍으려는 중/.test(document.querySelector("[data-main-sub]")?.textContent || ""));
  const keptName = await page.inputValue('input[name="name"]');
  await page.click('[data-find-cta="name"]');
  await page.waitForSelector("[data-ask-card]");
  await sleep(600);
  const ask = await page.evaluate(() => {
    const c = document.querySelector("[data-ask-card]").getBoundingClientRect();
    const bar = document.querySelector("[data-find-cta]").closest(".fixed").getBoundingClientRect();
    return { top: Math.round(c.top), bottom: Math.round(c.bottom), barTop: Math.round(bar.top), cta: document.querySelector("[data-find-cta]").textContent.trim(), title: document.querySelector("[data-ask-title]").textContent.trim() };
  });
  check("[카드 앞면] 지도에서 고른 동이 미리 골라져 있고, 적어 둔 이름은 그대로", keptName === "입력해 둔 이름" && /‘입력해 둔 이름’ 어떤 음식점인가요\?/.test(ask.title) && (await page.inputValue('select[name="dong"]')) === DONG.세곡동 && (await page.inputValue('select[aria-label="시/군/구"]')) === GANGNAM, ask.title);
  const chips = await page.$$eval("[data-ask-card] [data-food-chips] [data-food]", (bs) => bs.map((b) => ({ key: b.getAttribute("data-food"), name: b.textContent.trim(), on: b.getAttribute("aria-checked"), h: Math.round(b.getBoundingClientRect().height), font: parseFloat(getComputedStyle(b).fontSize) })));
  check("[음식 종류 칩] 10가지만 이 순서로: 한식·고기·구이·치킨·중식·일식·초밥·양식·파스타·분식·카페·디저트·술집·포차·국밥·해장", chips.map((c) => c.name).join("|") === FOOD_NAMES.join("|") && chips.map((c) => c.key).join("|") === FOODS.map((f) => f[0]).join("|"), chips.map((c) => c.name).join(" · "));
  check("[음식 종류 칩] '그 외'·'기타'·검색칸이 없고, 처음에는 아무것도 골라져 있지 않음", !chips.some((c) => /기타|그 외/.test(c.name)) && chips.every((c) => c.on === "false") && (await page.locator('[data-ask-card] input:not([type="hidden"]):not([name="website"])').count()) === 0 && !/기타|그 외|업종/.test(await page.innerText("[data-ask-card]")));
  check("[음식 종류 칩] 휴대폰에서 누르기 쉬운 크기 (높이 44px 이상, 글자 16px 이상)", chips.every((c) => c.h >= 44 && c.font >= 16), `높이 ${Math.min(...chips.map((c) => c.h))}px / 글자 ${Math.min(...chips.map((c) => c.font))}px`);
  check("[카드 앞면] 음식 종류·동네만 고르면 됨: 카드와 'AI에게 물어보기' 버튼이 한 화면에 들어옴", ask.top >= 0 && ask.bottom <= ask.barTop && ask.cta === "AI에게 물어보기" && (await page.locator("[data-ask-card] select").count()) === 3, `카드 ${ask.top}~${ask.bottom}px / 고정 버튼 ${ask.barTop}px`);
  await page.click('[data-ask-card] [data-food="food-chicken"]');
  check("[음식 종류 칩] 누르면 그 종류 하나만 골라짐", (await page.$$eval('[data-ask-card] [data-food][aria-checked="true"]', (bs) => bs.map((b) => b.textContent.trim()).join())) === "치킨" && (await page.inputValue('[data-ask-card] input[name="categoryKey"]')) === "food-chicken");
  await shotView(page, "40-food-chips", { top: false });
  await design(page, "카드 앞면(음식 종류·동네)");
  await shotView(page, "08-ask-card", { top: false });
  await page.click("[data-ask-back]");
  check("[카드 앞면] '이름 바꾸기'를 누르면 이름 입력칸으로 돌아감 (적어 둔 이름 유지)", (await page.locator("[data-ask-card]").count()) === 0 && (await page.inputValue('#find input[name="name"]')) === "입력해 둔 이름");
  await page.goto(BASE + `/dangol?dong=${DONG.청담동}`);
  check("[주소] 예전 주소 /dangol 은 메인으로 보냄 (고른 동은 유지)", new URL(page.url()).pathname === "/" && new URL(page.url()).searchParams.get("dong") === DONG.청담동, page.url().replace(BASE, ""));
  check("[호출] 화면을 보는 것만으로는 GenRank 를 호출하지 않음 (빈 상태 화면들)", (await calls()) === before, `호출 ${(await calls()) - before}건`);

  // ════ 1. 아는 집 (순위 목록에 있는 이름: 호출 0건) ════
  before = await calls();
  check("[아는 집] 조회하면 그 자리에서 결과 카드가 나옴", (await lookup(page, { name: "모의 밥상", dong: "역삼1동", watchFlip: true })) === "saved");
  await shotView(page, "09-result-known", { top: false, wait: 1100 });
  let r = await result(page);
  const knownId = r.id;
  check("[결과 카드] 카드가 뒤집히듯 나옴: 앞면이 넘어가고 뒷면이 넘어옴 (다른 화면으로 가지 않음)", r.path === "/" && r.flip.join(">") === "out>in" && r.flipIn === "flip-in", `${r.flip.join(" → ")} / ${r.flipIn} / ${r.path}`);
  check("[아는 집] 'AI도 인정한 단골집' + 순위(GenRank 카테고리 이름으로) + 음식 말투 한줄평", r.status === "known" && r.title === "AI도 인정한 단골집" && r.headline === "AI도 인정한 한식집이에요." && r.brag === "줄 서기 전에 가세요." && r.review === "AI도 인정한 한식집이에요. 줄 서기 전에 가세요." && r.rank === "한식당 전국 2위" && r.gem === null, `${r.title} / ${r.rank} / ${r.review}`);
  check("[아는 집] 한줄평은 '저희가 붙인 풀이'라고 밝히고, AI가 한 말처럼 쓰지 않음", /한줄평은 GenRank 순위와 횟수를 보고 저희가 붙인 풀이예요\. AI가 직접 한 말이 아니에요\./.test(r.cardText) && !/로 알고 있어요|라고 (말|소개|설명)/.test(r.cardText));
  check("[아는 집] 출처 GenRank.com · 기준 주차 · 전국 기준 표기", /출처: GenRank\.com/.test(r.cardText) && /기준 주차 2026-12-13/.test(r.cardText) && /전국 기준/.test(r.cardText));
  check("[아는 집] 순위 목록의 이름이면 GenRank 호출 0건", (await calls()) === before);
  check("[첫 등록 배지] 그 동에 처음 찍힌 단골집: '역삼1동 첫 단골 등록'", r.badge === "역삼1동 첫 단골 등록", r.badge || "배지 없음");
  check("[지도] 내 단골집의 동에 점이 찍히고 물결이 퍼짐 ('내 단골집이 지도에 떴어요')", r.map === GANGNAM && r.dot === DONG.역삼1동 && r.mine === DONG.역삼1동 && r.dotAnim === "dot-stamp" && r.ripples.length === 3 && r.ripples.every((x) => x === "ripple-out") && r.dotLabel === "역삼1동" && r.mapTitle === "내 단골집이 지도에 떴어요", `점 ${r.dot} / ${r.dotAnim} / 물결 ${r.ripples.join(",")}`);
  check("[지도] 점은 동 단위 표시라고 밝히고, 그 밖에 핀처럼 보이는 것은 없음", r.strayCircles === 0 && /점은 역삼1동에 찍혔다는 동 단위 표시예요\. 가게의 정확한 위치가 아니에요\./.test(r.note || ""), r.note || "");
  check("[공유] '지도에 떴어요' 공유 버튼", r.shareCta === "지도에 떴어요 · 자랑하기", r.shareCta || "");
  check("[조회 횟수] 처음 찍으면 1번", r.lookups === 1 && !r.again);
  await page.waitForFunction(() => [...document.querySelectorAll('[data-feed="list"] [data-feed-name]')].some((e) => e.textContent.trim() === "모의밥상"), null, { timeout: 10000 }).catch(() => {});
  check("[결과 카드] 조회 직후 아래 피드·동네 지도가 새로 그려짐 (새로고침 없이)", (await page.locator('[data-feed="list"] [data-feed-name]').allInnerTexts()).includes("모의밥상") && (await page.getAttribute("[data-main-map]", "data-main-map")) === GANGNAM && new URL(page.url()).pathname === "/");
  const memory = await page.evaluate(() => ({ keys: Object.keys(localStorage).filter((k) => !/^__next|nextjs/i.test(k)), last: localStorage.getItem("dangol:last-region") }));
  check("[기억] 마지막으로 고른 동네는 이 기기에만 기억 (지역 코드뿐, 가게 이름 없음)", memory.keys.join(",") === "dangol:last-region" && memory.last === JSON.stringify({ sido: "11", sgg: GANGNAM, dong: DONG.역삼1동 }), `${memory.keys.join(",")} = ${memory.last}`);
  await design(page, "조회 결과(아는 집)");
  await page.click("[data-share-cta]");
  await page.waitForFunction(() => { const i = document.querySelector("#share img"); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 20000 });
  check("[공유] 버튼을 누르면 내 단골집 카드 + 카카오톡·인스타 공유 + 이미지 저장", (await page.$$eval("#share [data-share]", (bs) => bs.map((b) => b.getAttribute("data-share")).join(","))) === "kakao,instagram,save" && /자랑하기/.test(await page.innerText("#share")));
  await design(page, "조회 결과 + 공유 카드");
  await shot(page, "10-result-known-full", "#find");
  const card = await png(page, `/dangol/shop/${knownId}/card`);
  const cardWide = await png(page, `/dangol/shop/${knownId}/card?wide=1`);
  check("[공유 카드 1] 내 단골집 카드: PNG (정사각형 + 링크 미리보기용 가로형)", card.status === 200 && /image\/png/.test(card.type) && card.size > 20000 && cardWide.status === 200 && cardWide.size > 10000, `${card.status} ${card.size}B / 가로형 ${cardWide.status} ${cardWide.size}B`);
  save("card-shop-known.png", card.body);
  const row1 = await prisma.dangolShop.findUnique({ where: { id: knownId } });
  check("[저장] 순위 목록의 표기대로 저장(띄어쓰기만 다른 이름은 같은 가게)", row1.name === "모의밥상" && row1.regionCode === DONG.역삼1동 && row1.categoryKey === "food-korean" && row1.lookups === 1 && row1.firstInDong === true);
  await page.click("[data-result-again]");
  await page.waitForSelector('[data-hero-map="nation"]');
  check("[결과 카드] '다른 단골집도 찍기' → 다시 이름 입력칸 하나 (비어 있음)", (await page.inputValue('#find input[name="name"]')) === "" && (await page.locator("[data-result-card]").count()) === 0 && (await page.locator("#find select").count()) === 0);
  await enterName(page, "기억 확인");
  await page.waitForFunction((code) => document.querySelector('select[name="dong"]')?.value === code, DONG.역삼1동, { timeout: 8000 }).catch(() => {});
  check("[기억] 다음에 찍을 때 지난번 동네가 미리 골라져 있음", (await page.inputValue('select[name="dong"]')) === DONG.역삼1동 && (await page.inputValue('select[aria-label="시/군/구"]')) === GANGNAM);

  let dt = await detail(page, knownId);
  check("[단골집 상세] 가게 이름·음식 종류·지역·AI 인식 상태·단골 수·한줄평·공유 버튼", dt.httpStatus === 200 && /모의밥상/.test(dt.h1 || "") && /가게 이름\s*모의밥상/.test(dt.info) && /음식 종류\s*한식/.test(dt.info) && /지역\s*서울 강남구 역삼1동/.test(dt.info) && /AI 인식\s*AI가 아는 집\s*한식당 전국 2위/.test(dt.info) && /단골 수\s*1번 찍혔어요/.test(dt.info) && dt.ai === "AI가 아는 집" && dt.lookups === 1 && dt.review === "AI도 인정한 한식집이에요. 줄 서기 전에 가세요." && dt.share === "kakao,instagram,save", dt.info);
  check("[단골집 상세] 지도에 점(동 단위 표시) + 동네 페이지로 가는 길", dt.dot === DONG.역삼1동 && /점: 내 단골집이 찍힌 역삼1동 \(동 단위 표시\)/.test(dt.legendMine || "") && dt.town === `/dangol/map?r=${GANGNAM}&d=${DONG.역삼1동}`, `${dt.legendMine} / ${dt.town}`);
  check("[단골집 상세] 사장님 링크 없음 + 검색에 걸리지 않게 함(noindex) + 출처 표기", dt.owner === 0 && !OWNER_WORDS.test(dt.text) && /noindex/.test(dt.robots) && /출처: GenRank\.com/.test(dt.text) && /기준 주차 2026-12-13/.test(dt.text));
  await design(page, "단골집 상세(아는 집)");
  await shot(page, "26-detail-known");

  // ════ 2. 모르는 집 (가게 이름 검색 1회) ════
  before = await calls();
  check("[모르는 집] 저장되고 결과 카드가 나옴", (await lookup(page, { name: "달빛밥집", dong: "청담동" })) === "saved");
  await shotView(page, "11-result-unknown", { top: false, wait: 1100 });
  r = await result(page);
  const unknownId = r.id;
  check("[모르는 집] 'AI는 이 한식집을 아직 몰라요. 동네 사람들만 아는 집이에요.' + 보석 배지 (자랑하는 말투)", r.status === "unknown" && r.headline === "AI는 이 한식집을 아직 몰라요." && r.brag === "동네 사람들만 아는 집이에요." && r.title === "나만 아는 단골집" && r.gem === "나만 아는 보석", `${r.title} / ${r.headline} ${r.brag} / 배지 ${r.gem}`);
  check("[모르는 집] 순위를 지어내지 않음", r.rank === null && !/\d+위/.test(r.cardText));
  check("[모르는 집] 첫 등록 배지 '청담동 첫 단골 등록' + 지도에 점 (그 동에 예전 미용실 자료가 있어도 음식점으로는 처음)", r.badge === "청담동 첫 단골 등록" && r.dot === DONG.청담동 && r.strayCircles === 0, `${r.badge} / 점 ${r.dot}`);
  check("[호출] 순위 목록에 없는 이름은 가게 이름 검색 1회만", (await calls()) - before === 1, `호출 ${(await calls()) - before}건`);
  check("[결과] 사장님용 입구가 없음", r.owner === 0 && !OWNER_WORDS.test(r.text), `입구 ${r.owner}개`);
  await design(page, "조회 결과(모르는 집)");
  await shot(page, "12-result-unknown-full", "#find");
  save("card-shop-unknown.png", (await png(page, `/dangol/shop/${unknownId}/card`)).body);
  dt = await detail(page, unknownId);
  check("[단골집 상세] 모르는 집: 보석 배지 + 첫 등록 배지 + 'AI가 아직 모르는 집'", dt.status === "unknown" && dt.gem === "나만 아는 보석" && dt.badge === "청담동 첫 단골 등록" && dt.ai === "AI가 아직 모르는 집" && !/\d+위/.test(dt.info), `${dt.gem} / ${dt.badge} / ${dt.ai}`);
  await design(page, "단골집 상세(모르는 집)");
  await shot(page, "27-detail-unknown");

  // 5곳 미만: 랭킹 대신 "지금 막 등록된 단골집"
  await page.goto(BASE + "/");
  await page.waitForLoadState("networkidle");
  const freshMain = await page.evaluate(() => ({
    fresh: document.querySelector('[data-people="feed"]')?.getAttribute("data-fresh"), title: document.querySelector("#feed-title")?.textContent.trim(),
    ranking: document.querySelector("[data-ranking]")?.getAttribute("data-ranking"), note: document.querySelector("[data-ranking-note]")?.textContent.trim() ?? "",
    feed: [...document.querySelectorAll('[data-feed="list"] li:not([data-copy]) [data-feed-name]')].map((e) => e.textContent.trim()), flow: document.querySelector('[data-feed="list"]')?.getAttribute("data-feed-flow"),
    ranked: document.querySelectorAll("[data-ranking] [data-shop-list]").length,
    map: document.querySelector("[data-main-map]")?.getAttribute("data-main-map"), mapNote: document.querySelector("[data-main-map-note]")?.textContent.trim(), panel: document.querySelector("#map [data-dong-panel]")?.getAttribute("data-dong-panel"),
    caption: document.querySelector("[data-hero-caption]")?.textContent.trim(), pulse: [...document.querySelectorAll("[data-hero-map] [data-map-pulse]")].map((g) => g.getAttribute("data-map-pulse")).join(","),
  }));
  check("[랭킹] 5곳 미만이면 랭킹 대신 '지금 막 등록된 단골집'을 보여 줌 (순위는 매기지 않음)", freshMain.fresh === "1" && freshMain.title === "지금 막 등록된 단골집" && freshMain.ranking === "fresh" && freshMain.ranked === 0 && /아직 2곳이라 순위는 매기지 않았어요/.test(freshMain.note) && freshMain.feed.join(",") === "달빛밥집,모의밥상" && freshMain.flow === "0", `${freshMain.title} / ${freshMain.feed.join(", ")} / ${freshMain.note}`);
  check("[동네별 지도] 단골집이 찍히면 가장 많이 찍힌 동네(서울 강남구)를 동 타일로 보여 줌", freshMain.map === GANGNAM && /지금 가장 많이 찍힌 동네 · 서울 강남구/.test(freshMain.mapNote || "") && [DONG.역삼1동, DONG.청담동].includes(freshMain.panel), `${freshMain.mapNote} / 고른 동 ${freshMain.panel}`);
  check("[첫 화면 지도] 찍힌 수를 그대로 적고, 방금 찍힌 시·도(서울)에 물결", freshMain.caption === "지금까지 2곳 · 2개 동에 찍혔어요" && freshMain.pulse === "11", `${freshMain.caption} / 물결 ${freshMain.pulse}`);
  await page.goto(BASE + "/dangol/people");
  body = await text(page);
  check("[랭킹] 다른 사람들 화면도 같은 규칙: '지금 막 등록된 단골집' 2곳, 순위 번호 없음", (await page.getAttribute("[data-ranking]", "data-ranking")) === "fresh" && /지금 막 등록된 단골집/.test(body) && (await page.locator('[data-feed="list"] li').count()) === 2 && (await page.locator("[data-compare]").count()) === 0);

  // ════ 3. 중복 방지 ════
  before = await calls();
  await lookup(page, { name: "달빛밥집", dong: "청담동" });
  r = await result(page);
  check("[중복 방지] 같은 기기가 24시간 안에 다시 조회하면 횟수가 오르지 않음 (그렇다고 안내)", r.id === unknownId && r.lookups === 1 && r.again && /하루 안에 같은 집을 다시 찍으면 횟수는 그대로예요/.test(r.cardText), `${r.lookups}번`);
  check("[호출] 다시 조회해도 캐시를 써서 호출 0건", (await calls()) === before);
  const b = await device(browser); // 기기 B
  await lookup(b.page, { name: "달빛 밥집", dong: "청담동" });
  r = await result(b.page);
  check("[횟수 쌓임] 다른 기기가 같은 가게를 조회하면 +1 (호출은 캐시로 0건)", r.id === unknownId && r.lookups === 2 && !r.again && (await calls()) === before, `${r.lookups}번`);
  check("[첫 등록 배지] 같은 가게를 다른 사람이 찍어도 배지는 그대로", r.badge === "청담동 첫 단골 등록");
  // 같은 동의 두 번째 가게에는 배지가 없다
  await lookup(b.page, { name: "우리동네통닭", cat: "치킨", dong: "청담동" });
  r = await result(b.page);
  check("[첫 등록 배지] 그 동의 두 번째 단골집에는 배지 없음 (보석 배지는 있음)", r.badge === null && r.status === "unknown" && r.gem === "나만 아는 보석");
  const chickenId = r.id;
  check("[한줄평] 치킨집: 'AI는 이 치킨집을 아직 몰라요. 동네 사람들만 아는 집이에요.'", r.review === "AI는 이 치킨집을 아직 몰라요. 동네 사람들만 아는 집이에요." && r.headline === "AI는 이 치킨집을 아직 몰라요." && r.brag === "동네 사람들만 아는 집이에요.", r.review || "");
  check("[매핑] 치킨은 맞는 GenRank 카테고리가 없음: 순위 없이 단골 정보만 (순위를 지어내지 않음)", r.rank === null && !/\d+위|상위 \d+곳/.test(r.cardText) && (await prisma.dangolShop.findUnique({ where: { id: chickenId } })).rank === null && (await prisma.dangolShop.findUnique({ where: { id: chickenId } })).categoryKey === "food-chicken");
  dt = await detail(b.page, chickenId);
  check("[매핑] 치킨집 상세: '치킨은 AI 전국 순위 자료가 아직 없어요'라고 밝히고, 순위 숫자는 어디에도 없음", /음식 종류\s*치킨/.test(dt.info) && /치킨은 AI 전국 순위 자료가 아직 없어요\. 그래서 순위 없이, AI가 아는 집인지만 알려 드려요\./.test(dt.facts || "") && dt.rank === null && !/\d+위/.test(dt.info) && !/\d+위/.test(dt.facts || ""), dt.facts || "");
  await shot(b.page, "30-detail-chicken-unknown");

  // 저장 구조: 누가 조회했는지는 남지 않는다
  const cols = await prisma.$queryRaw`select table_name, column_name from information_schema.columns where table_name in ('dangol_shops','dangol_guards') order by 1, ordinal_position`;
  const shopCols = cols.filter((c) => c.table_name === "dangol_shops").map((c) => c.column_name);
  const guardCols = cols.filter((c) => c.table_name === "dangol_guards").map((c) => c.column_name);
  check("[저장 구조] 단골집 표에는 가게 이름·음식 종류·동·AI 상태·조회 횟수만 (연락처·IP·기기 값 없음)", shopCols.length > 0 && !shopCols.some((c) => /ip|device|token|user|contact|phone|email|cookie|agent/i.test(c)), shopCols.join(", "));
  const tokens = [...(await a.ctx.cookies()), ...(await b.ctx.cookies())].filter((c) => c.name === "gr_dev");
  const guards = await prisma.dangolGuard.findMany();
  check("[저장 구조] 기기 값은 쿠키(httpOnly)에만 있고, 서버에는 되돌릴 수 없는 해시만 남음", tokens.length === 2 && tokens.every((c) => c.httpOnly) && guardCols.join(",") === "key,count,expires_at" && guards.length > 0 && guards.every((g) => /^[vr]:[A-Za-z0-9_-]{20,}$/.test(g.key) && !tokens.some((c) => g.key.includes(c.value))), `${guards.length}행 · ${guardCols.join(", ")}`);
  check("[저장 구조] 중복 확인 기록은 24시간 뒤 만료", guards.filter((g) => g.key.startsWith("v:")).every((g) => { const h = (g.expiresAt.getTime() - Date.now()) / 3600e3; return h > 23 && h <= 24.1; }));

  // ════ 4. 헷갈리는 집 ════
  before = await calls();
  check("[헷갈리는 집] 이름이 비슷한 가게가 있으면 저장하지 않고 후보를 보여 줌", (await lookup(page, { name: "가상한식", dong: "대치1동" })) === "candidates");
  const cands = await page.$$eval("[data-pick]", (els) => els.map((e) => e.innerText.replace(/\s+/g, " ").trim()));
  check("[헷갈리는 집] '혹시 이 가게인가요?' + 후보(이름·GenRank 카테고리·전국 순위) + '이 중에 없어요'", /혹시 이 가게인가요\?/.test(await page.innerText("[data-dangol-candidates]")) && cands.some((c) => /가상한식 본점/.test(c) && /한식당 · 전국 1위/.test(c)) && cands.some((c) => /이 중에 없어요/.test(c)), cands.join(" | "));
  check("[헷갈리는 집] 고르기 전에는 저장하지 않음", (await prisma.dangolShop.count({ where: { ...FOOD_ROWS, regionCode: DONG.대치1동 } })) === 0);
  await design(page, "헷갈리는 집 후보");
  await shotView(page, "13-candidates", { top: false, wait: 700 });
  await page.click('[data-pick^="ent:"]');
  await page.waitForSelector("[data-result-card]", { timeout: 20000 });
  r = await result(page);
  check("[헷갈리는 집] 후보를 고르면 그 가게로 저장 (아는 집 · 전국 1위)", r.status === "known" && r.rank === "한식당 전국 1위" && /가상한식 본점/.test(r.cardText) && r.badge === "대치1동 첫 단골 등록", `${r.rank} / ${r.badge}`);
  check("[호출] 후보를 보여 줄 때 검색 1회, 고를 때는 0건", (await calls()) - before === 1, `호출 ${(await calls()) - before}건`);
  await lookup(b.page, { name: "가상한식", dong: "대치1동" });
  await b.page.click('[data-pick="none"]');
  await b.page.waitForSelector("[data-result-card]", { timeout: 20000 });
  r = await result(b.page);
  check("[헷갈리는 집] '이 중에 없어요'를 고르면 입력한 이름 그대로, 모르는 집으로 저장", r.status === "unknown" && r.badge === null && (await prisma.dangolShop.count({ where: { ...FOOD_ROWS, regionCode: DONG.대치1동 } })) === 2);
  // 이름은 등록돼 있지만 순위 목록에는 없는 가게
  await lookup(b.page, { name: "골목밥집", dong: "역삼2동" });
  r = await result(b.page);
  const alleyId = r.id;
  dt = await detail(b.page, alleyId);
  check("[아는 집] 순위에는 없지만 이름은 아는 집: 순위를 지어내지 않고 받은 횟수만 보여 줌", r.status === "known" && r.title === "아는 사람은 아는 집" && r.review === "AI도 이름은 아는 한식집이에요. 더 유명해지기 전에 가 보세요." && r.rank === "한식당 상위 5곳 안에는 아직 없어요" && r.gem === null && /10번 중 3번/.test(dt.facts || "") && /질문은 6개/.test(dt.facts || ""), `${r.title} / ${r.review} / ${r.rank} / ${dt.facts}`);

  // ════ 5. 장난·조작 방지 ════
  before = await calls();
  const shopsBefore = await prisma.dangolShop.count();
  const c = await device(browser);
  const blocked = [];
  for (const name of ["씨발식당", "대출 문의 환영", "밥집 010-1234-5678", "ㅋㅋㅋㅋ"]) blocked.push([await enterName(c.page, name), await c.page.locator("[data-dangol-error]").innerText().catch(() => "")]);
  check("[방지] 욕설·광고 문구가 든 이름은 첫 화면에서 바로 막고 안내", blocked.slice(0, 2).every(([k, m]) => k === "error" && /욕설이나 광고 문구가 들어간 이름은 단골집으로 올릴 수 없어요/.test(m)), blocked[0][1]);
  check("[방지] 연락처·장난 입력도 받지 않음 (저장 0건, 호출 0건)", blocked.slice(2).every(([k]) => k === "error") && (await prisma.dangolShop.count()) === shopsBefore && (await calls()) === before, blocked.slice(2).map((x) => x[1]).join(" / "));
  await shotView(c.page, "14-name-blocked");
  // 화면의 확인을 건너뛰고 보내도 서버가 같은 기준으로 막는다
  await enterName(c.page, "별빛국밥");
  await fillAsk(c.page, { dong: "세곡동" });
  await sleep(1700);
  await c.page.evaluate(() => { document.querySelector('[data-ask-card] input[name="name"]').value = "씨발식당"; });
  await c.page.click('[data-find-cta="ask"]');
  const forced = await outcome(c.page);
  check("[방지] 화면을 건너뛰고 보내도 서버가 같은 기준으로 막음 (저장 0건, 호출 0건)", forced === "error" && /욕설이나 광고 문구가 들어간 이름/.test(await c.page.innerText("[data-ask-card] [data-dangol-error]")) && (await prisma.dangolShop.count()) === shopsBefore && (await calls()) === before);

  // ════ 5-2. 음식점이 아닌 가게는 등록되지 않는다 ════
  before = await calls();
  const e = await device(browser); // 기기 E
  const nonfood = [];
  for (const name of ["별빛미용실", "준오헤어 강남점", "튼튼치과", "모두의 학원", "클릭PC방"]) nonfood.push([name, await enterName(e.page, name), (await e.page.locator("[data-dangol-error]").innerText().catch(() => "")).trim()]);
  check("[음식점만] 이름만 봐도 음식점이 아닌 가게(미용실·치과·학원·PC방)는 첫 화면에서 바로 막고 이유를 알려 줌", nonfood.every(([, k, m]) => k === "error" && m === FOOD_ONLY), nonfood.map(([n, k]) => `${n}: ${k}`).join(" / "));
  await shotView(e.page, "31-nonfood-name-blocked");
  const foodNames = [];
  for (const name of ["학원앞분식", "약국포차"]) foodNames.push(await enterName(e.page, name));
  check("[음식점만] 음식점 이름은 막지 않음 ('학원앞분식', '약국포차')", foodNames.every((k) => k === "ask"), foodNames.join(", "));
  // 화면의 확인을 건너뛰고 보내도 서버가 같은 기준으로 막는다: 이름
  await enterName(e.page, "별빛국밥");
  await fillAsk(e.page, { dong: "세곡동" });
  await sleep(1700);
  await e.page.evaluate(() => { document.querySelector('[data-ask-card] input[name="name"]').value = "별빛미용실"; });
  await e.page.click('[data-find-cta="ask"]');
  const forcedName = [await outcome(e.page), (await e.page.innerText("[data-ask-card] [data-dangol-error]")).trim()];
  // … 음식 종류 값(10가지에 없는 값, 예전 카테고리 값)
  const forcedCat = [];
  for (const value of ["services-beauty-hair", "food-etc", ""]) {
    await enterName(e.page, "별빛국밥");
    await fillAsk(e.page, { dong: "세곡동" });
    await sleep(1700);
    await e.page.evaluate((v) => { document.querySelector('[data-ask-card] input[name="categoryKey"]').value = v; }, value);
    await e.page.click('[data-find-cta="ask"]');
    forcedCat.push([await outcome(e.page), (await e.page.innerText("[data-ask-card] [data-dangol-error]")).trim()]);
  }
  check("[음식점만] 화면을 건너뛰고 음식점이 아닌 이름을 보내도 서버가 막음", forcedName[0] === "error" && forcedName[1] === FOOD_ONLY, forcedName[1]);
  check("[음식점만] 음식 10가지에 없는 카테고리 값(예전 미용실 값·없는 값·빈 값)은 서버가 받지 않음", forcedCat.every(([k, m]) => k === "error" && m === "음식 종류를 골라 주세요."), forcedCat.map((x) => x[1]).join(" / "));
  check("[음식점만] 여기까지 저장 0건, GenRank 호출 0건", (await prisma.dangolShop.count()) === shopsBefore && (await calls()) === before, `호출 ${(await calls()) - before}건`);
  // 이름은 평범하지만 GenRank 자료에 미용실로 올라 있는 가게
  const salon = await lookup(e.page, { name: "모의살롱", cat: "한식", dong: "세곡동" });
  const salonMsg = (await e.page.locator("[data-ask-card] [data-dangol-error]").innerText().catch(() => "")).trim();
  check("[음식점만] GenRank 자료에 미용실로 올라 있는 가게는 음식 종류를 골라 보내도 등록되지 않음 (검색 1회, 저장 0건)", salon === "error" && salonMsg === `‘모의살롱’은 AI 자료에 ‘미용실’로 올라 있어요. ${FOOD_ONLY}` && (await calls()) - before === 1 && (await prisma.dangolShop.count()) === shopsBefore, salonMsg);
  await design(e.page, "음식점이 아닌 가게 안내");
  await shotView(e.page, "32-nonfood-entity-blocked", { top: false, wait: 500 });

  // ════ 6. 호출을 못 하는 날에도 등록은 된다 ════
  await mockMode("429");
  before = await calls();
  await lookup(c.page, { name: "구름밥집", dong: "세곡동" });
  r = await result(c.page);
  check("[429] 재시도 없이 1회만 시도하고, '확인 전'으로 저장", (await calls()) - before === 1 && r.status === "unchecked" && r.title === "아직 확인 전인 단골집" && /AI가 자주 추천하는 한식당 상위 5곳에는 없어요/.test(r.headline || "") && r.badge === "세곡동 첫 단골 등록", `호출 ${(await calls()) - before}건 / ${r.headline}`);
  check("[429] 모른다고 단정하지 않음 (보석 배지도 붙이지 않음)", !/아직 몰라요/.test(r.headline || "") && /동네 사람들만 아는 집일지도 몰라요/.test(r.brag || "") && r.gem === null);
  await mockMode("ok");
  const usedFav = await prisma.apiCallLog.count({ where: { purpose: { startsWith: "fav:" } } });
  await prisma.apiCallLog.createMany({ data: Array.from({ length: Math.max(0, FAV_BUDGET - usedFav) }, () => ({ provider: "genrank", endpoint: "e2e", purpose: "fav:e2e-fill", status: 200 })) });
  before = await calls();
  await lookup(c.page, { name: "노을식당", dong: "세곡동" });
  r = await result(c.page);
  check(`[예산] 단골집 조회 몫(하루 ${FAV_BUDGET}건)을 다 쓰면 호출 0건, 순위 자료로만 확인`, (await calls()) === before && r.status === "unchecked", `오늘 단골집 조회 호출 ${usedFav}건 사용 후 소진`);
  await lookup(c.page, { name: "테스트국밥", dong: "세곡동" });
  r = await result(c.page);
  check("[예산] 몫을 다 써도 순위 목록에 있는 가게는 아는 집으로 확인 (호출 0건)", (await calls()) === before && r.status === "known" && r.rank === "한식당 전국 3위");
  await prisma.apiCallLog.deleteMany({ where: { purpose: "fav:e2e-fill" } });

  // 연속 등록 제한: 기기 C 는 지금까지 3곳을 찍었다(막힌 이름은 세지 않는다)
  const burst = [];
  for (const name of ["샘플한정식", "예시식당", "가상한식 본점", "모의밥상"]) {
    const k = await lookup(c.page, { name, dong: "세곡동" });
    burst.push(k === "error" ? await c.page.locator("[data-dangol-error]").innerText() : k);
  }
  check("[방지] 같은 기기에서 짧은 시간에 연속 등록하면 잠시 막음 (10분에 5곳까지)", burst[0] === "saved" && burst[1] === "saved" && /짧은 시간에 여러 곳을 찍으셨어요/.test(burst[2]) && /짧은 시간에 여러 곳을 찍으셨어요/.test(burst[3]), burst.join(" | "));
  check("[방지] 막힌 등록은 저장되지 않음", (await prisma.dangolShop.count({ where: { ...FOOD_ROWS, regionCode: DONG.세곡동 } })) === 5, `세곡동 ${await prisma.dangolShop.count({ where: { regionCode: DONG.세곡동 } })}곳`);
  check("[방지] 다른 기기는 계속 찍을 수 있음", (await lookup(b.page, { name: "샘플한정식", dong: "역삼2동" })) === "saved");
  // ════ 6-2. GenRank 카테고리와 맞춘 순위: 맞는 카테고리가 없으면 순위 없이, 더 넓은 분류면 그렇다고 밝힌다 ════
  before = await calls();
  await lookup(e.page, { name: "가상치킨", cat: "치킨", dong: "대치1동" });
  r = await result(e.page);
  const friedId = r.id;
  check("[매핑] 치킨(맞는 GenRank 카테고리 없음)인데 AI가 이름은 아는 집: 'AI도 이름은 아는 치킨집이에요.' + 순위 줄 없음 (검색 1회)", r.status === "known" && r.title === "아는 사람은 아는 집" && r.review === "AI도 이름은 아는 치킨집이에요. 더 유명해지기 전에 가 보세요." && r.rank === null && !/\d+위|상위 \d+곳/.test(r.cardText) && (await calls()) - before === 1, `${r.review} / 순위 ${r.rank}`);
  check("[매핑] 순위가 없는 결과에는 '전국 기준 순위'라고 적지 않고, 출처 GenRank.com 은 그대로 적음", /출처: GenRank\.com/.test(r.cardText) && !/전국 기준 순위/.test(r.cardText));
  check("[매핑] 결과 카드에서 바로 왜 순위가 없는지 알려 줌: '치킨은 AI 전국 순위 자료가 아직 없어요. …'", r.basis === "치킨은 AI 전국 순위 자료가 아직 없어요. 그래서 순위 없이, AI가 아는 집인지만 알려 드려요.", r.basis || "(없음)");
  await shotView(e.page, "33-result-chicken-known", { top: false, wait: 1100 });
  save("card-shop-chicken.png", (await png(e.page, `/dangol/shop/${friedId}/card`)).body);
  before = await calls();
  await lookup(e.page, { name: "가상커피", cat: "카페·디저트", dong: "대치1동" });
  r = await result(e.page);
  check("[매핑] 카페·디저트 → GenRank '카페 및 베이커리': 'AI도 인정한 카페예요. 줄 서기 전에 가세요.' + '카페 및 베이커리 전국 1위' (호출 0건)", r.status === "known" && r.rank === "카페 및 베이커리 전국 1위" && r.review === "AI도 인정한 카페예요. 줄 서기 전에 가세요." && (await calls()) === before, `${r.review} / ${r.rank}`);
  check("[매핑] 바로 맞는 카테고리(카페)의 결과 카드에는 덧붙이는 말이 없음", r.basis === null, r.basis || "(없음)");
  await lookup(e.page, { name: "테스트국밥", cat: "국밥·해장", dong: "역삼2동" });
  r = await result(e.page);
  const gukbapId = r.id;
  check("[매핑] 국밥집 결과 카드에서 바로 '더 넓은 한식당 전국 순위'라고 밝힘", r.basis === "국밥·해장만 따로 모은 순위는 없어서, 더 넓은 ‘한식당’ 전국 순위로 보여 드려요.", r.basis || "(없음)");
  dt = await detail(e.page, gukbapId);
  check("[한줄평] 국밥집: 'AI도 인정한 국밥집이에요. 줄 서기 전에 가세요.'", r.review === "AI도 인정한 국밥집이에요. 줄 서기 전에 가세요." && r.title === "AI도 인정한 단골집", r.review || "");
  check("[매핑] 국밥·해장 → 더 넓은 GenRank '한식당': 순위는 '한식당 전국 3위'로 적고, 넓은 분류의 순위라고 밝힘 (호출 0건)", r.rank === "한식당 전국 3위" && /음식 종류\s*국밥·해장/.test(dt.info) && /AI 인식\s*AI가 아는 집\s*한식당 전국 3위/.test(dt.info) && /국밥·해장만 따로 모은 순위는 없어서, 더 넓은 ‘한식당’ 전국 순위로 보여 드려요\./.test(dt.facts || "") && (await calls()) === before, `${r.rank} / ${dt.facts}`);
  check("[매핑] 순위가 있는 화면에는 출처 GenRank.com · 기준 주차 · 전국 기준 표기", /출처: GenRank\.com/.test(dt.text) && /기준 주차 2026-12-13/.test(dt.text) && /전국 기준 순위/.test(dt.text));
  await design(e.page, "단골집 상세(국밥집)");
  await shot(e.page, "34-detail-gukbap");
  save("card-shop-gukbap.png", (await png(e.page, `/dangol/shop/${gukbapId}/card`)).body);
  save("card-shop-gukbap-wide.png", (await png(e.page, `/dangol/shop/${gukbapId}/card?wide=1`)).body);

  // 숨은 보석·랭킹을 가르기 위해, 다른 기기(D)가 '이름은 아는 집'과 '순위권 가게'를 한 번씩 더 찍는다
  const dv = await device(browser); // 기기 D
  before = await calls();
  const again1 = await lookup(dv.page, { name: "골목밥집", dong: "역삼2동" });
  const alley2 = (await result(dv.page)).lookups;
  const again3 = await lookup(dv.page, { name: "우리동네통닭", cat: "치킨", dong: "청담동" });
  const chicken2 = (await result(dv.page)).lookups;
  const again2 = await lookup(dv.page, { name: "모의밥상", dong: "역삼1동" });
  const known2 = (await result(dv.page)).lookups;
  check("[횟수 쌓임] 다른 기기가 찍으면 +1 (아는 집 · 모르는 치킨집 모두, 호출 0건)", again1 === "saved" && again2 === "saved" && again3 === "saved" && alley2 === 2 && known2 === 2 && chicken2 === 2 && (await calls()) === before, `골목밥집 ${alley2}번 / 모의밥상 ${known2}번 / 우리동네통닭 ${chicken2}번`);
  await sleep(1200); // 피드 맨 위가 방금 찍힌 '모의밥상'으로 고정되게 잠깐 쉰다

  // ════ 7. 메인 (자료 있음): 첫 화면 → 피드 → 동네별 지도 → 숨은 보석 → 단골 랭킹 ════
  before = await calls();
  const total = await prisma.dangolShop.count({ where: FOOD_ROWS });
  const byDongMain = Object.fromEntries((await prisma.dangolShop.groupBy({ by: ["regionCode"], where: FOOD_ROWS, _count: true })).map((g) => [g.regionCode, g._count]));
  await page.goto(BASE + "/");
  await page.waitForLoadState("networkidle");
  await page.mouse.move(5, 5);
  fs0 = await firstScreen(page);
  check("[첫 화면] 자료가 쌓여도 이름 입력칸 하나 + 조회 버튼 + 화면을 채운 지도", fs0.inputs === 1 && fs0.selects === 0 && fs0.name.bottom <= fs0.barTop && fs0.button.bottom <= fs0.height && fs0.map.bottom <= fs0.barTop && fs0.map.height >= 0.45 * fs0.height, `지도 ${fs0.map.top}~${fs0.map.bottom}px / 고정 버튼 ${fs0.barTop}px`);
  t = await tiles(page, "[data-hero-map]");
  const heroCircles = await page.evaluate(() => ({ all: document.querySelectorAll("[data-hero-map] svg circle").length, pulse: document.querySelectorAll("[data-hero-map] [data-map-pulse] circle").length, codes: [...document.querySelectorAll("[data-hero-map] [data-map-pulse]")].map((g) => g.getAttribute("data-map-pulse")).join(","), anim: getComputedStyle(document.querySelector("[data-hero-map] .map-pulse")).animationName }));
  check("[첫 화면 지도] 찍힌 수를 그대로: 서울 타일만 진하고, 방금 찍힌 시·도에만 물결", t["11"].count === total && t["11"].level === 4 && Object.entries(t).every(([k, v]) => k === "11" || v.count === 0) && (await page.innerText("[data-hero-caption]")).trim() === `지금까지 ${total}곳 · ${Object.keys(byDongMain).length}개 동에 찍혔어요` && heroCircles.codes === "11" && heroCircles.all === heroCircles.pulse && heroCircles.anim === "ripple-out", `${(await page.innerText("[data-hero-caption]")).trim()} / 물결 ${heroCircles.codes}`);
  const feedBox = await page.$eval('[data-feed="list"]', (el) => ({ flow: el.getAttribute("data-feed-flow"), height: Math.round(el.getBoundingClientRect().height), anim: getComputedStyle(el.querySelector(".ticker-track")).animationName, copies: el.querySelectorAll("li[data-copy]").length, y: el.querySelector(".ticker-track").getBoundingClientRect().top }));
  const feed = await page.$$eval('[data-feed="list"] li:not([data-copy])', (lis) => lis.map((li) => ({ line: li.querySelector("[data-feed-line]")?.textContent.trim(), name: li.querySelector("[data-feed-name]")?.textContent.trim(), ai: li.querySelector("[data-ai]")?.textContent.trim() })));
  await sleep(1500);
  const feedY2 = await page.$eval('[data-feed="list"] .ticker-track', (el) => el.getBoundingClientRect().top);
  check("[피드] 방금 찍힌 순서로, '방금 서울 강남구 역삼1동에서 단골집이 또 찍혔어요' + 가게 이름 + AI 인식 상태", feed.length === Math.min(12, total) && feed[0].name === "모의밥상" && feed[0].line === "방금 서울 강남구 역삼1동에서 단골집이 또 찍혔어요" && feed.every((f) => /AI가 아는 집|AI가 아직 모르는 집|아직 확인 전인 집/.test(f.ai || "")), `${feed[0]?.line} · ${feed[0]?.name} · ${feed[0]?.ai}`);
  check("[피드] 목록이 흘러감 (세 줄씩 보이고 위로 움직임, 끊김 없이 이어지게 한 벌 더)", feedBox.flow === "1" && feedBox.height === 252 && feedBox.anim === "ticker-up" && feedBox.copies === feed.length && feedY2 < feedBox.y - 2, `높이 ${feedBox.height}px / ${feedBox.anim} / ${Math.round(feedBox.y - feedY2)}px 이동`);
  check("[피드] 누가 찍었는지는 보이지 않음(지역·가게 이름·음식 종류·AI 상태만)", !/님|회원|아이디|\d{2,3}\.\d{1,3}\.\d{1,3}/.test(await page.innerText('[data-feed="list"]')) && (await page.innerText("#feed-title")) === "방금 찍힌 단골집" && /누가 찍었는지는 저장하지 않아요/.test(await page.innerText("#feed")));
  const mainRank = await rowsText(page, "#ranking [data-shop-list] li");
  check("[단골 랭킹] 전체 랭킹: 가장 많이 찍힌 순서로 5곳 (예전 미용실 자료는 9번 찍혔어도 없음)", (await page.getAttribute("[data-ranking]", "data-ranking")) === "rank" && mainRank.length === 5 && /^1 모의밥상 .*2 번 찍힘$/.test(mainRank[0]) && /^2 달빛밥집 .*2 번 찍힘$/.test(mainRank[1]) && /^3 우리동네통닭 .*2 번 찍힘$/.test(mainRank[2]) && /^4 골목밥집 .*2 번 찍힘$/.test(mainRank[3]) && !mainRank.some((x) => /옛날미용실/.test(x)), mainRank.slice(0, 4).join(" | "));
  check("[단골 랭킹] 단골 순위와 AI 순위를 나란히 비교 (AI 순위는 확인된 숫자만, GenRank 카테고리 이름과 함께)", (await page.locator("#ranking [data-compare]").count()) === 5 && /단골 1위 AI 한식당 전국 2위/.test(mainRank[0]) && /단골 2위 AI는 아직 몰라요/.test(mainRank[1]) && /단골 3위 AI는 아직 몰라요/.test(mainRank[2]) && /단골 4위 AI 순위 밖/.test(mainRank[3]) && /AI 순위는 GenRank의 카테고리별 전국 순위/.test(await page.innerText("#ranking")), mainRank.slice(0, 4).map((x) => x.match(/단골 \d위 .*?(?= \d+ 번)/)?.[0]).join(" | "));
  const mainDuels = await page.$$eval("[data-duel]", (ds) => ds.map((d) => ({ dangol: d.getAttribute("data-duel-dangol"), text: d.innerText.replace(/\s+/g, " ") })));
  check("[비교 카드] 메인: 한식 AI 1위 '가상한식 본점' vs 단골 1위 '모의밥상' (어느 GenRank 카테고리의 순위인지 적음)", mainDuels.length === 2 && mainDuels[0].dangol === "1" && /^한식 AI 순위는 GenRank ‘한식당’ 기준이에요\./.test(mainDuels[0].text) && /AI 1위 가상한식 본점 한식당 전국 1위/.test(mainDuels[0].text) && /단골 1위 모의밥상 2번 찍힘/.test(mainDuels[0].text) && /AI와 단골의 선택이 달라요/.test(mainDuels[0].text) && /출처: GenRank\.com/.test(mainDuels[0].text) && /^카페·디저트 AI 순위는 GenRank ‘카페 및 베이커리’ 기준이에요\./.test(mainDuels[1].text) && /AI도 단골도 같은 집을 골랐어요/.test(mainDuels[1].text), mainDuels.map((d) => d.text.slice(0, 80)).join(" | "));
  // ── 카테고리별 숨은 보석 ──
  let g = await tabsOf(page, "gems", "#gems");
  check("[숨은 보석] 카테고리별로 나눠 보여 줌: 탭은 음식 10가지, 보석이 있는 종류(한식·치킨)는 색 칩, 처음에는 보석이 있는 첫 종류", (await page.innerText("#gems-title")).trim() === "숨은 보석" && g.labels.join("|") === FOOD_NAMES.join("|") && g.has.join() === "food-korean,food-chicken" && g.current === "food-korean" && (await page.getAttribute("[data-gems]", "data-gems")) === "2", `색 칩: ${g.has.join(", ")}`);
  check("[숨은 보석] 한식: 'AI가 모르는 한식집 TOP 10' = AI가 이름을 모르는데 2번 이상 찍힌 집만 (이름은 아는 집·순위권 가게·1번 찍힌 집은 빠짐)", (await page.innerText("#gem-title")).trim() === "AI가 모르는 한식집 TOP 10" && g.rows.length === 1 && /달빛밥집/.test(g.rows[0]) && /AI가 아직 모르는 집/.test(g.rows[0]) && !/골목밥집|모의밥상|가상한식|\d+위/.test(g.rows.join(" ")) && /AI는 아직 이름을 모르는데, 단골들이 2번 이상 찍은 집이에요/.test(await page.innerText("#gems")), g.rows.join(" | "));
  g = await pickTab(page, "gems", "food-chicken", "#gems");
  check("[숨은 보석] 치킨 탭: 'AI가 모르는 치킨집 TOP 10'", (await page.innerText("#gem-title")).trim() === "AI가 모르는 치킨집 TOP 10" && g.selected.join() === "food-chicken" && g.rows.length === 1 && /^우리동네통닭 치킨 · 서울 강남구 청담동 AI가 아직 모르는 집 2 번 찍힘$/.test(g.rows[0]) && !/가상치킨/.test(g.panel), g.rows.join(" | "));
  await design(page, "메인(숨은 보석 · 치킨 탭)");
  await shot(page, "41-gems-chicken", "#gems");
  g = await pickTab(page, "gems", "food-cafe", "#gems");
  check("[숨은 보석] 보석이 없는 종류는 비어 있다고 안내 (가짜 항목 없음)", (await page.innerText("#gem-title")).trim() === "AI가 모르는 카페 TOP 10" && g.rows.length === 0 && /아직 여기에 오른 카페가 없어요\. AI가 모르는 카페가 2번 이상 찍히면 올라와요\./.test(g.panel), g.panel);
  // ── 단골 랭킹: 전체 랭킹과 카테고리별 랭킹을 탭으로 ──
  let k = await tabsOf(page, "ranking", "#ranking");
  check("[랭킹 탭] '전체' + 음식 10가지. 처음에는 전체 랭킹, 단골집이 찍힌 종류는 색 칩", k.labels.join("|") === ["전체", ...FOOD_NAMES].join("|") && k.current === "all" && /전체 단골 랭킹/.test(k.panel) && k.rows.length === 5 && k.has.join() === "all,food-korean,food-chicken,food-cafe,food-gukbap" && k.wraps, `색 칩: ${k.has.join(", ")}`);
  check("[랭킹 탭] AI 순위 숫자가 적힌 랭킹 아래에는 출처 GenRank.com · 기준 주차 · 전국 기준 표기", /출처: GenRank\.com · 기준 주차 2026-12-13 주 · 전국 기준 순위/.test(k.panel), k.panel.slice(-80));
  k = await pickTab(page, "ranking", "food-chicken", "#ranking");
  check("[랭킹 탭] 순위 숫자가 없는 치킨 랭킹에는 '전국 기준 순위' 표기를 두지 않음", !/전국 기준 순위|기준 주차/.test(k.panel));
  check("[랭킹 탭] 치킨: 치킨집끼리의 단골 순위. 순위 자료가 없는 카테고리라 AI 순위 숫자도 '순위 밖'도 적지 않음", /^치킨 단골 랭킹/.test(k.panel) && k.selected.join() === "food-chicken" && k.rows.length === 2 && /^1 우리동네통닭 치킨 · 서울 강남구 청담동 단골 1위 AI는 아직 몰라요 2 번 찍힘$/.test(k.rows[0]) && /^2 가상치킨 치킨 · 서울 강남구 대치1동 단골 2위 AI가 이름은 알아요 1 번 찍힘$/.test(k.rows[1]) && /치킨은 AI 전국 순위 자료가 아직 없어서, AI 순위는 적지 않았어요\./.test(k.panel) && !/전국 \d+위/.test(k.panel), k.rows.join(" | "));
  await design(page, "메인(단골 랭킹 · 치킨 탭)");
  await shot(page, "42-ranking-chicken", "#ranking");
  k = await pickTab(page, "ranking", "food-korean", "#ranking");
  check("[랭킹 탭] 한식: AI 순위는 GenRank '한식당' 전국 순위", /^한식 단골 랭킹/.test(k.panel) && k.rows.length === 5 && /^1 모의밥상 한식 · 서울 강남구 역삼1동 단골 1위 AI 한식당 전국 2위 2 번 찍힘$/.test(k.rows[0]) && /AI 순위는 GenRank ‘한식당’ 전국 순위이고, 확인된 가게에만 적어요\./.test(k.panel) && !/우리동네통닭|가상커피/.test(k.panel), k.rows[0]);
  await shot(page, "45-ranking-korean", "#ranking");
  k = await pickTab(page, "ranking", "food-gukbap", "#ranking");
  check("[랭킹 탭] 국밥·해장: 더 넓은 '한식당' 순위를 적었다고 밝힘", k.rows.length === 1 && /^1 테스트국밥 국밥·해장 · 서울 강남구 역삼2동 단골 1위 AI 한식당 전국 3위 1 번 찍힘$/.test(k.rows[0]) && /국밥·해장만 따로 모은 AI 순위는 없어서, 더 넓은 ‘한식당’ 전국 순위를 적었어요\./.test(k.panel), k.rows[0]);
  k = await pickTab(page, "ranking", "food-cafe", "#ranking");
  check("[랭킹 탭] 카페·디저트: AI 순위는 GenRank '카페 및 베이커리' 전국 순위", k.rows.length === 1 && /가상커피 .*AI 카페 및 베이커리 전국 1위/.test(k.rows[0]) && /AI 순위는 GenRank ‘카페 및 베이커리’ 전국 순위/.test(k.panel), k.rows[0]);
  k = await pickTab(page, "ranking", "food-bar", "#ranking");
  check("[랭킹 탭] 아직 찍힌 집이 없는 종류는 비어 있다고 안내", k.rows.length === 0 && /술집·포차 단골 랭킹 아직 찍힌 술집이 없어요\. 지금 찍으면 술집·포차 단골 1위예요\./.test(k.panel), k.panel);
  k = await pickTab(page, "ranking", "all", "#ranking");
  check("[랭킹 탭] '전체'를 누르면 전체 랭킹으로 돌아옴", k.current === "all" && k.rows.length === 5 && /^1 모의밥상/.test(k.rows[0]));
  check("[메인] '더 보기'는 다른 사람들 화면으로", (await page.getAttribute("[data-people-more]", "href")) === "/dangol/people");
  // 동네별 지도: 가장 많이 찍힌 시군구의 동 타일
  t = await tiles(page, "#map");
  check("[동네별 지도] 동 단위 타일: 찍힌 단골집 수가 DB 와 같고, 많을수록 진한 색", (await page.getAttribute("[data-main-map]", "data-main-map")) === GANGNAM && Object.keys(t).length === 22 && Object.entries(t).every(([k, v]) => v.count === (byDongMain[k] || 0)) && t[DONG.세곡동].level > t[DONG.청담동].level && t[DONG.청담동].level > t[DONG.역삼1동].level && t["1168051000"].level === 0);
  check("[동네별 지도] 빈 동은 '아직 아무도 안 찍은 동네', AI 순위권 가게가 찍힌 동은 주황 테두리 + 범례", t[DONG.역삼1동].ranked && t[DONG.역삼1동].stroke === "rgb(238, 108, 47)" && !t[DONG.청담동].ranked && /주황 테두리: AI 순위권\(전국 10위 안\) 가게가 찍힌 동/.test(await page.innerText("#map [data-map-legend]")) && /아직 아무도 안 찍은 동네/.test(await page.innerText("#map [data-map-legend]")));
  check("[동네별 지도] 가짜 핀이 없음 (타일은 경계 도형뿐) + 정확한 위치는 표시하지 않는다는 안내", (await page.locator(`${MAP_SVG("#map")} circle, ${MAP_SVG("#map")} image, ${MAP_SVG("#map")} use`).count()) === 0 && /점과 색은 동 단위 표시예요\. 가게의 정확한 위치는 표시하지 않아요/.test(await page.innerText("#map [data-map-legend]")));
  check("[동네별 지도] 처음에는 가장 많이 찍힌 동(세곡동)의 목록을 보여 줌", (await page.getAttribute("#map [data-dong-panel]", "data-dong-panel")) === DONG.세곡동 && (await page.locator("#map [data-dong-list] li").count()) === 5);
  await page.click(`#map [data-tile="${DONG.청담동}"]`);
  await page.waitForSelector(`[data-dong-panel="${DONG.청담동}"] [data-dong-list]`);
  const mainList = await page.$$eval("#map [data-dong-list] li", (lis) => lis.map((li) => ({ text: li.innerText.replace(/\s+/g, " ").trim(), ai: li.querySelector("[data-ai]")?.getAttribute("data-ai") })));
  check("[동네별 지도] 타일을 누르면 그 동네 단골집 목록과 AI 인식 상태(안다/모른다)", mainList.length === 2 && /달빛밥집/.test(mainList[0].text) && mainList[0].ai === "unknown" && /AI가 아직 모르는 집/.test(mainList[0].text), mainList.map((x) => x.text).join(" | "));
  await page.click(`#map [data-tile="${DONG.역삼1동}"]`);
  await page.waitForSelector(`[data-dong-panel="${DONG.역삼1동}"] [data-dong-list]`);
  check("[동네별 지도] 아는 집은 'AI가 아는 집' + 전국 순위, 출처·기준 주차 표기", (await page.getAttribute("#map [data-dong-list] [data-ai]", "data-ai")) === "known" && /모의밥상 AI가 아는 집 한식 · 한식당 전국 2위/.test((await page.innerText("#map [data-dong-list]")).replace(/\s+/g, " ")) && /출처: GenRank\.com · 기준 주차 2026-12-13/.test(await page.innerText("#map")) && /전국 기준/.test(await page.innerText("#map")));
  check("[동네별 지도] 글자 목록에는 단골집이 찍힌 동만 + 동네 페이지로 가는 길", (await page.locator("#map [data-chip]").count()) === Object.keys(byDongMain).length && (await page.getAttribute("[data-main-map-more]", "href")) === `/dangol/map?r=${GANGNAM}`, `${await page.locator("#map [data-chip]").count()}개 동`);
  // ── 동네별 지도: 음식 종류 고르기 ──
  let f = await filterOf(page, "#map");
  check("[지도 필터] 메인 동네 지도에 음식 종류 고르기: '전체' + 10가지, 단골집이 찍힌 종류는 색 칩", f.labels.join("|") === ["전체", ...FOOD_NAMES].join("|") && f.current === "all" && f.has.join() === "all,food-korean,food-chicken,food-cafe,food-gukbap", `색 칩: ${f.has.join(", ")}`);
  await page.click('#map [data-filter="food-chicken"]');
  await page.waitForFunction(() => document.querySelector("[data-main-map]")?.getAttribute("data-main-map-food") === "food-chicken");
  await page.waitForSelector('#map [data-tile]');
  t = await tiles(page, "#map");
  let fm = await page.evaluate(() => ({ title: document.querySelector("#map-title").textContent.trim(), note: document.querySelector("[data-main-map-note]").textContent.trim(), url: location.pathname + location.search, y: window.scrollY, legend: document.querySelector("#map [data-map-legend]").innerText, more: document.querySelector("[data-main-map-more]").getAttribute("href"), current: document.querySelector("#map [data-food-filter]").getAttribute("data-food-filter") }));
  check("[지도 필터] 치킨을 고르면 '우리 동네 치킨 단골 지도': 치킨 단골집만 셈 (청담동 1 · 대치1동 1, 나머지 동은 0)", fm.title === "우리 동네 치킨 단골 지도" && fm.current === "food-chicken" && t[DONG.청담동].count === 1 && t[DONG.대치1동].count === 1 && Object.values(t).reduce((n, x) => n + x.count, 0) === 2 && t[DONG.세곡동].count === 0 && fm.url === "/?mc=food-chicken", `${fm.title} / 청담동 ${t[DONG.청담동].count} · 대치1동 ${t[DONG.대치1동].count} · 세곡동 ${t[DONG.세곡동].count}`);
  check("[지도 필터] 고른 종류에 맞춘 안내: '치킨 단골집이 가장 많이 찍힌 동네 · 서울 강남구', 범례 '아직 치킨 단골집이 없는 동네', 화면은 그 자리", /치킨 단골집이 가장 많이 찍힌 동네 · 서울 강남구/.test(fm.note) && /아직 치킨 단골집이 없는 동네/.test(fm.legend) && fm.y > 300 && fm.more === `/dangol/map?r=${GANGNAM}&c=food-chicken`, `${fm.note} / 스크롤 ${Math.round(fm.y)}px`);
  await page.click(`#map [data-tile="${DONG.청담동}"]`);
  await page.waitForSelector(`#map [data-dong-panel="${DONG.청담동}"] [data-dong-list]`);
  const chickenDong = (await page.innerText("#map [data-dong-panel]")).replace(/\s+/g, " ").trim();
  check("[지도 필터] 동을 누르면 그 동의 치킨 단골집만 (같은 동의 한식집은 빠짐)", /청담동에 찍힌 치킨 단골집 1곳/.test(chickenDong) && /우리동네통닭 AI가 아직 모르는 집 치킨 2 번 찍힘/.test(chickenDong) && !/달빛밥집/.test(chickenDong) && (await page.locator("#map [data-dong-list] li").count()) === 1, chickenDong);
  const chickenMapText = await page.innerText("#map");
  check("[지도 필터] 순위 자료가 없는 치킨 지도에는 '주황 테두리(AI 순위권)' 범례와 '전국 기준 순위' 표기를 두지 않고, 출처 GenRank.com 은 그대로", !/주황 테두리/.test(fm.legend) && !/전국 기준 순위/.test(chickenMapText) && /출처: GenRank\.com/.test(chickenMapText) && (await page.locator("#map [data-legend-ranked]").count()) === 0);
  await design(page, "메인(동네 지도 · 치킨)");
  await shot(page, "43-map-filter-chicken", "#map");
  await page.click(`#map [data-tile="${DONG.역삼1동}"]`);
  await page.waitForSelector(`#map [data-dong-panel="${DONG.역삼1동}"] [data-empty-dong]`);
  const noChicken = (await page.innerText("#map [data-dong-panel]")).replace(/\s+/g, " ").trim();
  check("[지도 필터] 치킨 단골집이 없는 동: '아직 치킨 단골집이 없는 동네' (다른 음식점이 찍힌 동이라 '첫 단골 등록' 배지를 약속하지 않음)", /역삼1동 · 아직 치킨 단골집이 없는 동네/.test(noChicken) && /역삼1동에 치킨 단골집 찍기/.test(noChicken) && !/첫 단골 등록/.test(noChicken), noChicken);
  await page.click('#map [data-filter="food-bar"]');
  await page.waitForFunction(() => document.querySelector("[data-main-map]")?.getAttribute("data-main-map-food") === "food-bar");
  t = await tiles(page, "#map");
  check("[지도 필터] 아직 한 곳도 없는 종류(술집·포차): 지어내지 않고 비어 있다고 안내", (await page.innerText("#map-title")).trim() === "우리 동네 술집·포차 단골 지도" && Object.values(t).every((x) => x.count === 0 && x.level === 0) && /서울 강남구에는 아직 술집·포차 단골집이 없어요\. 아는 술집을 찍어 보세요\./.test(await page.innerText("[data-main-map-nofood]")), (await page.innerText("[data-main-map-nofood]")).trim());
  await page.click('#map [data-filter="all"]');
  await page.waitForFunction(() => document.querySelector("[data-main-map]")?.getAttribute("data-main-map-food") === "all");
  t = await tiles(page, "#map");
  check("[지도 필터] '전체'를 누르면 모든 음식점 단골집으로 돌아옴", (await page.innerText("#map-title")).trim() === "우리 동네 단골집은 어디에 모여 있을까?" && t[DONG.세곡동].count === 5 && Object.values(t).reduce((n, x) => n + x.count, 0) === total);
  await page.goto(BASE + "/");
  await page.waitForLoadState("networkidle");
  await design(page, "메인(자료 있음)");
  await page.goto(BASE + "/");
  await shotView(page, "15-first-screen");
  await shot(page, "16-main-full");
  await shot(page, "17-feed", "#feed");
  await shot(page, "18-map", "#map");
  await shot(page, "19-gems", "#gems");
  await shot(page, "20-ranking", "[data-dangol-stats]");
  const api = await (await page.request.get(`${BASE}/api/dangol/feed`)).json();
  check("[피드] 응답에는 가게 이름·음식 종류·지역·상태·횟수만 들어 있음", api.items.length > 0 && api.items.every((i) => Object.keys(i).every((k) => !/ip|device|token|contact|user/i.test(k))), Object.keys(api.items[0] || {}).join(", "));

  await page.goto(BASE + "/dangol/people");
  body = await text(page);
  const ranking = await rowsText(page, "[data-ranking] [data-shop-list] li");
  check("[랭킹] 5곳 이상이면 '단골 랭킹': 전체 랭킹은 조회 횟수가 많은 순서 (10곳까지)", (await page.getAttribute("[data-ranking]", "data-ranking")) === "rank" && /단골 랭킹/.test(body) && /^1 모의밥상 .*2 번 찍힘$/.test(ranking[0]) && ranking.length === Math.min(10, total), ranking[0]);
  check("[랭킹] 단골 순위와 AI 순위를 구분해 나란히 적음", /단골 순위는 찍힌 횟수 순서예요/.test(body) && /AI 순위는 GenRank의 카테고리별 전국 순위/.test(body) && ranking.some((x) => /가상한식 본점/.test(x) && /AI 한식당 전국 1위/.test(x)) && (await page.locator("[data-ranking] [data-compare]").count()) === ranking.length);
  k = await pickTab(page, "ranking", "food-korean");
  check("[랭킹 탭] 다른 사람들 화면: 한식 탭은 한식집만 10곳까지", /^한식 단골 랭킹/.test(k.panel) && k.rows.length === 10 && k.rows.every((x) => / 한식 · /.test(x)) && /^1 모의밥상/.test(k.rows[0]), `${k.rows.length}곳`);
  k = await pickTab(page, "ranking", "food-chicken");
  check("[랭킹 탭] 다른 사람들 화면: 치킨 탭", k.rows.length === 2 && /^1 우리동네통닭/.test(k.rows[0]) && !/전국 \d+위/.test(k.panel));
  g = await tabsOf(page, "gems");
  check("[숨은 보석] 다른 사람들 화면도 같은 기준: 카테고리별, AI가 모르는 집만 (이름은 아는 집·확인 전인 집은 빠짐)", (await page.getAttribute("[data-gems]", "data-gems")) === "2" && g.has.join() === "food-korean,food-chicken" && /AI가 모르는 한식집 TOP 10/.test(g.panel) && g.rows.length === 1 && /달빛밥집/.test(g.rows[0]) && !g.rows.some((x) => /아직 확인 전인 집|AI가 아는 집/.test(x)), g.rows.join(" | "));
  g = await pickTab(page, "gems", "food-chicken");
  check("[숨은 보석] 다른 사람들 화면: 치킨 탭 'AI가 모르는 치킨집 TOP 10'", /^AI가 모르는 치킨집 TOP 10/.test(g.panel) && g.rows.length === 1 && /우리동네통닭/.test(g.rows[0]), g.rows.join(" | "));
  const duel = await page.$eval(`[data-duel="food-korean"]`, (d) => ({ dangol: d.getAttribute("data-duel-dangol"), text: d.innerText.replace(/\s+/g, " ") }));
  const duelAll = await page.$$eval("[data-duel]", (ds) => ds.map((d) => ({ key: d.getAttribute("data-duel"), dangol: d.getAttribute("data-duel-dangol"), text: d.innerText.replace(/\s+/g, " ") })));
  check("[비교 카드] 한식: AI 1위 '가상한식 본점' vs 단골 1위 '모의밥상' (GenRank '한식당' 기준이라고 적음)", duel.dangol === "1" && /AI 순위는 GenRank ‘한식당’ 기준이에요/.test(duel.text) && /AI 1위 가상한식 본점 한식당 전국 1위/.test(duel.text) && /단골 1위 모의밥상 2번 찍힘/.test(duel.text) && /AI와 단골의 선택이 달라요/.test(duel.text), duel.text.slice(0, 110));
  check("[비교 카드] GenRank 카테고리와 딱 맞는 5가지만 비교 (순위 자료가 없는 치킨·분식 등과, 넓은 분류를 빌려 쓰는 국밥·해장은 빠짐)", duelAll.map((d) => d.key).join() === "food-korean,food-cafe,food-chinese,food-japanese,food-western", duelAll.map((d) => d.key).join(", "));
  check("[비교 카드] 단골 자료가 없는 카테고리(중식·일식·양식)는 AI 1위만", duelAll.slice(2).every((d) => d.dangol === "0" && /사람들 단골 1위는 아직 정해지지 않았어요/.test(d.text)) && duelAll[1].dangol === "1" && /AI도 단골도 같은 집을 골랐어요/.test(duelAll[1].text));
  check("[다른 사람들] 피드는 흘리지 않고 목록으로, 사장님용 입구 없음", (await page.getAttribute('[data-feed="list"]', "data-feed-flow")) === "0" && (await page.locator('[data-feed="list"] li').count()) === Math.min(12, total) && (await ownerEntries(page)) === 0 && !OWNER_WORDS.test(body));
  await design(page, "다른 사람들(자료 있음)");
  await shot(page, "21-people");

  // ════ 8. 큰 지도 (전국 → 시·도 → 동네 페이지) ════
  await page.goto(BASE + "/dangol/map");
  t = await tiles(page, "[data-map-level]");
  check("[지도] 전국: 서울 타일에만 단골집 수가 쌓임", t["11"].count === total && Object.entries(t).every(([k, v]) => k === "11" || v.count === 0), `서울 ${t["11"].count}곳`);
  check("[지도] 가짜 핀이 없음 (타일은 경계 도형뿐)", (await page.locator(`${MAP_SVG("[data-map-level]")} circle, ${MAP_SVG("[data-map-level]")} image, ${MAP_SVG("[data-map-level]")} use`).count()) === 0);
  check("[지도] 범례: 색이 진할수록 단골집이 많다 + 위치는 표시하지 않는다는 안내", /색이 진할수록 그 동네에 찍힌 단골집이 많아요/.test(await page.innerText("[data-map-legend]")) && /가게의 정확한 위치는 표시하지 않아요/.test(await page.innerText("[data-map-legend]")));
  await design(page, "전국 지도");
  await shot(page, "22-map-nation");
  await page.click('[data-tile="11"]');
  await page.waitForURL(/r=11$/);
  t = await tiles(page, "[data-map-level]");
  check("[지도] 시·도를 누르면 시·군·구 지도로 (동네 고르기에도 그 시·도가 골라짐)", (await page.getAttribute("[data-map-level]", "data-map-level")) === "sigungu" && Object.keys(t).length === 25 && t[GANGNAM].count === total && (await page.inputValue('select[aria-label="동네 고르기 (시/도)"]')) === "11");
  await shot(page, "23-map-seoul");
  await page.selectOption('select[aria-label="동네 고르기 (시/군/구)"]', GANGNAM);
  await page.waitForURL(new RegExp(`r=${GANGNAM}$`));
  await page.waitForSelector('[data-map-level="dong"]');
  t = await tiles(page, "[data-map-level]");
  const byDong = Object.fromEntries((await prisma.dangolShop.groupBy({ by: ["regionCode"], where: FOOD_ROWS, _count: true })).map((g) => [g.regionCode, g._count]));
  check("[동네 페이지] 지역을 고르면 그 동네만 확대: 동 타일의 단골집 수가 DB 와 같음", (await page.getAttribute("[data-map-level]", "data-map-level")) === "dong" && Object.keys(t).length === 22 && Object.entries(t).every(([k, v]) => v.count === (byDong[k] || 0)) && /서울 강남구 단골집 지도/.test(await page.innerText("h1")), Object.entries(byDong).map(([k, v]) => `${Object.keys(DONG).find((n) => DONG[n] === k) || k} ${v}`).join(", "));
  check("[동네 페이지] 단골집이 많을수록 진한 색 (세곡동 5곳 > 청담동 2곳 > 역삼1동 1곳 > 빈 동)", t[DONG.세곡동].level === 3 && t[DONG.청담동].level === 2 && t[DONG.역삼1동].level === 1 && new Set([t[DONG.세곡동].fill, t[DONG.청담동].fill, t[DONG.역삼1동].fill, t["1168051000"].fill]).size === 4, `${t[DONG.세곡동].fill} / ${t[DONG.청담동].fill} / ${t[DONG.역삼1동].fill}`);
  check("[동네 페이지] AI 순위권 가게가 찍힌 동은 주황 테두리, 아닌 동은 아님", t[DONG.역삼1동].ranked && t[DONG.역삼1동].stroke === "rgb(238, 108, 47)" && t[DONG.대치1동].ranked && !t[DONG.청담동].ranked && t[DONG.청담동].stroke !== "rgb(238, 108, 47)" && /주황 테두리: AI 순위권\(전국 10위 안\) 가게가 찍힌 동/.test(await page.innerText("[data-map-legend]")), `${t[DONG.역삼1동].stroke} / ${t[DONG.청담동].stroke}`);
  check("[동네 페이지] 색을 못 봐도 알 수 있게 동 이름·곳 수 목록 제공, 가짜 핀 없음", /청담동\s*2/.test(await page.innerText("[data-map-chips]")) && /역삼1동\s*1\s*AI 순위권/.test(await page.innerText("[data-map-chips]")) && (await page.locator(`${MAP_SVG("[data-map-level]")} circle`).count()) === 0);
  const town = await page.evaluate(() => ({
    stats: document.querySelector("[data-town-stats]")?.textContent.replace(/\s+/g, " ").trim(), n: document.querySelector("[data-town-stats]")?.getAttribute("data-town-stats"),
    list: [...document.querySelectorAll("[data-town-list] [data-shop]")].map((li) => li.innerText.replace(/\s+/g, " ").trim()),
    gemTitle: document.querySelector("#gems-title")?.textContent.trim(), gemSub: document.querySelector("#gem-title")?.textContent.trim(), title: document.querySelector("[data-map-title]")?.textContent.trim(), gems: [...document.querySelectorAll("[data-gems] [data-shop]")].map((li) => li.innerText.replace(/\s+/g, " ").trim()),
    share: [...document.querySelectorAll("[data-town-share] [data-share]")].map((x) => x.getAttribute("data-share")).join(","), img: document.querySelector("[data-town-share] img")?.getAttribute("src"),
  }));
  check("[동네 페이지] 단골 목록: 이 동네에 찍힌 단골집 (많이 찍힌 순)", town.n === String(total) && new RegExp(`단골집 ${total}곳이 찍혔어요\\. 22개 동 가운데 ${Object.keys(byDong).length}곳에 찍혔고`).test(town.stats) && town.list.length === total && /^모의밥상 .*2 번 찍힘$/.test(town.list[0]) && /아직 아무도 안 찍은 동네/.test(town.stats), `${town.stats} / ${town.list.length}곳 · ${town.list[0]}`);
  check("[동네 페이지] 숨은 보석: 이 동네에서 AI가 모르는데 여러 번 찍힌 집 (카테고리별)", town.gemTitle === "서울 강남구 숨은 보석" && town.gemSub === "AI가 모르는 한식집 TOP 10" && town.gems.length === 1 && /달빛밥집/.test(town.gems[0]) && town.title === "서울 강남구 단골집 지도", `${town.gemTitle} · ${town.gemSub}: ${town.gems.join(" | ")}`);
  f = await filterOf(page);
  check("[지도 필터] 동네 페이지에도 음식 종류 고르기: '전체' + 10가지, 이 동네에 찍힌 종류는 색 칩", f.labels.join("|") === ["전체", ...FOOD_NAMES].join("|") && f.current === "all" && f.has.join() === "all,food-korean,food-chicken,food-cafe,food-gukbap" && f.hrefs["food-chicken"] === `/dangol/map?r=${GANGNAM}&c=food-chicken` && f.hrefs.all === `/dangol/map?r=${GANGNAM}`, f.hrefs["food-chicken"]);
  const townCard = await png(page, `/dangol/map/card?r=${GANGNAM}`);
  const townWide = await png(page, `/dangol/map/card?r=${GANGNAM}&wide=1`);
  const townBad = await png(page, "/dangol/map/card?r=99999");
  check("[공유 카드 2] 동네 지도 카드: PNG (정사각형 + 가로형) + 카카오톡·인스타 공유 + 이미지 저장", townCard.status === 200 && /image\/png/.test(townCard.type) && townCard.size > 20000 && townWide.status === 200 && townBad.status === 404 && town.share === "kakao,instagram,save" && town.img === `/dangol/map/card?r=${GANGNAM}`, `${townCard.status} ${townCard.size}B / 가로형 ${townWide.status} ${townWide.size}B / 없는 동네 ${townBad.status}`);
  save("card-town.png", townCard.body);
  save("card-town-wide.png", townWide.body);
  await design(page, "동네 페이지");
  await shot(page, "24-town");
  await page.goto(BASE + `/dangol/map?r=${GANGNAM}`);
  await page.click(`[data-tile="${DONG.청담동}"]`);
  await page.waitForSelector(`[data-dong-panel="${DONG.청담동}"] [data-dong-list]`);
  const list = await rowsText(page, "[data-dong-list] li");
  check("[동네 페이지] 타일을 누르면 그 동의 단골집 목록(이름·음식 종류·AI 상태·조회 횟수)", list.length === 2 && /달빛밥집 AI가 아직 모르는 집 한식 2 번 찍힘/.test(list[0]) && /우리동네통닭 AI가 아직 모르는 집 치킨 2 번 찍힘/.test(list[1]), list.join(" | "));
  check("[동네 페이지] 사장님용 입구가 없음", (await ownerEntries(page)) === 0 && !OWNER_WORDS.test(await text(page)));
  await shot(page, "25-town-dong-tap", "[data-map-level]");
  await page.click(`[data-chip="${DONG.역삼1동}"]`);
  await page.waitForSelector(`[data-dong-panel="${DONG.역삼1동}"] [data-dong-list]`);
  check("[동네 페이지] 순위가 있는 가게는 목록에 '한식당 전국 2위' + 출처 표기", /모의밥상 AI가 아는 집 한식 · 한식당 전국 2위/.test((await page.innerText("[data-dong-list]")).replace(/\s+/g, " ")) && /출처: GenRank\.com · 기준 주차 2026-12-13/.test(await page.innerText("main")) && /전국 기준/.test(await page.innerText("main")));
  check("[지도] 경계 자료 출처 표기", /통계청/.test(await text(page)) && /admdongkor/.test(await text(page)) && /CC BY 4\.0/.test(await text(page)));
  check("[호출] 피드·랭킹·지도·동네 페이지·공유 카드를 보는 동안 GenRank 호출 0건", (await calls()) === before, `호출 ${(await calls()) - before}건`);

  // ════ 8-1. 지도의 음식 종류 고르기: "우리 동네 치킨 단골 지도" ════
  await page.goto(BASE + `/dangol/map?r=${GANGNAM}`);
  await page.click('[data-food-filter] [data-filter="food-chicken"]');
  await page.waitForURL(new RegExp(`r=${GANGNAM}&c=food-chicken$`));
  await page.waitForSelector('[data-food-filter="food-chicken"]');
  t = await tiles(page, "[data-map-level]");
  const ct = await page.evaluate(() => ({
    title: document.querySelector("[data-map-title]")?.textContent.trim(), stats: document.querySelector("[data-town-stats]")?.textContent.replace(/\s+/g, " ").trim(), n: document.querySelector("[data-town-stats]")?.getAttribute("data-town-stats"),
    listTitle: document.querySelector("#town-list-title")?.textContent.replace(/\s+/g, " ").trim(), list: [...document.querySelectorAll("[data-town-list] [data-shop]")].map((li) => li.innerText.replace(/\s+/g, " ").trim()),
    legend: document.querySelector("[data-map-legend]")?.innerText ?? "", img: document.querySelector("[data-town-share] img")?.getAttribute("src"), crumbs: [...document.querySelectorAll("[data-map-crumbs] a")].map((a) => a.getAttribute("href")).join(" "),
  }));
  check("[지도 필터] 동네 페이지에서 치킨을 고르면 '서울 강남구 치킨 단골 지도': 치킨 단골집만 셈", ct.title === "서울 강남구 치킨 단골 지도" && ct.n === "2" && /^치킨 단골집 2곳이 찍혔어요\. 22개 동 가운데 2곳에 찍혔어요\.$/.test(ct.stats) && t[DONG.청담동].count === 1 && t[DONG.대치1동].count === 1 && Object.values(t).reduce((n, x) => n + x.count, 0) === 2 && /아직 치킨 단골집이 없는 동네/.test(ct.legend), `${ct.title} / ${ct.stats}`);
  check("[지도 필터] 단골 목록도 치킨집만: '서울 강남구 치킨 단골 목록' (순위 자료가 없어 순위 숫자 없음)", ct.listTitle === "서울 강남구 치킨 단골 목록" && ct.list.length === 2 && /^우리동네통닭 치킨 · 서울 강남구 청담동 AI가 아직 모르는 집 2 번 찍힘$/.test(ct.list[0]) && /^가상치킨 치킨 · 서울 강남구 대치1동 AI가 아는 집 1 번 찍힘$/.test(ct.list[1]) && !ct.list.some((x) => /\d+위|순위권/.test(x)), ct.list.join(" | "));
  g = await tabsOf(page, "gems");
  check("[지도 필터] 숨은 보석도 고른 종류부터: 'AI가 모르는 치킨집 TOP 10'", g.current === "food-chicken" && /^AI가 모르는 치킨집 TOP 10/.test(g.panel) && g.rows.length === 1 && /우리동네통닭/.test(g.rows[0]), g.panel.slice(0, 80));
  check("[지도 필터] 고른 종류는 주소에 실려, 공유 카드·다른 동네로 가는 길에도 이어짐", ct.img === `/dangol/map/card?r=${GANGNAM}&c=food-chicken` && /c=food-chicken/.test(ct.crumbs), `${ct.img} / ${ct.crumbs}`);
  const chickenCard = await png(page, `/dangol/map/card?r=${GANGNAM}&c=food-chicken`);
  const chickenWide = await png(page, `/dangol/map/card?r=${GANGNAM}&c=food-chicken&wide=1`);
  check("[공유 카드 2] 치킨 단골 지도 카드: PNG (정사각형 + 가로형)", chickenCard.status === 200 && /image\/png/.test(chickenCard.type) && chickenCard.size > 20000 && chickenWide.status === 200 && chickenCard.size !== townCard.size, `${chickenCard.status} ${chickenCard.size}B / 가로형 ${chickenWide.status} ${chickenWide.size}B`);
  save("card-town-chicken.png", chickenCard.body);
  save("card-town-chicken-wide.png", chickenWide.body);
  const chickenTownText = await page.innerText("main");
  check("[지도 필터] 동네 페이지의 치킨 지도에도 '주황 테두리' 범례와 '전국 기준 순위' 표기가 없음", !/주황 테두리/.test(ct.legend) && !/전국 기준 순위/.test(chickenTownText.split("AI가 모르는")[0]) && /출처: GenRank\.com/.test(chickenTownText));
  await design(page, "동네 페이지(치킨)");
  await shot(page, "44-town-chicken");
  await page.goto(BASE + "/dangol/map?c=food-chicken");
  t = await tiles(page, "[data-map-level]");
  check("[지도 필터] 전국 지도도 같은 방식: '전국 치킨 단골 지도', 서울에 2곳", /치킨 단골 지도$/.test((await page.innerText("[data-map-title]")).trim()) && t["11"].count === 2 && Object.entries(t).every(([code, v]) => code === "11" || v.count === 0) && /전국 3,559개 동 가운데 2곳에 치킨 단골집이 찍혔어요\./.test(await page.innerText("[data-map-stats]")), `${(await page.innerText("[data-map-title]")).trim()} / ${(await page.innerText("[data-map-stats]")).trim()}`);
  await page.goto(BASE + `/dangol/map?r=${GANGNAM}&c=services-beauty-hair`);
  t = await tiles(page, "[data-map-level]");
  check("[지도 필터] 음식 10가지에 없는 값(예전 미용실 값)은 고르기로 받지 않음: 전체 지도 그대로, 예전 자료는 세지 않음", (await page.innerText("[data-map-title]")).trim() === "서울 강남구 단골집 지도" && (await page.getAttribute("[data-food-filter]", "data-food-filter")) === "all" && Object.values(t).reduce((n, x) => n + x.count, 0) === total && t[DONG.청담동].count === 2 && !/옛날미용실/.test(await text(page)), `청담동 ${t[DONG.청담동].count}곳`);

  // ════ 8-2. 다른 동네에도 단골집이 찍히면 메인의 동네별 지도에서 오갈 수 있다 ════
  check("[동네별 지도] 다른 시·군·구(마포구)에도 등록", (await lookup(dv.page, { name: "모의밥상", sgg: "11440", dong: "서교동" })) === "saved" && (await calls()) === before, `호출 ${(await calls()) - before}건`);
  await page.goto(BASE + "/");
  const otherChips = await page.$$eval("[data-main-map-other]", (as) => as.map((x) => ({ code: x.getAttribute("data-main-map-other"), text: x.innerText.replace(/\s+/g, " ").trim(), href: x.getAttribute("href") })));
  check("[동네별 지도] '단골집이 찍힌 다른 동네'에 서울 마포구 1", (await page.getAttribute("[data-main-map]", "data-main-map")) === GANGNAM && otherChips.length === 1 && otherChips[0].text === "서울 마포구 1" && otherChips[0].href === "/?g=11440#map", otherChips.map((x) => x.text).join(", "));
  await page.click('[data-main-map-other="11440"]');
  await page.waitForFunction(() => document.querySelector("[data-main-map]")?.getAttribute("data-main-map") === "11440");
  t = await tiles(page, "#map");
  check("[동네별 지도] 다른 동네를 누르면 그 동네 동 타일로 바뀜 (서교동 1곳)", /서울 마포구/.test(await page.innerText("[data-main-map-note]")) && Object.values(t).filter((x) => x.count > 0).length === 1 && (await page.locator("#map [data-dong-list] li").count()) === 1 && /모의밥상/.test(await page.innerText("#map [data-dong-list]")));
  // 동네 고르기: 아무도 안 찍은 동네를 골라도 그 동네 지도를 보여 준다(빈 동네 그대로)
  await page.selectOption('#map select[aria-label="동네 고르기 (시/군/구)"]', "11110");
  await page.waitForFunction(() => document.querySelector("[data-main-map]")?.getAttribute("data-main-map") === "11110");
  t = await tiles(page, "#map");
  const picked = await page.evaluate(() => ({ y: window.scrollY, note: document.querySelector("[data-main-map-note]")?.textContent.trim(), url: location.pathname + location.search }));
  check("[동네별 지도] 지역을 고르면 그 동네만 확대해서 보여 줌 (빈 동네는 '아직 아무도 안 찍은 동네' 그대로, 화면은 그 자리)", picked.url === "/?g=11110" && /서울 종로구/.test(picked.note || "") && Object.keys(t).length > 10 && Object.values(t).every((x) => x.count === 0 && x.level === 0) && picked.y > 300 && (await page.locator("#map [data-dong-list]").count()) === 0 && (await page.getAttribute("[data-main-map-more]", "href")) === "/dangol/map?r=11110", `${picked.note} / ${Object.keys(t).length}개 동 / 스크롤 ${Math.round(picked.y)}px`);

  // ════ 9. 사장님용 화면은 없앴다: 예전 주소는 메인으로, 남은 입구 없음 ════
  for (const old of ["/owner", `/owner?name=${encodeURIComponent("달빛밥집")}&cat=services-beauty-hair`, "/diagnosis/abc", "/draft/new", "/draft/abc/done", "/share/abc", "/site/abc"]) {
    const first = await page.request.get(BASE + old, { maxRedirects: 0 });
    const res = await page.goto(BASE + old);
    const to = new URL(page.url());
    check(`[주소] 예전 사장님용 주소 ${old.split("?")[0]} → 메인(단골집 지도)으로 임시 이동`, first.status() === 307 && res.status() === 200 && to.pathname === "/" && (await page.innerText("h1")) === "AI는 내 단골집을 알까?", `${first.status()} → ${to.pathname}${to.search}`);
  }
  const oldName = await page.goto(BASE + `/?name=${encodeURIComponent("달빛밥집")}&cat=services-beauty-hair`);
  check("[주소] 예전 방식 주소(/?name=…)로 와도 메인이 그대로 열림", oldName.status() === 200 && new URL(page.url()).pathname === "/" && (await page.innerText("h1")) === "AI는 내 단골집을 알까?");
  const goneApi = await page.request.get(BASE + "/api/categories?q=" + encodeURIComponent("미용실"));
  check("[주소] 카테고리 검색 주소(/api/categories)는 없앰 (음식 10가지만 고르므로 검색이 필요 없음)", goneApi.status() === 404, String(goneApi.status()));
  for (const gone of ["/api/generate", "/api/questions", "/api/uploads/x.png"]) {
    const res = await page.request.get(BASE + gone);
    check(`[주소] 없앤 기능의 주소 ${gone} 는 열리지 않음`, res.status() === 404, String(res.status()));
  }
  await page.goto(BASE + `/dangol/shop/${unknownId}`);
  check("[단골집 상세] 다시 열어도 사장님용 입구가 없음", (await ownerEntries(page)) === 0 && !OWNER_WORDS.test(await text(page)));
  const robots = await (await page.request.get(BASE + "/robots.txt")).text();
  check("[안내] robots.txt 에 관리자 화면 제외만 남음", /Disallow: \/admin/.test(robots) && !/owner|draft|diagnosis/.test(robots), robots.replace(/\s+/g, " ").slice(0, 120));
  await page.goto(BASE + "/privacy");
  check("[안내] 개인정보 처리 안내: 단골집 지도는 개인정보를 모으지 않음 + 마지막으로 고른 동네는 이 기기에만 기억", /단골집 지도는 개인정보를 수집하지 않습니다/.test(await text(page)) && /누가 조회했는지/.test(await text(page)) && /가게 이름, 음식 종류, 동 단위 지역/.test(await text(page)) && /마지막으로 고른 동네/.test(await text(page)) && /서버로 보내거나 저장하지 않으며/.test(await text(page)) && (await ownerEntries(page)) === 0);
  const privacyBad = (await text(page)).match(FORBIDDEN);
  check("[안내] 개인정보 처리 안내: 어려운 용어·가로 넘침 없음", !privacyBad && (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, privacyBad ? `"${privacyBad[0]}"` : "");

  // ════ 10. 관리자 ════
  const admin = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const ap = await admin.newPage();
  watch(ap);
  const guest = await ap.goto(BASE + "/admin/dangol");
  check("[관리자] 로그인 없이는 단골집 관리 화면을 볼 수 없음", /\/admin\/login/.test(ap.url()), `${guest.status()} ${ap.url()}`);
  await ap.fill("#password", process.env.ADMIN_PASSWORD || "");
  await ap.click('button[type="submit"]');
  await ap.waitForURL(/\/admin\/dangol/);
  check("[관리자] 로그인하면 단골집 관리 화면으로 감", new URL(ap.url()).pathname === "/admin/dangol", ap.url().replace(BASE, ""));
  const nav = await ap.$$eval("nav a", (as) => as.map((x) => `${x.innerText.trim()}=${x.getAttribute("href")}`));
  check("[관리자] 메뉴는 단골집·운영 두 가지뿐", nav.join(",") === "단골집=/admin/dangol,운영=/admin/operations", nav.join(", "));
  await ap.goto(BASE + "/admin");
  check("[관리자] /admin 은 단골집 관리로 보냄", new URL(ap.url()).pathname === "/admin/dangol");
  for (const gone of ["/admin/prospects", "/admin/drafts", "/admin/leads"]) {
    const res = await ap.goto(BASE + gone);
    check(`[관리자] 없앤 화면 ${gone} 은 열리지 않음`, res.status() === 404, String(res.status()));
  }
  await ap.goto(BASE + "/admin/dangol");
  const rowsOf = () => ap.$$eval("[data-row]", (trs) => trs.map((tr) => ({ id: tr.getAttribute("data-row"), hidden: tr.getAttribute("data-hidden"), name: tr.children[0].innerText.trim(), status: tr.children[3].innerText.trim(), lookups: Number(tr.children[4].innerText) })));
  let rows = await rowsOf();
  check("[관리자] 단골 조회가 많은데 AI가 모르는 음식점 목록 (조회 많은 순, 아는 집·음식점이 아닌 기존 자료 제외)", rows.length > 0 && rows.slice(0, 2).map((x) => x.name.match(/^(달빛밥집|우리동네통닭)/)?.[0]).sort().join() === "달빛밥집,우리동네통닭" && rows[0].lookups === 2 && rows.every((x) => !/AI가 아는 집/.test(x.status)) && rows.every((x, i) => i === 0 || rows[i - 1].lookups >= x.lookups) && !rows.some((x) => /옛날미용실/.test(x.name)), rows.slice(0, 3).map((x) => `${x.name.replace(/\s+/g, " ")} ${x.lookups}`).join(" | "));
  // ── 음식 카테고리가 아닌 기존 자료: 지우지 않고 공개 화면에서만 뺐다 ──
  const legacyNote = await ap.evaluate(() => ({ n: document.querySelector("[data-legacy-count]")?.getAttribute("data-legacy-count"), text: document.querySelector("[data-legacy-count]")?.textContent.replace(/\s+/g, " ").trim(), tabs: [...document.querySelectorAll('a[href^="/admin/dangol"]')].map((a) => a.textContent.trim()) }));
  check("[기존 자료] 관리자 화면에 숨겨진 기존 단골집 수를 적음: 1곳", legacyNote.n === "1" && /기존 단골집 1곳은 지우지 않고 공개 화면\(피드·랭킹·지도·결과 화면\)에서만 뺐습니다/.test(legacyNote.text) && legacyNote.tabs.includes("음식점이 아닌 기존 가게 (1)"), legacyNote.text);
  await ap.goto(BASE + "/admin/dangol?view=legacy");
  const legacyRows = await ap.$$eval("[data-row]", (trs) => trs.map((tr) => ({ id: tr.getAttribute("data-row"), food: tr.getAttribute("data-food"), text: tr.innerText.replace(/\s+/g, " ").trim(), links: tr.querySelectorAll("a").length, toggles: tr.querySelectorAll("[data-hide-toggle]").length, note: tr.querySelector("[data-legacy-hidden]")?.textContent.trim() })));
  const legacyRow = await prisma.dangolShop.findUnique({ where: { id: legacy.id } });
  check("[기존 자료] 음식 카테고리에 안 맞는 기존 단골집은 관리자 화면에서만 보임 ('음식 카테고리 아님' 표시, 공개 화면으로 가는 링크 없음)", legacyRows.length === 1 && legacyRows[0].id === legacy.id && legacyRows[0].food === "0" && /옛날미용실/.test(legacyRows[0].text) && /미용실\s*음식 카테고리 아님/.test(legacyRows[0].text) && legacyRows[0].note === "공개 화면에서 뺌" && legacyRows[0].links === 0 && legacyRows[0].toggles === 0, legacyRows[0]?.text);
  check("[기존 자료] 삭제하지 않음: DB 에 그대로 남아 있음 (조회 9번, 카테고리 값도 그대로)", !!legacyRow && legacyRow.lookups === 9 && legacyRow.categoryKey === "services-beauty-hair" && legacyRow.hidden === false);
  const publicPages = {};
  for (const url of ["/", "/dangol/people", `/dangol/map?r=${GANGNAM}`, `/dangol/map?r=${GANGNAM}&d=${DONG.청담동}`, "/dangol/map", "/api/dangol/feed"]) publicPages[url] = await (await ap.request.get(BASE + url)).text();
  const legacyShop = await ap.request.get(`${BASE}/dangol/shop/${legacy.id}`);
  const legacyCard = await ap.request.get(`${BASE}/dangol/shop/${legacy.id}/card`);
  check("[기존 자료] 공개 화면 어디에도 나오지 않음 (메인·다른 사람들·동네 페이지·지도·피드), 결과 화면·공유 카드도 열리지 않음", Object.values(publicPages).every((html) => html.length > 100 && !html.includes("옛날미용실")) && legacyShop.status() === 404 && legacyCard.status() === 404, `결과 화면 ${legacyShop.status()} / 공유 카드 ${legacyCard.status()}`);
  await shot(ap, "46-admin-legacy");
  await shot(ap, "28-admin-dangol");
  await ap.goto(BASE + "/admin/dangol?view=all");
  rows = await rowsOf();
  const totalNow = await prisma.dangolShop.count({ where: FOOD_ROWS });
  check("[관리자] 전체 목록: 음식점 단골집 + 음식점이 아닌 기존 자료", rows.length === totalNow + 1 && rows.some((x) => /모의밥상/.test(x.name) && /AI가 아는 집 · 한식당 전국 2위/.test(x.status)) && rows.some((x) => /옛날미용실/.test(x.name)), `${rows.length}곳`);
  await ap.locator(`[data-row="${unknownId}"] [data-hide-toggle]`).click();
  await ap.waitForFunction((id) => document.querySelector(`[data-row="${id}"]`)?.getAttribute("data-hidden") === "1", unknownId);
  const fa = await (await fetch(`${BASE}/api/dangol/feed`)).json();
  await page.goto(BASE + "/dangol/people");
  const peopleAfter = await text(page);
  await page.goto(BASE + `/dangol/map?r=${GANGNAM}`);
  t = await tiles(page, "[data-map-level]");
  const goneTown = await page.locator("[data-town-list] [data-shop]").allInnerTexts();
  const goneShop = await page.request.get(`${BASE}/dangol/shop/${unknownId}`);
  const goneCard = await page.request.get(`${BASE}/dangol/shop/${unknownId}/card`);
  check("[관리자] 숨긴 항목은 피드·랭킹·숨은 보석·비교 카드에서 빠짐", !fa.items.some((i) => i.name === "달빛밥집") && fa.shops === totalNow - 1 && !/달빛밥집/.test(peopleAfter));
  check("[관리자] 숨긴 항목은 지도와 동네 페이지 목록에서도 빠짐 (청담동 2곳 → 1곳)", t[DONG.청담동].count === 1 && goneTown.length > 0 && !goneTown.some((x) => /달빛밥집/.test(x)));
  check("[관리자] 숨긴 항목은 결과 화면·공유 카드도 열리지 않고, 다시 찍어도 올라가지 않음", goneShop.status() === 404 && goneCard.status() === 404 && (await lookup(a.page, { name: "달빛밥집", dong: "청담동" })) === "error", `${goneShop.status()} / ${goneCard.status()}`);
  await ap.locator(`[data-row="${unknownId}"] [data-hide-toggle]`).click();
  await ap.waitForFunction((id) => document.querySelector(`[data-row="${id}"]`)?.getAttribute("data-hidden") === "0", unknownId);
  check("[관리자] 숨김 해제하면 다시 보임", (await (await fetch(`${BASE}/api/dangol/feed`)).json()).shops === totalNow);
  // ── 기존 자료 옮기기: 음식점인데 예전 카테고리('식당')로 찍혀 있던 가게를, 관리자가 보고 맞는 음식 카테고리로 옮긴다 ──
  const oldRow = (name, dong, dongName, over = {}) => prisma.dangolShop.create({
    data: { nameKey: name, name, categoryKey: "places-dining", regionCode: dong, sidoCode: "11", sggCode: GANGNAM, regionName: `서울 강남구 ${dongName}`, dongName, aiStatus: "known", rank: 3, coverage: 20, weekStart: "2026-12-06", lookups: 4, firstInDong: true, checkedAt: new Date(), ...over },
  });
  const oldChicken = await oldRow("옛날통닭집", "1168051000", "신사동"); // 아직 아무도 안 찍은 동
  const oldKorean = await oldRow("옛날한식집", DONG.역삼1동, "역삼1동"); // 이미 '첫 단골 등록' 배지를 가진 단골집이 있는 동
  const oldClash = await oldRow("우리동네통닭", DONG.청담동, "청담동", { aiStatus: "unknown", rank: null }); // 같은 이름·같은 동의 치킨집이 이미 있다
  const shopsBeforeMove = await prisma.dangolShop.count();
  await ap.goto(BASE + "/admin/dangol?view=legacy");
  const moveForms = await ap.$$eval("[data-row]", (trs) => trs.map((tr) => ({ name: tr.children[0].innerText.trim(), cat: tr.children[1].innerText.replace(/\s+/g, " ").trim(), options: [...tr.querySelectorAll('[data-move-form] select option:not([value=""])')].map((o) => o.textContent.trim()).join("|"), button: tr.querySelector("[data-move-submit]")?.textContent.trim() })));
  check("[기존 자료 옮기기] 음식점이 아닌 기존 가게 목록의 줄마다 '음식 카테고리 고르기(10가지) + 옮기기'", moveForms.length === 4 && moveForms.every((f) => f.options === FOOD_NAMES.join("|") && f.button === "옮기기") && moveForms.some((f) => /옛날통닭집/.test(f.name) && /식당\s*음식 카테고리 아님/.test(f.cat)), moveForms.map((f) => `${f.name}/${f.cat}`).join(" | "));
  const moveTo = async (id, key) => {
    await ap.goto(BASE + "/admin/dangol?view=legacy");
    await ap.selectOption(`[data-row="${id}"] [data-move-form] select`, key);
    await ap.click(`[data-row="${id}"] [data-move-submit]`);
    await ap.waitForURL(/notice=/);
    return (await ap.innerText('[role="status"]')).trim();
  };
  let moved = await moveTo(oldChicken.id, "food-chicken");
  let after = await prisma.dangolShop.findUnique({ where: { id: oldChicken.id } });
  check("[기존 자료 옮기기] '식당'으로 찍혀 있던 가게를 치킨으로 옮김: 지우지 않고 카테고리만 바뀜 (조회 횟수·AI가 아는지·첫 등록 배지 그대로)", /‘치킨’ 카테고리로 옮겼습니다/.test(moved) && after.categoryKey === "food-chicken" && after.lookups === 4 && after.aiStatus === "known" && after.firstInDong === true && after.hidden === false && (await prisma.dangolShop.count()) === shopsBeforeMove, moved);
  check("[기존 자료 옮기기] 예전 카테고리의 순위·확인 범위·기준 주차는 비움 (지난 '식당' 순위를 새 카테고리 순위처럼 보여 주지 않음)", after.rank === null && after.coverage === null && after.weekStart === null);
  dt = await detail(page, oldChicken.id);
  check("[기존 자료 옮기기] 옮긴 가게는 공개 화면에 다시 나옴: 상세 화면 200, '치킨', 순위 숫자 없음", dt.httpStatus === 200 && /음식 종류\s*치킨/.test(dt.info) && dt.rank === null && !/전국 \d+위(?! 안)/.test(dt.text) && /옛날통닭집/.test(await (await fetch(`${BASE}/api/dangol/feed`)).text()), `${dt.httpStatus} ${dt.info}`);
  moved = await moveTo(oldKorean.id, "food-korean");
  after = await prisma.dangolShop.findUnique({ where: { id: oldKorean.id } });
  dt = await detail(page, oldKorean.id);
  check("[기존 자료 옮기기] 한식으로 옮긴 가게: '한식당' 순위 목록에 없으니 순위를 적지 않음 (예전 '식당 3위'를 '한식당 전국 3위'로 바꿔 적지 않음)", /‘한식’ 카테고리로 옮겼습니다/.test(moved) && after.categoryKey === "food-korean" && after.rank === null && dt.httpStatus === 200 && dt.rank !== "한식당 전국 3위" && !/전국 3위/.test(dt.text) && dt.status === "known", `${dt.rank} / ${dt.title}`);
  check("[기존 자료 옮기기] 그 동에 이미 '첫 단골 등록' 배지가 있으면 배지는 옮겨 오지 않음 (한 동에 배지 하나)", after.firstInDong === false && (await prisma.dangolShop.count({ where: { ...FOOD_ROWS, hidden: false, regionCode: DONG.역삼1동, firstInDong: true } })) === 1);
  moved = await moveTo(oldClash.id, "food-chicken");
  after = await prisma.dangolShop.findUnique({ where: { id: oldClash.id } });
  check("[기존 자료 옮기기] 같은 이름·같은 동의 단골집이 그 카테고리에 이미 있으면 옮기지 않음 (합치거나 지우지 않음)", /이미 있어서 옮기지 않았습니다/.test(moved) && after.categoryKey === "places-dining" && (await prisma.dangolShop.count()) === shopsBeforeMove && (await prisma.dangolShop.count({ where: { nameKey: "우리동네통닭", categoryKey: "food-chicken", regionCode: DONG.청담동, lookups: 2 } })) === 1, moved);
  await ap.goto(BASE + "/admin/dangol?view=legacy");
  check("[기존 자료 옮기기] 옮긴 가게는 '음식점이 아닌 기존 가게'에서 빠지고, 미용실은 그대로 남음", (await ap.getAttribute("[data-legacy-count]", "data-legacy-count")) === "2" && (await ap.locator(`[data-row="${legacy.id}"]`).count()) === 1 && (await ap.locator(`[data-row="${oldChicken.id}"]`).count()) === 0 && (await prisma.dangolShop.findUnique({ where: { id: legacy.id } })).categoryKey === "services-beauty-hair");
  await shot(ap, "47-admin-legacy-move");
  await ap.goto(BASE + "/admin/dangol");
  check("[관리자] 단골집 목록에 영업 대상으로 옮기는 버튼이 없음", (await ap.getByRole("button", { name: "영업 대상에 추가" }).count()) === 0 && !/영업 대상|시안|신청/.test(await text(ap)));
  await ap.goto(BASE + "/admin/operations");
  const ops = await text(ap);
  check("[관리자] 운영 화면: 단골집 조회 호출 수 + 가게 개요 응답 확인 항목", /단골집 조회/.test(ops) && (await ap.locator("[data-overview-shape]").count()) === 1);
  check("[관리자] 운영 화면에 홈페이지 전환·시안 생성 항목이 없음", !/홈페이지 전환|시안|Claude|영업 대상/.test(ops));
  await shot(ap, "29-admin-operations");

  check("브라우저 콘솔 오류 없음", consoleErrors.length === 0, [...new Set(consoleErrors)].slice(0, 3).join(" / "));
  check("[보안] API 키·비밀값이 화면 응답에 노출되지 않음", leaked.length === 0, leaked.slice(0, 3).join("; "));
  const favCalls = await prisma.apiCallLog.findMany({ where: { purpose: { startsWith: "fav:" } }, select: { endpoint: true } });
  const collected = await prisma.apiCallLog.findMany({ where: { provider: "genrank" }, select: { endpoint: true } });
  const extra = collected.filter((x) => /\/questions|\/citations/.test(x.endpoint));
  check("[호출] 사장님용에만 쓰던 자료(카테고리 질문·참고 사이트)는 더 이상 부르지 않음", collected.length > 0 && extra.length === 0, `전체 ${collected.length}건 중 ${extra.length}건`);
  check("[호출] 글 생성(Claude) 호출 기록이 없음", (await prisma.apiCallLog.count({ where: { provider: { not: "genrank" } } })) === 0);
  check("[호출] 단골집 조회가 부른 GenRank 는 가게 이름 검색뿐 (가게 개요는 부르지 않음)", favCalls.length > 0 && favCalls.every((x) => /\/entities\/search/.test(x.endpoint)), `${favCalls.length}건: ${[...new Set(favCalls.map((x) => x.endpoint))].join(", ")}`);

  await browser.close();
  await prisma.$disconnect();
  const failed = results.filter((x) => !x.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 통과${failed.length ? `, 실패 ${failed.length}건:\n` + failed.map((f) => ` - ${f.name} ${f.detail}`).join("\n") : ""}`);
  process.exit(failed.length ? 1 : 0);
})().catch(async (e) => {
  console.error(e);
  await prisma.apiCallLog.deleteMany({ where: { purpose: "fav:e2e-fill" } }).catch(() => {});
  await mockMode("ok").catch(() => {});
  process.exit(1);
});
