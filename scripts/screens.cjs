/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// README 와 첫 화면에 싣는 실제 화면을 390px 폭으로 찍는다. 사용: BASE=http://localhost:3000 OUT=./shots node scripts/screens.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000", OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" });
  const p = await c.newPage(), shot = (n) => p.screenshot({ path: path.join(OUT, `screen-${n}.png`) }), ready = async () => { await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(700); };
  await p.goto(BASE); await p.waitForSelector("[data-login]", { state: "attached" }); await ready(); await shot("landing");
  await p.locator("[data-picker] button").click(); await p.waitForSelector("[data-versus]"); await ready(); await shot("versus");
  await p.click("[data-friendly]"); await p.waitForSelector("[data-field]");
  await p.waitForFunction(() => Number(document.querySelector(".match")?.dataset.t) >= 5 && !document.querySelector("[data-banner]") && !("replay" in document.querySelector(".pitch-match").dataset)); await shot("match");
  await p.waitForSelector("[data-clutch]", { timeout: 60000 }); await p.waitForTimeout(700); await shot("clutch"); await p.click("[data-skip]", { force: true }).catch(() => {});
  await p.goto(BASE); await p.waitForSelector("[data-login]", { state: "attached" }); await p.locator("[data-offer]").first().click(); await p.waitForSelector("[data-first]"); await p.reload(); await p.waitForSelector("[data-play]"); await ready(); await shot("home");
  await p.goto(`${BASE}/finds`); await ready(); await shot("finds");
  await b.close();
})();
