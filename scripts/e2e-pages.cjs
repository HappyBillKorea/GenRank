/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 읽는 화면 확인: 자바스크립트 없이 받은 HTML 에 내용 · 출처 · 측정 주 · GenRank 링크가 있는지, 화면마다 메타가 다른지, 맞대결에서 경기까지 이어지는지.
// 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e-pages.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000", OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" };
(async () => {
  const browser = await chromium.launch(), errors = [], plain = await browser.newContext({ ...phone, javaScriptEnabled: false }), live = await browser.newContext(phone);
  const open = async (c, url) => { const p = await c.newPage(); p.on("pageerror", (e) => errors.push(`${url} ${e}`)); const r = await p.goto(BASE + url); return { p, status: r.status() }; };
  // 1. 자바스크립트 없이
  const { p: h } = await open(plain, "/"), brand = await h.locator('.index a[href^="/brand/"]').first().getAttribute("href");
  const pages = { "/": 1500, "/versus": 400, "/finds": 900, [brand]: 700, "/category/products-fashion-denim": 700 }, titles = new Set(), pics = new Set();
  await h.locator("[data-picker] button").click(); await h.waitForSelector("[data-versus]"); const duel = new URL(h.url()).pathname; pages[duel] = 900; check(true, `자바스크립트 없이 두 브랜드 붙이기 → ${await h.title()}`);
  for (const [url, min] of Object.entries(pages)) {
    const { p, status } = await open(plain, url), text = (await p.innerText("body")).replace(/\s+/g, " "), get = (s) => p.locator(s).first().getAttribute("content");
    const links = await p.$$eval("a", (a) => a.filter((x) => /^https:\/\/www\.genrank\.com\/ko-kr\/(c|e|q)\//.test(x.href)).length), pic = await get('meta[property="og:image"]');
    titles.add(await p.title()); pics.add(pic.split("?")[0]);
    check(status === 200 && text.length >= min && text.includes("출처: GenRank.com") && /\d+월 \d+일 주 측정/.test(text) && (url === "/versus" || links > 0) && (await get('meta[name="description"]')).length > 40, `${decodeURIComponent(url)} 글 ${text.length}자, GenRank 자료 링크 ${links}개`);
    const img = await (await fetch(new URL(new URL(pic).pathname + new URL(pic).search, BASE))).arrayBuffer().catch(() => null); check(img && Buffer.from(img).readUInt32BE(16) === 1200, `공유 그림 1200px, ${Math.round(img.byteLength / 1024)}KB`);
    if (url !== "/") fs.writeFileSync(path.join(OUT, `og-${titles.size}.png`), Buffer.from(img));
    await p.close();
  }
  check(titles.size === 6 && pics.size === 6, "제목과 공유 그림이 화면마다 다름");
  for (const u of ["/brand/none", "/category/none", "/versus/x/y"]) check((await open(plain, u)).status === 404, `${u} 404`);
  const map = await (await fetch(`${BASE}/sitemap.xml`)).text(); check((map.match(/<loc>/g) ?? []).length > 100 && map.includes("/brand/") && map.includes("/category/") && map.includes("/versus/"), `사이트맵 ${(map.match(/<loc>/g) ?? []).length}개 주소`);
  const { p: v } = await open(plain, "/"), alts = await v.$$eval(".shots img", (e) => e.map((x) => [x.alt, x.getAttribute("src")])), order = await v.evaluate(() => [...document.querySelectorAll("[data-hero], .shots, .picks, [data-today], [data-facts]")].map((e) => e.className || "today"));
  check(alts.length === 2 && alts.every(([t]) => t.length > 40) && (await Promise.all(alts.map(([, s]) => fetch(BASE + s)))).every((r) => r.ok), `첫 HTML 에 경기 그림 ${alts.length}장과 설명: ${alts[0][0].slice(0, 40)}`);
  const facts = await v.$$eval("[data-fact]", (e) => e.map((x) => ({ n: x.querySelectorAll(".nums-line dd").length, why: x.querySelector(".why").textContent.length, link: x.querySelectorAll('a[href*="genrank.com"]').length, play: x.querySelector(".go").getAttribute("href") })));
  check(facts.length === 3 && facts.every((f) => f.n >= 2 && f.why > 10 && f.link > 0 && f.play.startsWith("/?a=")), "발견마다 근거 수치 · 의외인 이유 · GenRank 링크 · 경기 시작"); check(order[0] === "hero", `맨 위는 두 브랜드 고르기, 그 아래 ${order.length - 1}구역`);
  const { p: go } = await open(await browser.newContext(phone), "/finds"); await go.locator("[data-fact] .go").first().click(); await go.waitForSelector("[data-field]"); check(true, `발견에서 바로 경기 시작: ${(await go.locator(".tname").first().innerText()).split("\n")[0]}`);
  // 2. 맞대결 → 친선경기 → 결과 → 팀 맡기
  const { p } = await open(live, duel); await p.screenshot({ path: path.join(OUT, "versus.png") });
  await p.click("[data-friendly]"); await p.waitForSelector("[data-field]"); check(new URL(p.url()).search === "", "주소의 부탁을 비움"); await p.click("[data-skip]"); await p.waitForSelector("[data-friendly-end]");
  check((await p.innerText("[data-friendly-end]")).includes("감독이 아무것도 하지 않았다면"), "친선경기 결과와 감독 효과"); check((await p.evaluate(() => localStorage.getItem("rankmon.save"))) === null, "친선경기는 기록을 만들지 않음"); await p.screenshot({ path: path.join(OUT, "friendly-end.png"), fullPage: true });
  await p.click("[data-again]"); await p.waitForSelector("[data-field]"); check(true, "다시 붙기");
  const { p: q } = await open(live, "/"); await q.waitForSelector("[data-login]"); await q.waitForTimeout(500); await q.screenshot({ path: path.join(OUT, "landing.png") });
  const id = new URL(await q.locator("[data-offer]").nth(1).evaluate((e) => e.href)).searchParams.get("team"), name = (await q.locator("[data-offer] b").nth(2).innerText()).trim();
  await q.goto(`${BASE}/?team=${id}`); await q.waitForSelector("[data-first]"); check((await q.innerText("h2")).length > 3, `주소로 팀 맡기(${name}): ${await q.innerText("h2")}`);
  await q.reload(); await q.waitForSelector("[data-play]"); check(true, "맡은 뒤에는 홈으로");
  const other = await q.evaluate(() => JSON.parse(localStorage.getItem("rankmon.save")).team.id); const { p: k } = await open(plain, "/"), alt = (await k.$$eval("[data-offer]", (e) => e.map((x) => new URL(x.href).searchParams.get("team")))).find((x) => x !== other);
  await q.goto(`${BASE}/?team=${alt}`); await q.waitForSelector("[data-denied]"); check(true, `이미 감독이면 알림: ${(await q.innerText("[data-denied]")).slice(0, 40)}`); check((await q.evaluate(() => JSON.parse(localStorage.getItem("rankmon.save")).team.id)) === other, "하던 팀은 그대로");
  const c3 = await browser.newContext(phone), { p: d } = await open(c3, "/?go=daily"); await d.waitForSelector("[data-daily-start]"); check(true, "첫 화면에서 오늘의 경기로");
  const { p: f } = await open(live, "/finds"); await f.screenshot({ path: path.join(OUT, "finds.png") }); check((await f.evaluate(() => document.documentElement.scrollWidth)) <= 390, "가로 넘침 없음");
  if (errors.length) check(false, "브라우저 오류: " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(process.exitCode ? "화면 E2E 실패" : "화면 E2E 통과");
})().catch((e) => { console.error(e); console.log("화면 E2E 실패"); process.exit(1); });
