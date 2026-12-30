/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 결과 카드와 의견 갈림 확인: 카드가 만들어지고, 공유 창이 없으면 저장되고, 공유한 주소를 열면 같은 대진인지. 갈림 수치가 화면의 언급 수와 맞는지.
// 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e-share.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000", OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" };
(async () => {
  const b = await chromium.launch(), errors = [], fresh = async (sheet) => {
    const c = await b.newContext({ ...phone, acceptDownloads: true }), p = await c.newPage(); p.on("pageerror", (e) => errors.push(String(e)));
    // 휴대폰의 공유 창을 흉내 낸다. sheet 가 false 면 공유 창이 없는 브라우저다.
    await p.addInitScript((on) => { Object.defineProperty(navigator, "canShare", { value: on ? (d) => !!d.files?.length : undefined }); Object.defineProperty(navigator, "share", { value: on ? async (d) => { window.__shared = { text: d.text, size: d.files[0].size, type: d.files[0].type, active: navigator.userActivation.isActive }; } : undefined }); }, sheet); return p;
  };
  const size = (f) => { const x = fs.readFileSync(f); return `${x.readUInt32BE(16)}×${x.readUInt32BE(20)}`; }, title = (p) => p.locator("h1").first().innerText();
  // 1. 맞대결: 공유 창 → 같은 대진
  { const p = await fresh(true); await p.goto(BASE); await p.locator("[data-picker] button").click(); await p.waitForSelector("[data-versus]"); const before = await title(p); check(!(await p.locator("[data-sharecard]").isVisible()), "누르기 전에는 카드를 숨김"); await p.waitForTimeout(1200);
    await p.click("[data-share]"); await p.waitForFunction(() => window.__shared); const s = await p.evaluate(() => window.__shared), url = s.text.split("\n").at(-1); await p.locator("[data-sharecard]").screenshot({ path: path.join(OUT, "share-versus.png") }); await p.locator("[data-sharebox]").scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(OUT, "share-screen.png") });
    check(s.type === "image/png" && s.size > 100000 && s.active && s.text.includes("승"), `맞대결: 공유 창으로 ${Math.round(s.size / 1024)}KB 그림과 "${s.text.replace("\n", " ")}"`);
    const q = await fresh(true); await q.goto(url); check((await title(q)) === before && (await q.locator(".duel-score").innerText()) === (await p.locator(".duel-score").innerText()), `공유한 주소를 열면 같은 대진: ${await title(q)}`); }
  // 2. 친선경기: 공유 창이 없으면 저장
  { const p = await fresh(false); await p.goto(BASE); await p.locator("[data-picker] button").click(); await p.click("[data-friendly]"); await p.waitForSelector("[data-field]"); await p.click("[data-skip]"); await p.waitForSelector("[data-friendly-end]"); const [dl] = await Promise.all([p.waitForEvent("download"), p.click("[data-share]")]), f = path.join(OUT, "share-friendly.png"); await dl.saveAs(f);
    const alt = await p.locator("[data-sharecard]").getAttribute("aria-label"), score = (await p.locator(".big-score").innerText()).replace(/\s/g, ""); check(size(f) === "1080×1350" && alt.replace(" 대 ", ":").replace(/\s/g, "").includes(score), `친선경기: 공유 창이 없으면 ${size(f)} 저장, ${alt}`); }
  // 3. 리그 경기
  { const p = await fresh(false); await p.goto(BASE); await p.waitForSelector("[data-login]", { state: "attached" }); await p.locator("[data-offer]").first().click(); await p.click("[data-first]"); await p.waitForSelector("[data-field]"); await p.click("[data-skip]"); await p.waitForSelector("[data-sharecard]"); const [dl] = await Promise.all([p.waitForEvent("download"), p.click("[data-share]")]), f = path.join(OUT, "share-league.png"); await dl.saveAs(f); check(size(f) === "1080×1350", `리그 경기: ${await p.locator("[data-sharecard]").getAttribute("aria-label")}`);
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {}); await p.click("[data-copy]"); await p.waitForTimeout(300); const url = await p.evaluate(() => navigator.clipboard.readText()), q = await fresh(false); await q.goto(url); check(/\/versus\//.test(url) && (await title(q)).includes(" 대 "), `리그 경기의 주소도 같은 대진: ${await title(q)}`); }
  // 4. 의견 갈림: 화면에 적힌 횟수로 지수를 다시 계산해 본다
  { const c = await b.newContext({ ...phone, javaScriptEnabled: false }), p = await c.newPage(); await p.goto(`${BASE}/split`); const rows = await p.$$eval("li[data-divide]", (e) => e.map((x) => ({ i: Number(x.dataset.divide), name: x.querySelector("h3").textContent, votes: [...x.querySelectorAll("[data-votes] > li")].map((v) => [v.querySelector("span").textContent, ...v.querySelector("small").textContent.match(/\d+/g).map(Number)]) })));
    check(rows.length === 5 && rows.every((r) => { const k = r.votes.map((v) => v[2] / v[1]); return Math.round((Math.max(...k) - Math.min(...k)) * 100) === r.i && r.votes.every((v) => v[1] >= 10 && v[2] <= v[1]); }) && rows.every((r, i) => !i || rows[i - 1].i >= r.i), `갈림 지수 5팀 모두 적힌 횟수와 일치: ${rows.map((r) => r.name).join(", ")}`);
    console.log("•", rows[0]?.votes.map((v) => `${v[0]} ${v[1]}번 중 ${v[2]}번`).join(" / ")); await p.screenshot({ path: path.join(OUT, "split-screen.png") });
    await p.goto(BASE); const f = p.locator('[data-fact="split"]'), text = (await f.innerText()).replace(/\s+/g, " "); check(text.includes(rows[0].name.replace(/, 갈림 지수 \d+$/, "")) && text.includes(`${rows[0].votes[0][1]}번 중 ${rows[0].votes[0][2]}번`) && text.includes("출처: GenRank.com"), `첫 HTML 의 발견: ${text.slice(0, 130)}`);
    const more = await f.locator(".acts-line a").last().getAttribute("href"); await p.goto(BASE + more.split("#")[0]); const team = await title(p); check(Number(await p.locator("#votes").getAttribute("data-divide")) === rows[0].i, `브랜드 화면에도 같은 지수: ${team} ${rows[0].i}`); await p.locator("#votes").scrollIntoViewIfNeeded(); await p.locator("#votes").screenshot({ path: path.join(OUT, "split-brand.png") });
    // 선수 능력치를 만든 자료(부문별 전체 언급 수)와 AI별 언급 수의 합이 같은지
    const [cat, sum, n] = await p.evaluate(() => { const v = [...document.querySelectorAll("#votes [data-votes]")][0]; const t = [...v.children].map((x) => x.querySelector("small").textContent.match(/\d+/g).map(Number)); return [document.querySelector("#votes .out").href, t.reduce((a, x) => a + x[1], 0), t.reduce((a, x) => a + x[0], 0)]; }), rec = await p.locator(".recs li").filter({ has: p.locator(`a[href="${cat}"]`) }).innerText(), rate = Number(rec.match(/100번 물으면 (\d+)번/)[1]);
    check(Math.abs(Math.max(1, Math.round((sum / n) * 100)) - rate) <= 1, `AI별 합계 ${n}번 중 ${sum}번 = 선수 자료의 100번에 ${rate}번`);
    const live = await fresh(true); await live.goto(BASE); await live.locator('[data-fact="split"] .go').click(); await live.waitForSelector("[data-field]"); check((await live.locator(".tname").first().innerText()).startsWith(team), `발견에서 ${team} 팀으로 경기 시작`); }
  if (errors.length) check(false, "브라우저 오류: " + errors.slice(0, 3).join(" | "));
  await b.close(); console.log(process.exitCode ? "공유 E2E 실패" : "공유 E2E 통과");
})().catch((e) => { console.error(e); console.log("공유 E2E 실패"); process.exit(1); });
