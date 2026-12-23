/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 용량을 줄이려면 이어서: python3 -c "from PIL import Image; f='public/og.png'; Image.open(f).convert('RGB').quantize(256, dither=1).save(f, optimize=True)"
// 공유 카드의 대표 이미지(public/og.png, 1200×630)를 실제 경기 화면으로 만든다. 서버를 띄운 뒤: BASE=http://localhost:3000 node scripts/og.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000", ROOT = path.join(__dirname, "..");
const b64 = (f) => fs.readFileSync(path.join(ROOT, f)).toString("base64");
(async () => {
  const browser = await chromium.launch();
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "ko-KR" })).newPage();
  await p.goto(BASE); await p.locator("[data-offer]").first().click(); await p.click("[data-first]"); await p.waitForSelector("[data-field]");
  // 슛 순간. 브랜드 이름이 나오는 점수판은 빼고 경기장만 쓴다.
  await p.waitForFunction(() => { const k = document.querySelector("[data-kit=shot]"); return k && k.style.display !== "none" && Number(document.querySelector("[data-fx=comet]").style.opacity) > 0.9 && Number(document.querySelector(".match").dataset.t) > 5; }, null, { timeout: 40000 });
  const field = (await p.locator("[data-field]").screenshot()).toString("base64");
  const c = await (await browser.newContext({ viewport: { width: 1200, height: 630 } })).newPage(), font = "node_modules/@fontsource/black-han-sans/files/black-han-sans";
  await c.setContent(`<style>@font-face{font-family:B;src:url(data:font/woff2;base64,${b64(`${font}-korean-400-normal.woff2`)})}@font-face{font-family:L;src:url(data:font/woff2;base64,${b64(`${font}-latin-400-normal.woff2`)})}
    body{margin:0;width:1200px;height:630px;overflow:hidden;background:#0a120e;color:#fff;font-family:L,B;position:relative}.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.32}
    .f{position:absolute;right:0;top:0;height:630px;width:520px;object-fit:cover;-webkit-mask:linear-gradient(90deg,transparent,#000 16%)}.t{position:absolute;left:60px;top:118px;width:650px}h1{font-size:122px;line-height:1.05;margin:0;font-weight:400}h2{font-size:43px;line-height:1.3;margin:22px 0 0;font-weight:400;color:#e2b13c}p{font-size:25px;margin:52px 0 0;color:#c3cfc8}</style>
    <img class="bg" src="data:image/jpeg;base64,${b64("scripts/og-art.jpg")}"><img class="f" src="data:image/png;base64,${field}"><div class="t"><h1>랭크몬 감독</h1><h2>AI 브랜드 순위가<br>선수 능력치가 되는 감독 게임</h2><p>출처: GenRank.com · 브랜드와 무관한 비공식 게임</p></div>`);
  await c.evaluate(() => document.fonts.ready); await c.waitForTimeout(300);
  await c.screenshot({ path: path.join(ROOT, "public/og.png") });
  await browser.close();
  console.log("public/og.png", Math.round(fs.statSync(path.join(ROOT, "public/og.png")).size / 1024), "KB");
})().catch((e) => { console.error(e); process.exit(1); });
