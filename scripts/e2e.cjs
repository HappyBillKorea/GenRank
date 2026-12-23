/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 첫 접속 → 스타터 팩 → 자동 포메이션 → 첫 경기 완주(실제 60초) → 결과 공유 카드 → 뽑기 → 도감 → 새로고침 후 유지 → 폼 변화.
// 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000";
const OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log("•", ...a);
const fail = (m) => { console.error("✗", m); process.exitCode = 1; };
const check = (ok, m) => (ok ? log(m) : fail(m));

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR", acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [], calls = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => !r.url().startsWith(BASE) && !/^(data|blob):/.test(r.url()) && calls.push(r.url()));
  const shot = (n) => page.screenshot({ path: path.join(OUT, `${n}.png`) });
  const wide = async (where) => { const w = await page.evaluate(() => document.documentElement.scrollWidth); if (w > 390) fail(`${where}: 가로로 넘침 ${w}px`); };
  const store = () => page.evaluate(() => JSON.parse(localStorage.getItem("rankmon.save.v1")));
  const source = async (where) => { const t = await page.innerText("body"); if (!t.includes("출처: GenRank.com") || !t.includes("주 측정") || !t.includes("브랜드와 무관한 비공식 게임")) fail(`${where}: 출처·주차·비공식 문구 없음`); };

  await page.goto(BASE);
  await page.waitForSelector("[data-open]");
  check((await page.innerText("body")).includes("브랜드를 뽑아 감독이 되는 게임"), "첫 화면 한 줄 소개");
  await source("첫 화면"); await shot("01-first"); await wide("첫 화면");
  await page.waitForTimeout(500); await shot("01-first");
  await page.click("[data-open]");
  await page.waitForTimeout(2100); await shot("02-starter-flip");
  await page.waitForSelector("[data-first]", { timeout: 15000 });
  await page.waitForTimeout(300); await shot("03-auto-formation"); await wide("자동 포메이션");
  let v = await store();
  check(Object.keys(v.owned).length === 11 && v.starters.length === 5 && v.bench.length === 5, "스타터 11장 · 선발 5 · 벤치 5 저장");
  // 버튼을 누르지 않아도 첫 경기로 넘어간다
  await page.waitForSelector(".match", { timeout: 10000 });
  log("자동으로 첫 경기 시작");
  const t0 = Date.now();
  const at = (s) => page.waitForFunction((x) => Number(document.querySelector(".match")?.dataset.t) >= x, s, { timeout: 90000 });
  await at(9);
  const before = await page.innerText("[data-odds]");
  const now = await page.getAttribute('[data-f][aria-pressed="true"]', "data-f");
  await page.click(`[data-f="${now === "attack" ? "defense" : "attack"}"]`);
  const note = (await page.innerText("[data-note]")).replace(/\s+/g, " ");
  log("포메이션 변경:", before.replace(/\s+/g, " "), "⇒", note);
  if (!/전환 — (득점|실점) 확률 (상승|하락)/.test(note)) fail("포메이션 반영 문구 없음");
  await shot("04-match-formation"); await source("경기"); await wide("경기");
  check(await page.locator('[data-f][aria-pressed="false"]').first().isDisabled(), "포메이션 쿨다운 동안 잠김");
  await at(32);
  await page.click("[data-sub]");
  await page.locator("[data-bench] .pick").first().click();
  await page.waitForTimeout(350); await shot("05-match-sub"); await wide("교체");
  const preview = (await page.innerText(".preview")).replace(/\s+/g, " ");
  await page.click("[data-confirm]");
  log("교체:", (await page.innerText("[data-note]")).replace(/\s+/g, " "), "| 미리보기:", preview);
  check((await page.innerText("[data-sub]")).includes("2회"), "교체 3회 → 2회 남음");
  const box = await page.locator("[data-sub]").boundingBox();
  check(box.height >= 56 && box.y + box.height <= 844, `교체 버튼 ${Math.round(box.width)}×${Math.round(box.height)}px, 화면 안`);
  await page.waitForSelector("[data-finish]", { timeout: 60000 });
  log(`경기 완주 ${Math.round((Date.now() - t0) / 1000)}초, ${await page.innerText("[data-us]")}:${await page.innerText("[data-them]")}`);
  await page.click("[data-finish]");
  await page.waitForSelector("[data-sharecard]");
  await page.waitForTimeout(1200); await shot("06-result"); await source("결과"); await wide("결과");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("[data-download]")]);
  await dl.saveAs(path.join(OUT, "07-sharecard.png")); log("공유 카드 저장", dl.suggestedFilename());
  await page.click("[data-home]");
  await page.waitForSelector("[data-play]"); await page.evaluate(() => document.fonts.ready);
  await shot("08-home"); await page.screenshot({ path: path.join(OUT, "08-home-full.png"), fullPage: true }); await source("홈"); await wide("홈");
  // 선수 바꾸기
  await page.locator("[data-starter]").nth(1).click();
  await page.waitForSelector(".cardbtn"); await page.waitForTimeout(200); await shot("09-swap");
  await page.locator(".cardbtn").first().click();
  // 뽑기
  await page.click('.tabs button:has-text("뽑기")');
  await page.click("[data-pull]");
  await page.waitForTimeout(700); await shot("10-gacha-flip"); await page.waitForTimeout(900); await shot("11-gacha"); await source("뽑기"); await wide("뽑기");
  await page.click('.tabs button:has-text("도감")'); await page.waitForTimeout(200); await shot("12-dex"); await source("도감"); await wide("도감");
  await page.click('.tabs button:has-text("기록")'); await page.waitForTimeout(200); await shot("13-records"); await source("기록"); await wide("기록");
  // 새로고침해도 유지
  const a = JSON.stringify(await store());
  await page.reload(); await page.waitForSelector("[data-play]");
  const b = await store();
  check(JSON.stringify(b) === a, `새로고침 뒤 그대로: 카드 ${Object.keys(b.owned).length}장 · 전적 ${JSON.stringify(b.record)} · 리그 ${JSON.stringify(b.league)} · 코인 ${b.coins}`);
  // 새 주차가 들어온 상황: 저장본을 지난주 것으로 되돌려 열면 비교가 나온다
  await page.evaluate(() => { const v = JSON.parse(localStorage.getItem("rankmon.save.v1")); v.form = { week: "2026-12-13", before: {} }; const o = v.owned[v.starters[1]]; o.last.rank = 1; localStorage.setItem("rankmon.save.v1", JSON.stringify(v)); });
  await page.reload(); await page.waitForSelector("[data-play]");
  log("새 주차 첫 화면:", (await page.innerText(".ace")).replace(/\s+/g, " ")); await shot("14-new-week");
  check(calls.length === 0, `브라우저가 다른 서버를 부르지 않음 ${calls.slice(0, 2)}`);
  if (errors.length) fail("브라우저 오류: " + errors.slice(0, 4).join(" | "));
  await browser.close();
  console.log(process.exitCode ? "E2E 실패" : "E2E 통과");
})().catch((e) => { console.error(e); process.exit(1); });
