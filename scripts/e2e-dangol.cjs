/* eslint-disable @typescript-eslint/no-require-imports */
// 메인 화면(단골집 지도) E2E. 모의 서버(scripts/mock-genrank.mjs)와 로컬 DB 를 상대로만 실행한다.
//   1) npm run mock      2) npm run seed (모의 서버 대상. 끝나고 1분 뒤에 시작)
//   3) DANGOL_IP_PER_DAY=5000 DANGOL_IP_NEW_PER_10MIN=500 npm run dev   ← 한 PC 에서 여러 기기를 흉내 내므로 IP 제한을 넉넉히 둔다
//   4) node --env-file=.env scripts/e2e-dangol.cjs
// 단골집·기기 확인 표·가게 이름 검색 캐시·오늘의 단골집 호출 기록을 비우고 시작한다(운영 DB 에는 쓰지 않도록 아래에서 막는다).
// 확인하는 것: 아는 집/모르는 집/헷갈리는 집, 익명 저장과 24시간 중복 방지, 첫 등록 배지, 빈 상태, 피드·랭킹·숨은 보석·비교 카드,
//   동 타일 지도(가짜 핀 없음), 이름 걸러내기·연속 등록 제한·관리자 숨김, 사장님 연결, GenRank 호출 수(화면 조회 0건),
//   메인 구성(첫 화면에 입력칸·조회 버튼·세 질문, 지도 → 다른 사람들 → 사장님 카드 순서, 사장님용 입구는 아래쪽에만)
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.E2E_BASE || "http://localhost:3000";
const MOCK = (process.env.GENRANK_BASE_URL || "").replace(/\/api\/v2\/?$/, "");
const SHOTS = process.env.E2E_SHOTS || "";
const SECRETS = [process.env.GENRANK_API_KEY, process.env.ANTHROPIC_API_KEY, process.env.SESSION_SECRET, process.env.ADMIN_PASSWORD].filter((s) => s && s.length >= 6);
const FAV_BUDGET = Number(process.env.GENRANK_DAILY_FAV || 10);
const FORBIDDEN = /언급률|인용|인덱스|엔티티|진단/;
const VIEW = { width: 390, height: 844 };
const GANGNAM = "11680";
const DONG = { 역삼1동: "1168064000", 역삼2동: "1168065000", 청담동: "1168056500", 대치1동: "1168060000", 세곡동: "1168070000" };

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

/** 지금 보이는 화면만 캡처한다(하단 고정 버튼 포함). 첫 화면에 무엇이 들어오는지 보여 줄 때 쓴다. */
async function shotView(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.addStyleTag({ content: `nextjs-portal{display:none!important}` });
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(300);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}
/** 첫 화면(스크롤 전)에 무엇이 들어오는지 잰다 */
const firstScreen = (page) => page.evaluate(() => {
  const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom) }; };
  const btn = document.querySelector('button[form="dangol-form"]');
  const bar = btn?.closest(".fixed")?.getBoundingClientRect();
  return {
    scrollY: window.scrollY, height: window.innerHeight, barTop: bar ? Math.round(bar.top) : null,
    h1: box("h1"), name: box('input[name="name"]'), cat: box('input[aria-label="업종 검색"]'), dong: box('select[name="dong"]'), button: box('button[form="dangol-form"]'),
    q2: box("[data-questions] a"), q3: box("#map-title"), map: box("#map svg"),
    order: ["#find", "#map", "#people", "[data-owner-entry]"].map((sel) => Math.round(document.querySelector(sel)?.getBoundingClientRect().top ?? -1)),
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
      small: [...document.querySelectorAll("main p, main li, main span, main a, main button")].filter((el) => visible(el) && el.children.length === 0 && el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) < 12).length,
    };
  });
  const bad = r.text.match(FORBIDDEN);
  check(`[디자인] ${label}: 어려운 용어 없음`, !bad, bad ? `"${bad[0]}"` : "");
  check(`[디자인] ${label}: 주 버튼은 하나, 높이 56px 이상`, r.primary.length === 1 && r.primary[0] >= 56, `높이 ${r.primary.join(", ") || "주 버튼 없음"}`);
  check(`[디자인] ${label}: 390px 에서 가로 넘침 없음`, r.overflow <= 0, `넘침 ${r.overflow}px`);
  check(`[디자인] ${label}: 오프화이트 배경 + Pretendard, 빨간색 없음, 12px 미만 글자 없음`, r.bg === "rgb(250, 248, 245)" && /Pretendard/.test(r.font) && r.reds === 0 && r.small === 0, `${r.bg} / 작은 글자 ${r.small}개`);
}

/** 내 단골집 조회. "saved" | "candidates" | "error" */
async function lookup(page, { name, cat = "미용실", sido = "11", sgg = GANGNAM, dong = "역삼1동" }) {
  await page.goto(BASE + "/");
  await page.fill('input[name="name"]', name);
  await page.getByRole("button", { name: cat, exact: true }).first().click();
  await page.selectOption('select[aria-label="지역 (시/도)"]', sido);
  await page.selectOption('select[aria-label="시/군/구"]', sgg);
  await page.waitForFunction(() => document.querySelectorAll('select[name="dong"] option').length > 1);
  await page.selectOption('select[name="dong"]', { label: dong });
  await sleep(1700); // 봇 차단: 폼을 받은 직후의 제출은 거절된다
  await page.click('button[form="dangol-form"]');
  return Promise.race([
    page.waitForURL(/\/dangol\/shop\//, { timeout: 20000 }).then(() => "saved"),
    page.waitForSelector("[data-dangol-candidates]", { timeout: 20000 }).then(() => "candidates"),
    page.waitForSelector("[data-dangol-error]", { timeout: 20000 }).then(() => "error"),
  ]);
}
const result = (page) => page.evaluate(() => {
  const t = (sel) => document.querySelector(sel)?.textContent?.trim() ?? null;
  return {
    id: location.pathname.split("/").pop(),
    status: document.querySelector("[data-dangol-status]")?.getAttribute("data-dangol-status") ?? null,
    title: t("[data-dangol-title]"), headline: t("[data-dangol-headline]"), brag: t("[data-dangol-brag]"), rank: t("[data-dangol-rank]"),
    badge: t("[data-first-badge]"), review: t("[data-dangol-review]"), facts: t("[data-dangol-facts]"),
    lookups: Number(document.querySelector("[data-dangol-lookups]")?.getAttribute("data-dangol-lookups")),
    again: !!document.querySelector("[data-dangol-again]"),
    shareCta: t("[data-share-cta]"), mine: document.querySelector('[data-mine="1"]')?.getAttribute("data-tile") ?? null,
    owner: [...document.querySelectorAll("[data-owner-link]")].pop()?.getAttribute("href") ?? null, // 화면 맨 아래의 링크
    text: document.body.innerText,
  };
});
const tiles = (page) => page.$$eval("[data-tile]", (ts) => Object.fromEntries(ts.map((t) => [t.getAttribute("data-tile"), { count: Number(t.getAttribute("data-count")), level: Number(t.getAttribute("data-level")), ranked: t.getAttribute("data-ranked") === "1", fill: getComputedStyle(t).fill, stroke: getComputedStyle(t).stroke }])));

(async () => {
  // ── 준비 ──
  await prisma.dangolShop.deleteMany({});
  await prisma.dangolGuard.deleteMany({});
  await prisma.entitySearchCache.deleteMany({});
  await prisma.apiCallLog.deleteMany({ where: { purpose: { startsWith: "fav:" } } });
  await mockMode("ok");
  const hairCat = await prisma.category.findFirst({ where: { nameKo: "미용실" } });
  if (!hairCat || !(await prisma.categoryCache.findUnique({ where: { categoryKey: hairCat.key } }))) {
    console.error("미용실 캐시가 없습니다. 먼저 `npm run seed` 를 모의 서버 대상으로 실행하세요."); process.exit(2);
  }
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
  check("[메인] 헤드라인 'AI는 내 단골집을 알까?' + 입력 폼(가게 이름·업종·시/도·시/군/구·동)", (await page.innerText("h1")) === "AI는 내 단골집을 알까?" && (await page.locator('input[name="name"]').count()) === 1 && (await page.locator('select[name="dong"]').count()) === 1);
  let fs0 = await firstScreen(page);
  check("[메인] 첫 화면에서 스크롤 없이 입력칸(이름·업종·지역)과 조회 버튼이 보임", fs0.scrollY === 0 && fs0.h1.top >= 0 && fs0.name.top > 0 && fs0.dong.bottom <= fs0.barTop && fs0.button.bottom <= fs0.height && (await page.innerText('button[form="dangol-form"]')).trim() === "내 단골집 찍어보기", `동 선택칸 하단 ${fs0.dong.bottom}px / 버튼 ${fs0.button.top}~${fs0.button.bottom}px / 화면 ${fs0.height}px`);
  check("[메인] 세 가지 질문이 첫 화면에 보임 (내 단골집 / 다른 사람들 / 지도)", /안다면 뭐라고 알까\?/.test(await page.innerText("[data-main-sub]")) && (await page.innerText("[data-questions]")).trim() === "다른 사람들 단골집은 어디일까?" && fs0.q2.bottom <= fs0.barTop && (await page.innerText("#map-title")) === "단골집은 어디에 모여 있을까?" && fs0.q3.bottom <= fs0.barTop, `질문2 ${fs0.q2.top}px / 질문3 ${fs0.q3.top}px / 고정 버튼 ${fs0.barTop}px`);
  check("[메인] 첫 화면에 지도가 걸쳐 보임", fs0.map.top < fs0.barTop - 60, `지도 시작 ${fs0.map.top}px / 고정 버튼 ${fs0.barTop}px`);
  await page.setViewportSize({ width: 360, height: 640 });
  const small = await firstScreen(page);
  check("[메인] 작은 휴대폰(360×640)에서도 스크롤 없이 입력칸과 조회 버튼이 보임", small.dong.bottom <= small.barTop && small.button.bottom <= small.height && (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, `동 선택칸 하단 ${small.dong.bottom}px / 고정 버튼 ${small.barTop}px`);
  await page.setViewportSize(VIEW);
  check("[메인] 구성 순서: 입력 → 지도 → 다른 사람들 단골집 → 사장님 카드", fs0.order.every((y, i) => y >= 0 && (i === 0 || y > fs0.order[i - 1])), fs0.order.join(" < "));
  check("[메인] 사장님용 입구는 위쪽에 없고 맨 아래 카드에만 있음", (await page.locator('header a[href^="/owner"]').count()) === 0 && (await page.locator("[data-owner-entry]").count()) === 1);
  const ownerCard = (await page.innerText("[data-owner-entry]")).replace(/\s+/g, " ");
  check("[메인] 사장님 카드: '가게 사장님이신가요?' + 기존 문구 그대로 + 확인 시작 버튼", /가게 사장님이신가요\?/.test(ownerCard) && /AI에게 추천을 물으면, 사장님 가게 대신 다른 가게 이름이 나옵니다\./.test(ownerCard) && (await page.getAttribute("[data-owner-start]", "href")) === "/owner#check", ownerCard.slice(0, 80));
  check("[빈 상태] 피드: '아직 아무도 단골집을 안 찍었어요. 첫 번째로 찍어보세요'", (await page.locator('[data-feed="empty"]').count()) === 1 && /아직 아무도 단골집을 안 찍었어요\.\s*첫 번째로 찍어보세요/.test(body));
  check("[빈 상태] 저장 안내: 가게 이름·업종·동만 저장, 누가 찍었는지는 저장하지 않음", (await page.innerText("[data-dangol-privacy]")) === "가게 이름·업종·동만 저장해요. 누가 찍었는지는 저장 안 해요.");
  let t = await tiles(page);
  check("[빈 상태] 메인 지도: 전국 시·도 타일 16개, 전부 '아직 아무도 안 찍은 동네'", (await page.getAttribute("[data-main-map]", "data-main-map")) === "nation" && Object.keys(t).length === 16 && Object.values(t).every((x) => x.count === 0 && x.level === 0) && /전국 3,559개 동 · 아직 아무도 안 찍은 동네/.test(await page.innerText("[data-main-map-note]")) && /아직 아무도 안 찍은 동네/.test(await page.innerText("[data-map-legend]")), (await page.innerText("[data-main-map-note]")).trim());
  check("[빈 상태] 메인 지도: 첫 조회자 배지 안내", /우리 동네 첫 단골집을 찍으면 ‘○○동 첫 단골 등록’ 배지를 받아요/.test(await page.innerText("[data-main-map-empty]")));
  check("[빈 상태] 메인 랭킹·숨은 보석: 가짜 항목 없이 비어 있다고 안내", (await page.getAttribute("[data-ranking]", "data-ranking")) === "empty" && /아직 1위 자리가 비어 있어요/.test(await page.innerText("[data-ranking]")) && (await page.locator("[data-shop-list]").count()) === 0 && (await page.getAttribute("[data-gems]", "data-gems")) === "0" && /아직 숨은 보석이 없어요/.test(body));
  await design(page, "메인(빈 상태)");
  await shotView(page, "main-01-empty-first-screen");
  await shot(page, "main-02-empty-full");
  await shot(page, "main-03-empty-people", "#people");

  await page.goto(BASE + "/dangol/people");
  body = await text(page);
  check("[빈 상태] 다른 사람들 화면: 랭킹 자리는 비어 있다고 안내", (await page.getAttribute("[data-ranking]", "data-ranking")) === "empty" && /아직 1위 자리가 비어 있어요/.test(body) && (await page.locator("[data-shop-list]").count()) === 0);
  check("[빈 상태] 숨은 보석: 비어 있다고 안내", (await page.getAttribute("[data-gems]", "data-gems")) === "0" && /아직 숨은 보석이 없어요/.test(body));
  const emptyDuels = await page.$$eval("[data-duel]", (ds) => ds.map((d) => ({ dangol: d.getAttribute("data-duel-dangol"), text: d.innerText })));
  check("[빈 상태] 비교 카드: AI 1위만 보여 주고 '사람들 단골 1위는 아직 정해지지 않았어요'", emptyDuels.length >= 1 && emptyDuels.every((d) => d.dangol === "0" && /AI 1위/.test(d.text) && /사람들 단골 1위는 아직 정해지지 않았어요/.test(d.text) && /출처: GenRank\.com/.test(d.text) && /전국 기준/.test(d.text)), `${emptyDuels.length}개 업종`);
  check("[빈 상태] 비교 카드의 AI 1위는 저장된 순위 자료의 1위", emptyDuels.some((d) => /미용실/.test(d.text) && /가상헤어 본점/.test(d.text)));
  await design(page, "다른 사람들(빈 상태)");
  await shot(page, "dangol-03-people-empty");

  await page.goto(BASE + "/dangol/map");
  t = await tiles(page);
  check("[빈 상태] 큰 지도(전국): 시·도 타일 16개, 전부 비어 있음", Object.keys(t).length === 16 && Object.values(t).every((x) => x.count === 0 && x.level === 0), `${Object.keys(t).length}개`);
  check("[빈 상태] 지도 안내: '3,559개 동이 모두 아직 아무도 안 찍은 동네'", /3,559개 동이 모두 ‘아직 아무도 안 찍은 동네’예요/.test(await page.innerText("[data-map-stats]")), (await page.innerText("[data-map-stats]")).replace(/\s+/g, " "));
  await page.goto(BASE + `/dangol/map?r=${GANGNAM}`);
  t = await tiles(page);
  check("[빈 상태] 강남구 동 타일 22개, 전부 비어 있음", Object.keys(t).length === 22 && Object.values(t).every((x) => x.count === 0));
  await page.click(`[data-tile="${DONG.청담동}"]`);
  await page.waitForSelector(`[data-dong-panel="${DONG.청담동}"]`);
  const emptyPanel = await page.innerText("[data-dong-panel]");
  check("[빈 상태] 빈 동을 누르면 '아직 아무도 안 찍은 동네' + '첫 단골 등록' 안내와 찍기 버튼", /청담동 · 아직 아무도 안 찍은 동네/.test(emptyPanel) && /청담동 첫 단골 등록/.test(emptyPanel) && (await page.getAttribute("[data-first-cta]", "href")) === `/?dong=${DONG.청담동}#find`);
  await shot(page, "dangol-04-map-dong-empty");
  await page.click("[data-first-cta]");
  await page.waitForURL(/\/\?dong=/);
  await page.waitForFunction(() => document.querySelector('select[name="dong"]')?.value?.length === 10);
  check("[빈 상태] '첫 단골집 찍기' → 메인 입력칸에 그 동이 미리 선택됨", (await page.inputValue('select[name="dong"]')) === DONG.청담동 && (await page.inputValue('select[aria-label="시/군/구"]')) === GANGNAM && /서울 강남구 청담동에 찍으려는 중/.test(await page.innerText("[data-main-sub]")));
  check("[빈 상태] 그때 메인 지도는 그 동네(강남구 동 타일)를 보여 주고 그 동을 골라 둠", (await page.getAttribute("[data-main-map]", "data-main-map")) === GANGNAM && (await page.getAttribute("[data-dong-panel]", "data-dong-panel")) === DONG.청담동 && Object.keys(await tiles(page)).length === 22);
  // 같은 화면 안에서 다른 동을 고르면(주소만 바뀜) 입력칸도 따라 바뀐다
  await page.click(`[data-tile="${DONG.세곡동}"]`);
  await page.waitForSelector(`[data-dong-panel="${DONG.세곡동}"] [data-first-cta]`);
  await page.fill('input[name="name"]', "입력해 둔 이름");
  await page.click("[data-first-cta]");
  await page.waitForFunction((code) => document.querySelector('select[name="dong"]')?.value === code, DONG.세곡동);
  check("[메인] 지도에서 다른 동의 '첫 단골집 찍기'를 누르면 지역만 바뀌고 입력한 이름은 그대로", (await page.inputValue('select[name="dong"]')) === DONG.세곡동 && (await page.inputValue('input[name="name"]')) === "입력해 둔 이름");
  await page.goto(BASE + `/dangol?dong=${DONG.청담동}`);
  check("[주소] 예전 주소 /dangol 은 메인으로 보냄 (고른 동은 유지)", new URL(page.url()).pathname === "/" && new URL(page.url()).searchParams.get("dong") === DONG.청담동, page.url().replace(BASE, ""));
  check("[호출] 화면을 보는 것만으로는 GenRank 를 호출하지 않음 (빈 상태 화면들)", (await calls()) === before, `호출 ${(await calls()) - before}건`);

  // ════ 1. 아는 집 (순위 목록에 있는 이름: 호출 0건) ════
  before = await calls();
  check("[아는 집] 조회 결과가 저장되고 결과 화면으로 이동", (await lookup(page, { name: "모의 살롱", dong: "역삼1동" })) === "saved");
  let r = await result(page);
  const knownId = r.id;
  check("[아는 집] 순위·칭호·한줄평", r.status === "known" && r.title === "AI도 인정한 단골집" && r.headline === "AI가 아는 집이에요." && r.rank === "미용실 전국 2위" && /AI가 미용실 추천에서 손꼽는 집/.test(r.review || ""), `${r.title} / ${r.rank} / ${r.review}`);
  check("[아는 집] 한줄평은 '저희가 붙인 풀이'라고 밝히고, AI가 한 말처럼 쓰지 않음", /한줄평은 GenRank 순위와 횟수를 보고 저희가 붙인 풀이예요\. AI가 직접 한 말이 아니에요\./.test(r.text) && !/로 알고 있어요|라고 (말|소개|설명)/.test(r.text));
  check("[아는 집] 출처 GenRank.com · 기준 주차 · 전국 기준 표기", /출처: GenRank\.com/.test(r.text) && /기준 주차 2026-12-13/.test(r.text) && /전국 기준/.test(r.text));
  check("[아는 집] 순위 목록의 이름이면 GenRank 호출 0건", (await calls()) === before);
  check("[첫 등록 배지] 그 동에 처음 찍힌 단골집: '역삼1동 첫 단골 등록'", r.badge === "역삼1동 첫 단골 등록", r.badge || "배지 없음");
  check("[지도] 조회 직후 내 동 타일 강조 + '내 단골집이 지도에 떴어요' 버튼", r.mine === DONG.역삼1동 && r.shareCta === "내 단골집이 지도에 떴어요" && /굵은 테두리: 내 단골집이 찍힌 역삼1동/.test(r.text), `${r.mine} / ${r.shareCta}`);
  check("[조회 횟수] 처음 찍으면 1번", r.lookups === 1 && !r.again);
  await design(page, "단골집 결과(아는 집)");
  await shot(page, "dangol-05-result-known");
  const card = await page.request.get(`${BASE}/dangol/shop/${knownId}/card`);
  check("[공유 카드] PNG 이미지로 만들어짐", card.status() === 200 && /image\/png/.test(card.headers()["content-type"] || "") && (await card.body()).length > 20000, `${card.status()} ${(await card.body()).length}B`);
  const row1 = await prisma.dangolShop.findUnique({ where: { id: knownId } });
  check("[저장] 순위 목록의 표기대로 저장(띄어쓰기만 다른 이름은 같은 가게)", row1.name === "모의살롱" && row1.regionCode === DONG.역삼1동 && row1.categoryKey === hairCat.key && row1.lookups === 1 && row1.firstInDong === true);

  // ════ 2. 모르는 집 (가게 이름 검색 1회) ════
  before = await calls();
  check("[모르는 집] 저장되고 결과 화면으로 이동", (await lookup(page, { name: "달빛머리방", dong: "청담동" })) === "saved");
  r = await result(page);
  const unknownId = r.id;
  check("[모르는 집] 'AI는 이 가게를 아직 몰라요. 당신만 아는 집이에요.' (자랑하는 말투)", r.status === "unknown" && r.headline === "AI는 이 가게를 아직 몰라요." && r.brag === "당신만 아는 집이에요." && r.title === "나만 아는 단골집", `${r.title} / ${r.headline} ${r.brag}`);
  check("[모르는 집] 순위를 지어내지 않음", r.rank === null && !/전국 \d+위/.test(r.text.split("다른 사람들")[0].split("내 단골집이 지도에 떴어요")[0]));
  check("[모르는 집] 첫 등록 배지: '청담동 첫 단골 등록'", r.badge === "청담동 첫 단골 등록");
  check("[호출] 순위 목록에 없는 이름은 가게 이름 검색 1회만", (await calls()) - before === 1, `호출 ${(await calls()) - before}건`);
  check("[사장님 연결] 결과 하단 링크 문구", /이 가게 사장님이신가요\? AI가 모르는 단골집, 알리는 방법이 있어요/.test(r.text) && r.owner === `/owner?name=${encodeURIComponent("달빛머리방")}&cat=${hairCat.key}#check`, r.owner);
  await design(page, "단골집 결과(모르는 집)");
  await shot(page, "dangol-06-result-unknown-first-badge");
  if (SHOTS) fs.writeFileSync(path.join(SHOTS, "dangol-share-card-first-badge.png"), await (await page.request.get(`${BASE}/dangol/shop/${unknownId}/card`)).body());

  // 5곳 미만: 랭킹 대신 "지금 막 등록된 단골집"
  await page.goto(BASE + "/");
  await page.waitForLoadState("networkidle");
  const freshMain = await page.evaluate(() => ({
    fresh: document.querySelector('[data-people="feed"]')?.getAttribute("data-fresh"), title: document.querySelector("#feed-title")?.textContent.trim(),
    ranking: document.querySelector("[data-ranking]")?.getAttribute("data-ranking"), note: document.querySelector("[data-ranking-note]")?.textContent.trim() ?? "",
    feed: [...document.querySelectorAll('[data-feed="list"] [data-feed-name]')].map((e) => e.textContent.trim()), ranked: document.querySelectorAll("[data-ranking] [data-shop-list]").length,
    map: document.querySelector("[data-main-map]")?.getAttribute("data-main-map"), mapNote: document.querySelector("[data-main-map-note]")?.textContent.trim(), panel: document.querySelector("[data-dong-panel]")?.getAttribute("data-dong-panel"),
  }));
  check("[랭킹] 5곳 미만이면 랭킹 대신 '지금 막 등록된 단골집'을 보여 줌 (순위는 매기지 않음)", freshMain.fresh === "1" && freshMain.title === "지금 막 등록된 단골집" && freshMain.ranking === "fresh" && freshMain.ranked === 0 && /아직 2곳이라 순위는 매기지 않았어요/.test(freshMain.note) && freshMain.feed.join(",") === "달빛머리방,모의살롱", `${freshMain.title} / ${freshMain.feed.join(", ")} / ${freshMain.note}`);
  check("[메인 지도] 단골집이 찍히면 가장 많이 찍힌 동네(서울 강남구)를 동 타일로 보여 줌", freshMain.map === GANGNAM && /지금 가장 많이 찍힌 동네 · 서울 강남구/.test(freshMain.mapNote || "") && [DONG.역삼1동, DONG.청담동].includes(freshMain.panel), `${freshMain.mapNote} / 고른 동 ${freshMain.panel}`);
  await shot(page, "main-04-fresh-people", "#people");
  await page.goto(BASE + "/dangol/people");
  body = await text(page);
  check("[랭킹] 다른 사람들 화면도 같은 규칙: '지금 막 등록된 단골집' 2곳, 순위 번호 없음", (await page.getAttribute("[data-ranking]", "data-ranking")) === "fresh" && /지금 막 등록된 단골집/.test(body) && (await page.locator('[data-feed="list"] li').count()) === 2 && (await page.locator('[aria-label^="단골 "]').count()) === 0);

  // ════ 3. 중복 방지 ════
  before = await calls();
  await lookup(page, { name: "달빛머리방", dong: "청담동" });
  r = await result(page);
  check("[중복 방지] 같은 기기가 24시간 안에 다시 조회하면 횟수가 오르지 않음", r.id === unknownId && r.lookups === 1 && r.again, `${r.lookups}번`);
  check("[호출] 다시 조회해도 캐시를 써서 호출 0건", (await calls()) === before);
  const b = await device(browser); // 기기 B
  await lookup(b.page, { name: "달빛 머리방", dong: "청담동" });
  r = await result(b.page);
  check("[횟수 쌓임] 다른 기기가 같은 가게를 조회하면 +1 (호출은 캐시로 0건)", r.id === unknownId && r.lookups === 2 && !r.again && (await calls()) === before, `${r.lookups}번`);
  check("[첫 등록 배지] 같은 가게를 다른 사람이 찍어도 배지는 그대로", r.badge === "청담동 첫 단골 등록");
  // 같은 동의 두 번째 가게에는 배지가 없다
  await lookup(b.page, { name: "우리동네가위", dong: "청담동" });
  r = await result(b.page);
  check("[첫 등록 배지] 그 동의 두 번째 단골집에는 배지 없음", r.badge === null && r.status === "unknown");

  // 저장 구조: 누가 조회했는지는 남지 않는다
  const cols = await prisma.$queryRaw`select table_name, column_name from information_schema.columns where table_name in ('dangol_shops','dangol_guards') order by 1, ordinal_position`;
  const shopCols = cols.filter((c) => c.table_name === "dangol_shops").map((c) => c.column_name);
  const guardCols = cols.filter((c) => c.table_name === "dangol_guards").map((c) => c.column_name);
  check("[저장 구조] 단골집 표에는 가게 이름·업종·동·AI 상태·조회 횟수만 (연락처·IP·기기 값 없음)", shopCols.length > 0 && !shopCols.some((c) => /ip|device|token|user|contact|phone|email|cookie|agent/i.test(c)), shopCols.join(", "));
  const tokens = [...(await a.ctx.cookies()), ...(await b.ctx.cookies())].filter((c) => c.name === "gr_dev");
  const guards = await prisma.dangolGuard.findMany();
  check("[저장 구조] 기기 값은 쿠키(httpOnly)에만 있고, 서버에는 되돌릴 수 없는 해시만 남음", tokens.length === 2 && tokens.every((c) => c.httpOnly) && guardCols.join(",") === "key,count,expires_at" && guards.length > 0 && guards.every((g) => /^[vr]:[A-Za-z0-9_-]{20,}$/.test(g.key) && !tokens.some((c) => g.key.includes(c.value))), `${guards.length}행 · ${guardCols.join(", ")}`);
  check("[저장 구조] 중복 확인 기록은 24시간 뒤 만료", guards.filter((g) => g.key.startsWith("v:")).every((g) => { const h = (g.expiresAt.getTime() - Date.now()) / 3600e3; return h > 23 && h <= 24.1; }));

  // ════ 4. 헷갈리는 집 ════
  before = await calls();
  check("[헷갈리는 집] 이름이 비슷한 가게가 있으면 저장하지 않고 후보를 보여 줌", (await lookup(page, { name: "가상헤어", dong: "대치1동" })) === "candidates");
  const cands = await page.$$eval("[data-pick]", (els) => els.map((e) => e.innerText.replace(/\s+/g, " ").trim()));
  check("[헷갈리는 집] '혹시 이 가게인가요?' + 후보(이름·업종·전국 순위) + '이 중에 없어요'", /혹시 이 가게인가요\?/.test(await page.innerText("[data-dangol-candidates]")) && cands.some((c) => /가상헤어 본점/.test(c) && /전국 1위/.test(c)) && cands.some((c) => /이 중에 없어요/.test(c)), cands.join(" | "));
  check("[헷갈리는 집] 고르기 전에는 저장하지 않음", (await prisma.dangolShop.count({ where: { regionCode: DONG.대치1동 } })) === 0);
  await design(page, "헷갈리는 집 후보");
  await shot(page, "dangol-07-candidates");
  await page.click('[data-pick^="ent:"]');
  await page.waitForURL(/\/dangol\/shop\//, { timeout: 20000 });
  r = await result(page);
  check("[헷갈리는 집] 후보를 고르면 그 가게로 저장 (아는 집 · 전국 1위)", r.status === "known" && r.rank === "미용실 전국 1위" && /가상헤어 본점/.test(r.text) && r.badge === "대치1동 첫 단골 등록", `${r.rank} / ${r.badge}`);
  check("[호출] 후보를 보여 줄 때 검색 1회, 고를 때는 0건", (await calls()) - before === 1, `호출 ${(await calls()) - before}건`);
  await lookup(b.page, { name: "가상헤어", dong: "대치1동" });
  await b.page.click('[data-pick="none"]');
  await b.page.waitForURL(/\/dangol\/shop\//, { timeout: 20000 });
  r = await result(b.page);
  check("[헷갈리는 집] '이 중에 없어요'를 고르면 입력한 이름 그대로, 모르는 집으로 저장", r.status === "unknown" && r.badge === null && (await prisma.dangolShop.count({ where: { regionCode: DONG.대치1동 } })) === 2);
  // 이름은 등록돼 있지만 순위 목록에는 없는 가게
  await lookup(b.page, { name: "골목미용실", dong: "역삼2동" });
  r = await result(b.page);
  check("[아는 집] 순위에는 없지만 이름은 아는 집: 순위를 지어내지 않고 받은 횟수만 보여 줌", r.status === "known" && r.title === "아는 사람은 아는 집" && r.rank === "미용실 상위 5곳 안에는 아직 없어요" && /10번 중 3번/.test(r.facts || "") && /질문은 6개/.test(r.facts || ""), `${r.title} / ${r.rank} / ${r.facts}`);

  // ════ 5. 장난·조작 방지 ════
  before = await calls();
  const shopsBefore = await prisma.dangolShop.count();
  const c = await device(browser);
  const blocked = [];
  for (const name of ["씨발미용실", "대출 문의 환영", "미용실 010-1234-5678", "ㅋㅋㅋㅋ"]) blocked.push([await lookup(c.page, { name }), await c.page.locator("[data-dangol-error]").innerText().catch(() => "")]);
  check("[방지] 욕설·광고 문구가 든 이름은 등록을 막고 안내", blocked.slice(0, 2).every(([k, m]) => k === "error" && /욕설이나 광고 문구가 들어간 이름은 단골집으로 올릴 수 없어요/.test(m)), blocked[0][1]);
  check("[방지] 연락처·장난 입력도 받지 않음 (저장 0건, 호출 0건)", blocked.slice(2).every(([k]) => k === "error") && (await prisma.dangolShop.count()) === shopsBefore && (await calls()) === before, blocked.slice(2).map((x) => x[1]).join(" / "));
  await shot(c.page, "dangol-08-name-blocked");

  // ════ 6. 호출을 못 하는 날에도 등록은 된다 ════
  await mockMode("429");
  before = await calls();
  await lookup(c.page, { name: "구름머리방", dong: "세곡동" });
  r = await result(c.page);
  check("[429] 재시도 없이 1회만 시도하고, '확인 전'으로 저장", (await calls()) - before === 1 && r.status === "unchecked" && r.title === "아직 확인 전인 단골집" && /AI가 자주 추천하는 미용실 상위 5곳에는 없어요/.test(r.headline || "") && r.badge === "세곡동 첫 단골 등록", `호출 ${(await calls()) - before}건 / ${r.headline}`);
  check("[429] 모른다고 단정하지 않음", !/아직 몰라요/.test(r.headline || "") && /당신만 아는 집일지도 몰라요/.test(r.brag || ""));
  await mockMode("ok");
  const usedFav = await prisma.apiCallLog.count({ where: { purpose: { startsWith: "fav:" } } });
  await prisma.apiCallLog.createMany({ data: Array.from({ length: Math.max(0, FAV_BUDGET - usedFav) }, () => ({ provider: "genrank", endpoint: "e2e", purpose: "fav:e2e-fill", status: 200 })) });
  before = await calls();
  await lookup(c.page, { name: "노을미용실", dong: "세곡동" });
  r = await result(c.page);
  check(`[예산] 단골집 조회 몫(하루 ${FAV_BUDGET}건)을 다 쓰면 호출 0건, 순위 자료로만 확인`, (await calls()) === before && r.status === "unchecked", `오늘 단골집 조회 호출 ${usedFav}건 사용 후 소진`);
  await lookup(c.page, { name: "테스트커트", dong: "세곡동" });
  r = await result(c.page);
  check("[예산] 몫을 다 써도 순위 목록에 있는 가게는 아는 집으로 확인 (호출 0건)", (await calls()) === before && r.status === "known" && r.rank === "미용실 전국 3위");
  await prisma.apiCallLog.deleteMany({ where: { purpose: "fav:e2e-fill" } });

  // 연속 등록 제한: 기기 C 는 지금까지 3곳을 찍었다(막힌 이름은 세지 않는다)
  const burst = [];
  for (const name of ["샘플헤어", "예시미용실", "가상헤어 본점", "모의살롱"]) {
    const k = await lookup(c.page, { name, dong: "세곡동" });
    burst.push(k === "error" ? await c.page.locator("[data-dangol-error]").innerText() : k);
  }
  check("[방지] 같은 기기에서 짧은 시간에 연속 등록하면 잠시 막음 (10분에 5곳까지)", burst[0] === "saved" && burst[1] === "saved" && /짧은 시간에 여러 곳을 찍으셨어요/.test(burst[2]) && /짧은 시간에 여러 곳을 찍으셨어요/.test(burst[3]), burst.join(" | "));
  check("[방지] 막힌 등록은 저장되지 않음", (await prisma.dangolShop.count({ where: { regionCode: DONG.세곡동 } })) === 5, `세곡동 ${await prisma.dangolShop.count({ where: { regionCode: DONG.세곡동 } })}곳`);
  check("[방지] 다른 기기는 계속 찍을 수 있음", (await lookup(b.page, { name: "샘플헤어", dong: "역삼2동" })) === "saved");

  // ════ 7. 메인: 다른 사람들 단골집 (자료 있음) ════
  before = await calls();
  const total = await prisma.dangolShop.count();
  await page.goto(BASE + "/");
  await page.waitForLoadState("networkidle");
  const feed = await page.$$eval('[data-feed="list"] li', (lis) => lis.map((li) => ({ line: li.querySelector("[data-feed-line]")?.textContent.trim(), name: li.querySelector("[data-feed-name]")?.textContent.trim(), ai: li.querySelector("[data-ai]")?.textContent.trim() })));
  check("[피드] 방금 찍힌 순서로, '방금 서울 강남구 역삼2동에서 단골집이 등록됐어요' + 가게 이름 + AI 인식 상태", feed.length === 5 && feed[0].name === "샘플헤어" && feed[0].line === "방금 서울 강남구 역삼2동에서 단골집이 등록됐어요" && feed.every((f) => /AI가 아는 집|AI가 아직 모르는 집|아직 확인 전인 집/.test(f.ai || "")), `${feed[0]?.line} · ${feed[0]?.name} · ${feed[0]?.ai}`);
  check("[피드] 누가 찍었는지는 보이지 않음(지역·가게 이름·업종·AI 상태만)", !/님|회원|아이디|\d{2,3}\.\d{1,3}\.\d{1,3}/.test(await page.innerText('[data-feed="list"]')) && (await page.innerText("#feed-title")) === "방금 찍힌 단골집");
  check("[메인] 지금까지 찍힌 곳 수 표시", new RegExp(`지금까지 ${total}곳`).test(await page.innerText("[data-dangol-stats]")), await page.innerText("[data-dangol-stats]"));
  const mainRank = await page.$$eval("[data-ranking] [data-shop-list] li", (lis) => lis.map((li) => li.innerText.replace(/\s+/g, " ").trim()));
  check("[메인] 단골 랭킹: 조회 횟수가 많은 순서로 5곳", (await page.getAttribute("[data-ranking]", "data-ranking")) === "rank" && mainRank.length === 5 && /^1 달빛머리방 .*2 번 찍힘$/.test(mainRank[0]), mainRank[0]);
  const mainGems = await page.$$eval("[data-gems] [data-shop-list] li", (lis) => lis.map((li) => li.innerText.replace(/\s+/g, " ").trim()));
  check("[메인] 숨은 보석: AI는 모르는데 여러 번 찍힌 집", mainGems.length === 1 && /달빛머리방/.test(mainGems[0]) && /AI가 아직 모르는 집/.test(mainGems[0]) && /AI는 아직 모르는데, 단골들이 여러 번 찍은 집이에요/.test(await page.innerText("[data-gems]")), mainGems.join(" | "));
  check("[메인] '더 보기'는 다른 사람들 화면으로", (await page.getAttribute("[data-people-more]", "href")) === "/dangol/people");
  fs0 = await firstScreen(page);
  check("[메인] 자료가 쌓여도 첫 화면에 입력칸·조회 버튼·세 질문·지도가 보임", fs0.dong.bottom <= fs0.barTop && fs0.button.bottom <= fs0.height && fs0.q2.bottom <= fs0.barTop && fs0.q3.bottom <= fs0.barTop && fs0.map.top < fs0.barTop - 60, `동 선택칸 하단 ${fs0.dong.bottom}px / 지도 시작 ${fs0.map.top}px / 고정 버튼 ${fs0.barTop}px`);
  // 메인 지도: 가장 많이 찍힌 시군구의 동 타일
  t = await tiles(page);
  const byDongMain = Object.fromEntries((await prisma.dangolShop.groupBy({ by: ["regionCode"], _count: true })).map((g) => [g.regionCode, g._count]));
  check("[메인 지도] 동 단위 타일: 찍힌 단골집 수가 DB 와 같고, 많을수록 진한 색", (await page.getAttribute("[data-main-map]", "data-main-map")) === GANGNAM && Object.keys(t).length === 22 && Object.entries(t).every(([k, v]) => v.count === (byDongMain[k] || 0)) && t[DONG.세곡동].level > t[DONG.청담동].level && t[DONG.청담동].level > t[DONG.역삼1동].level && t["1168051000"].level === 0);
  check("[메인 지도] AI 순위권 가게가 찍힌 동은 주황 테두리 + 범례", t[DONG.역삼1동].ranked && t[DONG.역삼1동].stroke === "rgb(238, 108, 47)" && !t[DONG.청담동].ranked && /주황 테두리: AI 순위권\(전국 10위 안\) 가게가 찍힌 동/.test(await page.innerText("#map [data-map-legend]")) && /아직 아무도 안 찍은 동네/.test(await page.innerText("#map [data-map-legend]")));
  check("[메인 지도] 가짜 핀이 없음 (타일은 경계 도형뿐) + 위치는 표시하지 않는다는 안내", (await page.locator("#map svg circle, #map svg image, #map svg use").count()) === 0 && /가게의 정확한 위치는 표시하지 않아요/.test(await page.innerText("#map [data-map-legend]")));
  check("[메인 지도] 처음에는 가장 많이 찍힌 동(세곡동)의 목록을 보여 줌", (await page.getAttribute("[data-dong-panel]", "data-dong-panel")) === DONG.세곡동 && (await page.locator("[data-dong-list] li").count()) === 5);
  await page.click(`#map [data-tile="${DONG.청담동}"]`);
  await page.waitForSelector(`[data-dong-panel="${DONG.청담동}"] [data-dong-list]`);
  const mainList = await page.$$eval("[data-dong-list] li", (lis) => lis.map((li) => ({ text: li.innerText.replace(/\s+/g, " ").trim(), ai: li.querySelector("[data-ai]")?.getAttribute("data-ai") })));
  check("[메인 지도] 타일을 누르면 그 동네 단골집 목록과 AI 인식 상태(안다/모른다)", mainList.length === 2 && /달빛머리방/.test(mainList[0].text) && mainList[0].ai === "unknown" && /AI가 아직 모르는 집/.test(mainList[0].text), mainList.map((x) => x.text).join(" | "));
  await page.click(`#map [data-tile="${DONG.역삼1동}"]`);
  await page.waitForSelector(`[data-dong-panel="${DONG.역삼1동}"] [data-dong-list]`);
  check("[메인 지도] 아는 집은 'AI가 아는 집' + 전국 순위, 출처·기준 주차 표기", (await page.getAttribute("[data-dong-list] [data-ai]", "data-ai")) === "known" && /모의살롱 AI가 아는 집 미용실 · 전국 2위/.test((await page.innerText("[data-dong-list]")).replace(/\s+/g, " ")) && /출처: GenRank\.com · 기준 주차 2026-12-13/.test(await page.innerText("#map")) && /전국 기준/.test(await page.innerText("#map")));
  check("[메인 지도] 글자 목록에는 단골집이 찍힌 동만 + 큰 지도로 가는 길", (await page.locator("#map [data-chip]").count()) === Object.keys(byDongMain).length && (await page.getAttribute("[data-main-map-more]", "href")) === `/dangol/map?r=${GANGNAM}`, `${await page.locator("#map [data-chip]").count()}개 동`);
  await design(page, "메인(자료 있음)");
  await page.goto(BASE + "/");
  await shotView(page, "main-05-first-screen");
  await shot(page, "main-06-full");
  await shot(page, "main-07-map", "#map");
  await shot(page, "main-08-people-feed-ranking", "#people");
  await shot(page, "main-09-owner-card", "[data-owner-entry]");
  await shot(page, "dangol-10-feed-list", '[data-feed="list"]');
  const api = await (await page.request.get(`${BASE}/api/dangol/feed`)).json();
  check("[피드] 응답에는 가게 이름·업종·지역·상태·횟수만 들어 있음", api.items.length > 0 && api.items.every((i) => Object.keys(i).every((k) => !/ip|device|token|contact|user/i.test(k))), Object.keys(api.items[0] || {}).join(", "));

  await page.goto(BASE + "/dangol/people");
  body = await text(page);
  const ranking = await page.$$eval("[data-ranking] [data-shop-list] li", (lis) => lis.map((li) => li.innerText.replace(/\s+/g, " ").trim()));
  check("[랭킹] 5곳 이상이면 '단골 랭킹': 조회 횟수가 많은 순서", (await page.getAttribute("[data-ranking]", "data-ranking")) === "rank" && /단골 랭킹/.test(body) && /^1 달빛머리방 .*2 번 찍힘$/.test(ranking[0]) && ranking.length === Math.min(10, total), ranking[0]);
  check("[랭킹] 단골 순서와 AI 순위를 구분해 적음", /AI 순위와는 다른, 찍힌 횟수 순서예요/.test(body) && ranking.some((x) => /모의살롱/.test(x) && /AI가 아는 집 전국 2위/.test(x)));
  const gems = await page.$$eval("[data-gems] [data-shop-list] li", (lis) => lis.map((li) => li.innerText.replace(/\s+/g, " ").trim()));
  check("[숨은 보석] AI는 모르는데 여러 번 찍힌 집만 (아는 집·확인 전인 집은 빠짐)", (await page.getAttribute("[data-gems]", "data-gems")) === "1" && /달빛머리방/.test(gems[0]) && /AI가 아직 모르는 집/.test(gems[0]), gems.join(" | "));
  const duel = await page.$eval(`[data-duel="${hairCat.key}"]`, (d) => ({ dangol: d.getAttribute("data-duel-dangol"), text: d.innerText.replace(/\s+/g, " ") }));
  const others = await page.$$eval("[data-duel]", (ds) => ds.slice(1).map((d) => d.getAttribute("data-duel-dangol") + d.innerText));
  check("[비교 카드] 미용실: AI 1위 '가상헤어 본점' vs 단골 1위 '달빛머리방'", duel.dangol === "1" && /AI 1위 가상헤어 본점 전국 1위/.test(duel.text) && /단골 1위 달빛머리방 2번 찍힘/.test(duel.text) && /AI와 단골의 선택이 달라요/.test(duel.text), duel.text.slice(0, 90));
  check("[비교 카드] 단골 자료가 없는 업종은 AI 1위만", others.length >= 1 && others.every((x) => x.startsWith("0") && /사람들 단골 1위는 아직 정해지지 않았어요/.test(x)));
  check("[사장님 연결] 목록 하단 링크", (await page.getAttribute("main [data-owner-link]", "href")) === "/owner#check" && /이 가게 사장님이신가요\? AI가 모르는 단골집, 알리는 방법이 있어요/.test(body));
  await design(page, "다른 사람들(자료 있음)");
  await shot(page, "dangol-11-people");
  await shot(page, "dangol-12-ranking", "[data-ranking]");

  // ════ 8. 큰 지도 (전국 → 시·도 → 시·군·구 → 동) ════
  await page.goto(BASE + "/dangol/map");
  t = await tiles(page);
  check("[지도] 전국: 서울 타일에만 단골집 수가 쌓임", t["11"].count === total && Object.entries(t).every(([k, v]) => k === "11" || v.count === 0), `서울 ${t["11"].count}곳`);
  check("[지도] 가짜 핀이 없음 (타일은 경계 도형뿐)", (await page.locator("[data-map-level] svg circle, [data-map-level] svg image, [data-map-level] svg use").count()) === 0);
  check("[지도] 범례: 색이 진할수록 단골집이 많다 + 위치는 표시하지 않는다는 안내", /색이 진할수록 그 동네에 찍힌 단골집이 많아요/.test(await page.innerText("[data-map-legend]")) && /가게의 정확한 위치는 표시하지 않아요/.test(await page.innerText("[data-map-legend]")));
  await design(page, "전국 지도");
  await shot(page, "dangol-13-map-nation");
  await page.click('[data-tile="11"]');
  await page.waitForURL(/r=11$/);
  t = await tiles(page);
  check("[지도] 시·도를 누르면 시·군·구 지도로", (await page.getAttribute("[data-map-level]", "data-map-level")) === "sigungu" && Object.keys(t).length === 25 && t[GANGNAM].count === total);
  await shot(page, "dangol-14-map-seoul");
  await page.click(`[data-tile="${GANGNAM}"]`);
  await page.waitForURL(new RegExp(`r=${GANGNAM}$`));
  t = await tiles(page);
  const byDong = Object.fromEntries((await prisma.dangolShop.groupBy({ by: ["regionCode"], _count: true })).map((g) => [g.regionCode, g._count]));
  check("[지도] 동 타일: 찍힌 단골집 수가 DB 와 같음", (await page.getAttribute("[data-map-level]", "data-map-level")) === "dong" && Object.entries(t).every(([k, v]) => v.count === (byDong[k] || 0)), Object.entries(byDong).map(([k, v]) => `${Object.keys(DONG).find((n) => DONG[n] === k) || k} ${v}`).join(", "));
  check("[지도] 단골집이 많을수록 진한 색 (세곡동 5곳 > 청담동 2곳 > 역삼1동 1곳 > 빈 동)", t[DONG.세곡동].level === 3 && t[DONG.청담동].level === 2 && t[DONG.역삼1동].level === 1 && new Set([t[DONG.세곡동].fill, t[DONG.청담동].fill, t[DONG.역삼1동].fill, t["1168051000"].fill]).size === 4, `${t[DONG.세곡동].fill} / ${t[DONG.청담동].fill} / ${t[DONG.역삼1동].fill}`);
  check("[지도] AI 순위권 가게가 찍힌 동은 주황 테두리, 아닌 동은 아님", t[DONG.역삼1동].ranked && t[DONG.역삼1동].stroke === "rgb(238, 108, 47)" && t[DONG.대치1동].ranked && !t[DONG.청담동].ranked && t[DONG.청담동].stroke !== "rgb(238, 108, 47)" && /주황 테두리: AI 순위권\(전국 10위 안\) 가게가 찍힌 동/.test(await page.innerText("[data-map-legend]")), `${t[DONG.역삼1동].stroke} / ${t[DONG.청담동].stroke}`);
  check("[지도] 색을 못 봐도 알 수 있게 동 이름·곳 수 목록 제공", /청담동\s*2/.test(await page.innerText("[data-map-chips]")) && /역삼1동\s*1\s*AI 순위권/.test(await page.innerText("[data-map-chips]")));
  await design(page, "동 타일 지도");
  await shot(page, "dangol-15-map-dong");
  await page.click(`[data-tile="${DONG.청담동}"]`);
  await page.waitForSelector(`[data-dong-panel="${DONG.청담동}"] [data-dong-list]`);
  const list = await page.$$eval("[data-dong-list] li", (lis) => lis.map((li) => li.innerText.replace(/\s+/g, " ").trim()));
  check("[지도] 타일을 누르면 그 동의 단골집 목록(이름·업종·AI 상태·조회 횟수)", list.length === 2 && /달빛머리방 AI가 아직 모르는 집 미용실 2 번 찍힘/.test(list[0]) && /우리동네가위 AI가 아직 모르는 집 미용실 1 번 찍힘/.test(list[1]), list.join(" | "));
  check("[사장님 연결] 동 목록 하단 링크", /이 가게 사장님이신가요\? AI가 모르는 단골집, 알리는 방법이 있어요/.test(await page.innerText("[data-dong-panel]")) && (await page.getAttribute("[data-dong-panel] [data-owner-link]", "href")) === "/owner#check");
  await shot(page, "dangol-16-map-dong-tap");
  await shot(page, "dangol-17-dong-list", "[data-dong-panel]");
  await page.click(`[data-chip="${DONG.역삼1동}"]`);
  await page.waitForSelector(`[data-dong-panel="${DONG.역삼1동}"] [data-dong-list]`);
  check("[지도] 순위가 있는 가게는 목록에 '전국 2위' + 출처 표기", /모의살롱 AI가 아는 집 미용실 · 전국 2위/.test((await page.innerText("[data-dong-list]")).replace(/\s+/g, " ")) && /출처: GenRank\.com · 기준 주차 2026-12-13/.test(await page.innerText("main")) && /전국 기준/.test(await page.innerText("main")));
  check("[지도] 경계 자료 출처 표기", /통계청/.test(await text(page)) && /admdongkor/.test(await text(page)) && /CC BY 4\.0/.test(await text(page)));
  check("[호출] 피드·랭킹·지도를 보는 동안 GenRank 호출 0건", (await calls()) === before, `호출 ${(await calls()) - before}건`);

  // 공유 화면
  await page.goto(BASE + `/dangol/shop/${unknownId}?new=1`);
  await page.click("[data-share-cta]");
  await sleep(400);
  check("[공유] '내 단골집이 지도에 떴어요' 버튼 → 공유 카드로 이동, 카드 이미지 표시", (await page.locator("#share img").first().evaluate((img) => img.complete && img.naturalWidth > 0).catch(() => false)) && /자랑하기/.test(await page.innerText("#share")));
  check("[공유] 결과 화면은 검색에 걸리지 않게 함(noindex)", /noindex/.test((await page.getAttribute('meta[name="robots"]', "content")) || ""));

  // ════ 8-2. 다른 동네에도 단골집이 찍히면 메인 지도에서 오갈 수 있다 ════
  const d = await device(browser); // 기기 D
  check("[메인 지도] 다른 시·군·구(마포구)에도 등록", (await lookup(d.page, { name: "모의살롱", sgg: "11440", dong: "서교동" })) === "saved" && (await calls()) === before, `호출 ${(await calls()) - before}건`);
  await page.goto(BASE + "/");
  const otherChips = await page.$$eval("[data-main-map-other]", (as) => as.map((a) => ({ code: a.getAttribute("data-main-map-other"), text: a.innerText.replace(/\s+/g, " ").trim(), href: a.getAttribute("href") })));
  check("[메인 지도] '단골집이 찍힌 다른 동네'에 서울 마포구 1", (await page.getAttribute("[data-main-map]", "data-main-map")) === GANGNAM && otherChips.length === 1 && otherChips[0].text === "서울 마포구 1" && otherChips[0].href === "/?g=11440#map", otherChips.map((x) => x.text).join(", "));
  await page.click('[data-main-map-other="11440"]');
  await page.waitForFunction(() => document.querySelector("[data-main-map]")?.getAttribute("data-main-map") === "11440");
  t = await tiles(page);
  check("[메인 지도] 다른 동네를 누르면 그 동네 동 타일로 바뀜 (서교동 1곳)", /서울 마포구/.test(await page.innerText("[data-main-map-note]")) && Object.values(t).filter((x) => x.count > 0).length === 1 && (await page.locator("[data-dong-list] li").count()) === 1 && /모의살롱/.test(await page.innerText("[data-dong-list]")));

  // ════ 9. 사장님 전환: 입구는 메인 아래쪽 카드와 결과 화면 링크 ════
  await page.goto(BASE + `/dangol/shop/${unknownId}`);
  await page.locator("main [data-owner-link]").last().click();
  await page.waitForURL(/\/owner\?name=/);
  await page.waitForSelector("text=사장님 가게는 몇 위일까요?");
  check("[사장님 연결] 결과 화면 링크 → 사장님용 확인 화면, 가게 이름과 업종이 미리 채워짐", (await page.inputValue('input[name="name"]')) === "달빛머리방" && /미용실/.test(await page.innerText("#check-form")));
  await page.goto(BASE + "/");
  await page.click("[data-owner-start]");
  await page.waitForURL(/\/owner#check$/);
  await page.waitForSelector("#check-form");
  check("[사장님 연결] 메인 아래 카드의 버튼 → 사장님용 확인 화면(기존 타이틀·입력 폼 그대로)", (await page.innerText("h1")) === "AI에게 추천을 물으면, 사장님 가게 대신 다른 가게 이름이 나옵니다." && (await page.locator("#check-form").count()) === 1 && (await page.locator(".btn-primary:visible").count()) === 1);
  check("[사장님 화면] 가격 안내 그대로 (제작 100,000원 · 호스팅 2년 200,000원 · 합계 300,000원)", /100,000원/.test(await text(page)) && /200,000원/.test(await text(page)) && /300,000원/.test(await text(page)));
  check("[사장님 화면] 단골집 지도로 돌아가는 길", (await page.getAttribute("[data-dangol-entry]", "href")) === "/" && (await page.locator('header a[href="/"]').count()) === 1 && (await page.getAttribute("header a", "href")) === "/owner");
  const oldLink = await page.goto(BASE + `/?name=${encodeURIComponent("달빛머리방")}&cat=${hairCat.key}`);
  check("[주소] 예전 사장님용 주소(/?name=…)는 /owner 로 보냄", new URL(page.url()).pathname === "/owner" && (await page.inputValue('input[name="name"]')) === "달빛머리방", `${oldLink.status()} ${page.url().replace(BASE, "")}`);
  await page.goto(BASE + "/privacy");
  check("[안내] 개인정보 처리 안내에 단골집 지도 항목", /단골집 지도/.test(await text(page)) && /누가 조회했는지/.test(await text(page)));

  // ════ 10. 관리자 ════
  const admin = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const ap = await admin.newPage();
  watch(ap);
  const guest = await ap.goto(BASE + "/admin/dangol");
  check("[관리자] 로그인 없이는 단골집 관리 화면을 볼 수 없음", /\/admin\/login/.test(ap.url()), `${guest.status()} ${ap.url()}`);
  await ap.fill("#password", process.env.ADMIN_PASSWORD || "");
  await ap.click('button[type="submit"]');
  await ap.waitForURL((u) => !/login/.test(u.pathname));
  await ap.goto(BASE + "/admin/dangol");
  const rowsOf = () => ap.$$eval("[data-row]", (trs) => trs.map((tr) => ({ id: tr.getAttribute("data-row"), hidden: tr.getAttribute("data-hidden"), name: tr.children[0].innerText.trim(), status: tr.children[3].innerText.trim(), lookups: Number(tr.children[4].innerText) })));
  let rows = await rowsOf();
  check("[관리자] 단골 조회가 많은데 AI가 모르는 가게 목록 (조회 많은 순, 아는 집 제외)", rows.length > 0 && /달빛머리방/.test(rows[0].name) && rows[0].lookups === 2 && rows.every((x) => !/AI가 아는 집/.test(x.status)) && rows.every((x, i) => i === 0 || rows[i - 1].lookups >= x.lookups), rows.slice(0, 3).map((x) => `${x.name.replace(/\s+/g, " ")} ${x.lookups}`).join(" | "));
  await shot(ap, "dangol-18-admin-targets");
  await ap.goto(BASE + "/admin/dangol?view=all");
  rows = await rowsOf();
  const totalNow = await prisma.dangolShop.count();
  check("[관리자] 전체 목록", rows.length === totalNow && rows.some((x) => /모의살롱/.test(x.name) && /AI가 아는 집 · 전국 2위/.test(x.status)), `${rows.length}곳`);
  await ap.locator(`[data-row="${unknownId}"] [data-hide-toggle]`).click();
  await ap.waitForFunction((id) => document.querySelector(`[data-row="${id}"]`)?.getAttribute("data-hidden") === "1", unknownId);
  const fa = await (await fetch(`${BASE}/api/dangol/feed`)).json();
  await page.goto(BASE + "/dangol/people");
  const peopleAfter = await text(page);
  await page.goto(BASE + `/dangol/map?r=${GANGNAM}`);
  t = await tiles(page);
  const goneShop = await page.request.get(`${BASE}/dangol/shop/${unknownId}`);
  const goneCard = await page.request.get(`${BASE}/dangol/shop/${unknownId}/card`);
  check("[관리자] 숨긴 항목은 피드·랭킹·숨은 보석·비교 카드에서 빠짐", !fa.items.some((i) => i.name === "달빛머리방") && fa.shops === totalNow - 1 && !/달빛머리방/.test(peopleAfter));
  check("[관리자] 숨긴 항목은 지도에서도 빠짐 (청담동 2곳 → 1곳)", t[DONG.청담동].count === 1);
  check("[관리자] 숨긴 항목은 결과 화면·공유 카드도 열리지 않고, 다시 찍어도 올라가지 않음", goneShop.status() === 404 && goneCard.status() === 404 && (await lookup(a.page, { name: "달빛머리방", dong: "청담동" })) === "error", `${goneShop.status()} / ${goneCard.status()}`);
  await ap.locator(`[data-row="${unknownId}"] [data-hide-toggle]`).click();
  await ap.waitForFunction((id) => document.querySelector(`[data-row="${id}"]`)?.getAttribute("data-hidden") === "0", unknownId);
  check("[관리자] 숨김 해제하면 다시 보임", (await (await fetch(`${BASE}/api/dangol/feed`)).json()).shops === totalNow);
  await ap.goto(BASE + "/admin/dangol");
  await ap.locator(`[data-row="${unknownId}"]`).getByRole("button", { name: "영업 대상에 추가" }).click();
  await ap.waitForURL(/\/admin\/prospects\//);
  const prospect = await prisma.prospect.findFirst({ where: { name: "달빛머리방" }, orderBy: { createdAt: "desc" } });
  check("[관리자] 영업 대상에 추가: 가게 이름·업종·동·조회 횟수 메모만 옮겨 적음", !!prospect && prospect.region === "서울 강남구 청담동" && /단골집 지도에서 2번 찍힌 가게/.test(prospect.memo || ""), prospect?.memo);
  if (prospect) await prisma.prospect.delete({ where: { id: prospect.id } });
  await ap.goto(BASE + "/admin/operations");
  check("[관리자] 운영 화면: 단골집 조회 호출 수 + 가게 개요 응답 확인 항목", /단골집 조회/.test(await text(ap)) && (await ap.locator("[data-overview-shape]").count()) === 1);

  check("브라우저 콘솔 오류 없음", consoleErrors.length === 0, [...new Set(consoleErrors)].slice(0, 3).join(" / "));
  check("[보안] API 키·비밀값이 화면 응답에 노출되지 않음", leaked.length === 0, leaked.slice(0, 3).join("; "));
  const favCalls = await prisma.apiCallLog.findMany({ where: { purpose: { startsWith: "fav:" } }, select: { endpoint: true } });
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
