/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 유지 확인: 첫 경기는 버튼을 눌러야 시작하고, 경기 중에 고른 포메이션이 홈 · 새로고침 · 다음 경기에 남는다.
// 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e-keep.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000", OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
(async () => {
  const browser = await chromium.launch(), errors = [];
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" })).newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("rankmon.save")).formation);
  const home = () => p.locator('[data-form][aria-pressed="true"]').getAttribute("data-form");
  const live = () => p.locator('[data-f][aria-pressed="true"]').getAttribute("data-f");
  const end = async () => { await p.click("[data-skip]"); await p.waitForSelector("[data-sharecard]"); await p.click("[data-home]"); await p.waitForSelector("[data-form]"); };

  await p.goto(BASE); await p.locator("[data-offer]").first().click(); await p.waitForSelector("[data-first]"); await p.waitForTimeout(9000);
  const go = (await p.innerText("[data-first]")).trim(), how = (await p.innerText("[data-howto]")).trim();
  check((await p.locator("[data-field]").count()) === 0 && go === "첫 경기 시작", `9초를 기다려도 시작하지 않음, 버튼 "${go}"`);
  const [a, b] = [await p.locator("[data-howto]").boundingBox(), await p.locator("[data-first]").boundingBox()];
  check(["교체", "포메이션", "배속"].every((x) => how.includes(x)) && a.y + a.height <= b.y && a.height < 30 && b.y + b.height <= 844, `버튼 위 한 줄 안내: ${how}`);
  await p.screenshot({ path: path.join(OUT, "keep-first.png") });
  await p.click("[data-first]"); await p.waitForSelector("[data-field]"); check(true, "버튼을 누르면 첫 경기 시작");

  const first = await live(), next = ["balanced", "defense", "attack"].find((f) => f !== first);
  await p.waitForFunction(() => !document.querySelector("[data-intro]") && [...document.querySelectorAll("[data-f]")].every((e) => !e.disabled));
  await p.click(`[data-f="${next}"]`); await p.waitForSelector(`[data-f="${next}"][aria-pressed="true"]`, { timeout: 15000 }); await end();
  check((await home()) === next && (await saved()) === next, `경기 중 ${first} → ${next}, 끝나고 홈에서도 ${await home()}`);
  await p.locator("[data-form]").first().scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(OUT, "keep-home.png") });
  await p.reload(); await p.waitForSelector("[data-form]"); check((await home()) === next, `새로고침해도 ${await home()}`);
  await p.click("[data-play]"); await p.waitForSelector("[data-go]"); await p.click("[data-go]"); await p.waitForSelector("[data-field]"); check((await live()) === next, `다음 경기도 ${await live()}로 시작`);

  // 바꾸자마자 경기 중에 새로고침해도 고른 포메이션은 남는다(그 경기는 전적에 넣지 않는다).
  const third = ["balanced", "defense", "attack"].find((f) => f !== first && f !== next);
  await p.waitForFunction((f) => !document.querySelector("[data-intro]") && !document.querySelector(`[data-f="${f}"]`).disabled, third);
  await p.click(`[data-f="${third}"]`); await p.reload(); await p.waitForSelector("[data-stopped]"); check((await home()) === third, `경기 중 새로고침해도 ${await home()}`);

  // 오늘의 경기는 모두 같은 팀이라 내 포메이션을 건드리지 않는다.
  await p.click("[data-daily]"); await p.click("[data-daily-start]"); await p.waitForSelector("[data-field]");
  const other = ["balanced", "defense", "attack"].find((f) => f !== third);
  await p.waitForFunction((f) => !document.querySelector("[data-intro]") && !document.querySelector(`[data-f="${f}"]`).disabled, other); await p.click(`[data-f="${other}"]`); check((await saved()) === third, "오늘의 경기에서 바꿔도 내 팀 포메이션은 그대로");
  if (errors.length) check(false, "브라우저 오류: " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(process.exitCode ? "유지 E2E 실패" : "유지 E2E 통과");
})().catch((e) => { console.error(e); console.log("유지 E2E 실패"); process.exit(1); });
