/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 처음 온 사람의 흐름을 브라우저로 끝까지 따라간다: 제품 링크 입력 → 위험도 → 목적 질문 바꾸기(다시 계산) → 예산 바꾸기 →
// 후보 고르기 → 후회 장면 → 가격 넣기 → 체크리스트 완료 → 저장·투표 → 저장한 검증.
// 사용: BASE=http://localhost:3000 OUT=./shots CAT=무선 이어폰 node scripts/e2e.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.BASE || "http://localhost:3000";
const OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
const CAT = process.env.CAT || "무선 이어폰";
const SHOP = process.env.SHOP || "http://localhost:4010"; // 모의 상품 페이지(서버에 PRODUCT_LINK_DEV_HOST=localhost:4010)
const LINK = process.env.LINK || `${SHOP}/shop/earbuds`;
const LINK_EXPECT = (process.env.LINK_EXPECT || "소니 WF-1000XM5|소니|약 36만원|노이즈 캔슬링").split("|");
const ERRORS = process.env.ERRORS !== "0";
// 이 서비스는 자동 수집기(HeadlessChrome 등)에게는 GenRank 호출과 저장을 막는다. 사람처럼 보이는 브라우저 이름을 쓴다.
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const UA_DESK = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log("•", ...a);
const fail = (m) => {
  console.error("✗", m);
  process.exitCode = 1;
};

async function scores(page) {
  return page.$$eval("[data-candidate]", (els) => els.map((e) => ({ name: e.querySelector("h3")?.textContent?.trim(), score: e.getAttribute("data-score") })));
}
async function settle(page) {
  await page.waitForFunction(() => !document.body.innerText.includes("결과 불러오는 중"), null, { timeout: 30000 });
  await page.waitForTimeout(300);
}

(async () => {
  const browser = await chromium.launch();
  const consoleErrors = [];
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR", userAgent: UA });
  const page = await mobile.newPage();
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  page.on("pageerror", (e) => consoleErrors.push(String(e)));

  // 1. 첫 화면 입력
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  if (ERRORS) {
    await page.fill("#product-link", `${SHOP}/shop/blocked`);
    await page.click('button[type="submit"]');
    await page.waitForSelector('form [role="alert"]', { timeout: 15000 }).then(() => log("막힌 쇼핑몰 안내 표시")).catch(() => fail("막힌 링크 안내 없음"));
    await page.fill('input[aria-label="제품 이름"]', "소니 무선 이어폰");
    await page.fill('input[aria-label="가격(만원, 선택)"]', "35");
    await page.click('button[type="submit"]');
    await page.waitForSelector("[data-from-link]", { timeout: 30000 });
    if (!(await page.locator("[data-from-link]").innerText()).includes("약 35만원")) fail("직접 적은 이름·가격이 반영되지 않음");
    else log("막힌 링크 → 제품 이름만 적어 결과까지");
    // 안드로이드 공유: 문구가 text 로 온다
    await page.goto(`${BASE}/add?title=${encodeURIComponent("QCY 무선 이어폰")}&text=${encodeURIComponent(`QCY 무선 이어폰 ${SHOP}/shop/blocked`)}`);
    await page.waitForSelector("[data-from-link]", { timeout: 30000 }).then(async () => log("공유 목록으로 들어와 결과까지:", (await page.locator("[data-from-link] dd").first().innerText()))).catch(() => fail("공유로 들어온 값이 결과로 이어지지 않음"));
    // PC 북마크 버튼: 상품 페이지에서 실행
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    const js = decodeURIComponent((await page.getAttribute("[data-bookmarklet]", "href")).replace(/^javascript:/, ""));
    await page.goto(`${SHOP}/shop/blocked`);
    const [pop] = await Promise.all([page.context().waitForEvent("page"), page.evaluate(js)]);
    await pop.waitForSelector("[data-from-link]", { timeout: 30000 }).catch(() => fail("북마크 버튼이 결과로 이어지지 않음"));
    const viaMark = (await pop.locator("[data-from-link]").innerText()).replace(/\s+/g, " ");
    if (!viaMark.includes("약 3만원") || !viaMark.includes("QCY")) fail("북마크 버튼이 이름·가격을 못 읽음: " + viaMark);
    else log("북마크 버튼 → 화면에 보이는 이름·가격까지 채움");
    await pop.close();
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
  }
  await page.fill("#product-link", LINK);
  await page.screenshot({ path: path.join(OUT, "m1-home.png"), fullPage: true });
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/category\//, { timeout: 30000 });
  await page.waitForSelector("[data-candidate]", { timeout: 60000 });
  log("결과 화면", decodeURIComponent(page.url().replace(BASE, "")));
  const filled = await page.locator("[data-from-link]").innerText();
  log("자동으로 채운 값:", filled.replace(/\s+/g, " "));
  for (const x of LINK_EXPECT) if (!filled.includes(x)) fail(`링크에서 "${x}" 를 채우지 못함`);
  await page.waitForSelector("[data-scene]", { timeout: 30000 }).then(() => log("고르지 않아도 후회 장면이 나옴")).catch(() => fail("링크 제품의 후회 장면이 바로 안 나옴"));
  await page.screenshot({ path: path.join(OUT, "m1-result.png") });
  const start = await scores(page);
  log("처음 위험도(자동으로 고른 질문)", JSON.stringify(start));
  const bodyText = await page.innerText("body");
  for (const must of ["출처: GenRank.com", "AI 추천 순위는 품질 순위가 아닙니다.", "이 서비스는 추천의 근거가 얼마나 단단한지를 검증합니다.", "주 측정"]) if (!bodyText.includes(must)) fail(`결과 화면에 "${must}" 없음`);

  // 2. 목적 질문 바꾸기 → 다시 계산
  const qs = await page.$$eval("[data-question]", (els) => els.map((e) => ({ slug: e.getAttribute("data-question"), text: e.querySelector("span.grid > span")?.textContent.trim() ?? e.textContent.trim() })));
  log("질문", qs.length, "개");
  const qA = qs.find((q) => /가성비/.test(q.text)) ?? qs[1] ?? qs[0];
  const qB = qs.find((q) => /선물|부모/.test(q.text) && q.slug !== qA.slug) ?? qs.find((q) => q.slug !== qA.slug);
  await page.click(`[data-question="${qA.slug}"]`);
  await settle(page);
  const onA = await scores(page);
  log(`질문 A ‘${qA.text}’`, JSON.stringify(onA));
  await page.click(`[data-question="${qB.slug}"]`);
  await settle(page);
  const onB = await scores(page);
  const banner = (await page.locator("[data-change]").innerText()).replace(/\s+/g, " ");
  log(`질문 B ‘${qB.text}’`, JSON.stringify(onB));
  log("바뀐 결과 안내:", banner);
  const changed = onB.filter((b) => onA.find((a) => a.name === b.name)?.score !== b.score);
  if (changed.length === 0) fail("목적 질문을 바꿨는데 위험도가 바뀐 후보가 없음");
  else log("위험도가 바뀐 후보", changed.length, "곳:", changed.map((c) => `${c.name} ${onA.find((a) => a.name === c.name).score}→${c.score}`).join(", "));
  const orderA = onA.map((x) => x.name).join(">"), orderB = onB.map((x) => x.name).join(">");
  log("순서", orderA === orderB ? "그대로" : `바뀜: ${orderA}  →  ${orderB}`);
  await page.locator("[data-change]").scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -120));
  await page.screenshot({ path: path.join(OUT, "m2-change.png") });

  // 3. 예산 바꾸기 → 점수 그대로, 안내 문장
  await page.click('button:has-text("예산·쓰는 사람 바꾸기")');
  await page.click('button.chip:text-is("30~50만원")');
  await page.waitForTimeout(300);
  const onBudget = await scores(page);
  const budgetBanner = (await page.locator("[data-change]").innerText()).replace(/\s+/g, " ");
  log("예산 변경 안내:", budgetBanner);
  if (JSON.stringify(onBudget) !== JSON.stringify(onB)) fail("예산만 바꿨는데 위험도가 바뀜");
  if (!/점수와 순서는 그대로/.test(budgetBanner)) fail("예산 변경 안내 문장 없음");

  // 4. 후보 고르기 → 후회 장면
  const target = onB.filter((x) => x.score !== "").sort((a, b) => Number(b.score) - Number(a.score))[0];
  const pickBtn = page.locator(`[data-candidate]:has(h3:text-is("${target.name}")) [data-pick]`);
  await pickBtn.click();
  await page.waitForSelector("[data-scene]", { timeout: 30000 });
  await page.waitForFunction(() => !document.body.innerText.includes("질문별 기록을 불러오는 중"), null, { timeout: 30000 });
  const scenes = await page.$$eval("[data-scene]", (els) => els.map((e) => `${e.getAttribute("data-scene")}: ${e.querySelector("h4")?.textContent}`));
  log(`고른 후보 ${target.name} 후회 장면`, JSON.stringify(scenes));
  await page.locator("[data-scene]").first().scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -140));
  await page.screenshot({ path: path.join(OUT, "m3-scenes.png") });

  // 5. 가격 넣기(예산 30~50만원보다 비싸게) → 예산 장면
  await page.fill("input[data-price]", "60");
  await page.click('button:has-text("반영하기")');
  await page.waitForSelector('[data-scene="price"]', { timeout: 5000 }).then(() => log("가격 60만원 → 예산 장면 나옴")).catch(() => fail("가격을 넣었는데 예산 장면이 없음"));

  // 6. 체크리스트 모두 체크 → 구매 준비 완료
  const boxes = page.locator("label:has(input[data-check])");
  const n = await boxes.count();
  for (let i = 0; i < n; i++) {
    await boxes.nth(i).click();
    if (i === Math.floor(n / 2)) log("체크 중간 진행률:", await page.locator('[role="progressbar"]').getAttribute("aria-valuenow"), "%");
  }
  await page.waitForSelector("[data-ready]", { timeout: 5000 }).then(() => log(`체크리스트 ${n}개 모두 체크 → 구매 준비 완료 카드`)).catch(() => fail("구매 준비 완료 카드가 안 나옴"));
  await page.evaluate(() => document.querySelector("[data-ready]").scrollIntoView({ block: "end" }));
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, "m4-ready.png") });

  // 7. 저장 → 투표 링크 → 투표
  await page.click("[data-save]");
  await page.waitForSelector("[data-shared]", { timeout: 15000 }).catch(async (e) => {
    console.error("저장 화면:", (await page.locator('[role="alert"]').allInnerTexts()).join(" / "));
    throw e;
  });
  const id = await page.getAttribute("[data-shared]", "data-shared");
  log("저장한 검증", `/v/${id}`);
  await page.goto(`${BASE}/v/${id}`, { waitUntil: "networkidle" });
  await page.click('[data-vote="wait"]');
  await page.fill('input[aria-label="한 줄 의견"]', "후기 좀 더 보고 사자");
  await page.click('button:has-text("의견 남기기")');
  await page.waitForFunction(() => document.body.innerText.includes("지금까지 1명"), null, { timeout: 10000 }).then(() => log("투표 1표 반영")).catch(() => fail("투표가 반영되지 않음"));
  await page.screenshot({ path: path.join(OUT, "m5-vote.png"), fullPage: true });

  // 8. 저장한 검증 다시 보기
  await page.goto(`${BASE}/saved`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => /→ 지금/.test(document.body.innerText), null, { timeout: 15000 }).then(() => log("저장한 검증 목록에서 지금 자료로 다시 계산")).catch(() => fail("저장한 검증 다시 계산 안 됨"));

  // 9. 데스크톱
  const desk = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, locale: "ko-KR", userAgent: UA_DESK });
  const d = await desk.newPage();
  d.on("pageerror", (e) => consoleErrors.push(String(e)));
  await d.goto(BASE + "/", { waitUntil: "networkidle" });
  await d.screenshot({ path: path.join(OUT, "d1-home.png") });
  await d.goto(`${BASE}/category/${encodeURIComponent(CAT.replace(/\s+/g, ""))}?q=${encodeURIComponent(qB.slug)}&b=10-30&who=parents&gift=1&c=${encodeURIComponent("QCY|소니")}`, { waitUntil: "networkidle" });
  await d.waitForSelector("[data-candidate]");
  await d.locator('[data-candidate] button:has-text("계산 근거 보기")').first().click();
  await d.locator("#q-h").scrollIntoViewIfNeeded();
  await d.screenshot({ path: path.join(OUT, "d2-category.png"), fullPage: true });

  // 10. 빈 결과 · 느린 응답 · API 오류 (모의 서버 전용)
  if (ERRORS) {
    // 노트북은 저장본이 없을 때만 느린 응답 안내가 나온다(저장본이 있으면 바로 결과).
    for (const [name, expect] of [["카시트", "아직 측정 데이터가 없어요"], ["공기청정기", "AI별 추천 수를 받지 못했어요"], ["노트북", process.env.SLOW_EXPECT || "GenRank 응답이 늦어서"]]) {
      const p = await mobile.newPage();
      const t0 = Date.now();
      await p.goto(`${BASE}/category/${encodeURIComponent(name)}`, { waitUntil: "commit" });
      const sawLoading = await p.waitForSelector('text=측정 자료를 불러오는 중이에요', { timeout: 3000 }).then(() => true).catch(() => false);
      await p.waitForFunction((t) => document.body.innerText.includes(t), expect, { timeout: 40000 }).then(() => log(`${name}: “${expect}” 표시 (${Date.now() - t0}ms${sawLoading ? ", 불러오는 중 안내 먼저 보임" : ""})`)).catch(() => fail(`${name}: “${expect}” 안내 없음`));
      if (name === "노트북") await p.screenshot({ path: path.join(OUT, "m6-slow.png") });
      await p.close();
    }
  }

  if (consoleErrors.length) fail("브라우저 오류: " + consoleErrors.slice(0, 5).join(" | "));
  await browser.close();
  console.log(process.exitCode ? "E2E 실패" : "E2E 통과");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
