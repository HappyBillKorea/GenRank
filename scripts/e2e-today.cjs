/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 오늘의 경기 전국 순위: 게스트가 오르고, 하루 한 번만 인정하고, 점수를 속일 수 없고, 카드와 다음 경기로 이어지는지. 시험 기록이 남으므로 로컬 DB 에서만 쓴다.
// 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e-today.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000", OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
if (!/localhost|127\.0\.0\.1/.test(BASE)) { console.error("시험 기록이 진짜 순위에 남지 않게 로컬에서만 실행하세요."); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" };
(async () => {
  const b = await chromium.launch(), errors = [], fresh = async (o = {}) => { const p = await (await b.newContext({ ...phone, ...o })).newPage(); p.on("pageerror", (e) => errors.push(String(e))); return p; };
  const text = async (p, s) => (await p.locator(s).first().innerText()).replace(/\s+/g, " "), shot = (p, n, full) => p.screenshot({ path: path.join(OUT, n + ".png"), fullPage: full });
  const start = async (p) => { await p.goto(BASE + "/?go=daily"); await p.click("[data-daily-start]"); await p.waitForSelector("[data-field]"); }, end = async (p) => { await p.click("[data-skip]"); await p.waitForSelector("[data-daily-result]"); };
  const week = (await (await fetch(BASE)).text()).match(/(\d{4}-\d{2}-\d{2})\\?",\\?"fetchedAt/)?.[1];
  // 1. 시험 감독 여럿이 서로 다르게 지휘한다(동시에)
  const names = ["시험 감독 하나", "시험 감독 둘", "시험 감독 셋"];
  const played = await Promise.all([0, 1, 2, 3].map(async (n) => {
    const p = await fresh(); await start(p); const from = Date.now(); let picks = 0;
    if (n) { await p.click("[data-speed]"); await p.waitForTimeout(700 * n); await p.locator("[data-f]:not([disabled]):not([aria-pressed=true])").first().click().catch(() => {}); }
    while (n && Date.now() - from < 14000) { const c = p.locator("[data-choice]").first(); if (await c.count()) { await c.click({ timeout: 800 }).then(() => { picks += 1; }, () => {}); } if (n > 1 && Date.now() - from > 5000 && (await text(p, "[data-sub]").catch(() => "")).includes("3회")) { await p.click("[data-sub]"); await p.locator("[data-bench] button").first().click(); await p.click("[data-confirm]").catch(() => {}); } await p.waitForTimeout(150); }
    await end(p); await p.waitForSelector("[data-my-place]"); if (names[n - 1]) { await p.fill("#daily-nick", names[n - 1]); await p.click("[data-naming] button"); await p.waitForFunction((x) => document.querySelector("[data-me]")?.textContent.includes(x), names[n - 1]); }
    const local = await p.evaluate(() => JSON.parse(localStorage.getItem("rankmon.save")).daily), srv = await p.evaluate(() => fetch("/api/daily").then((r) => r.json()));
    return { p, picks, local, srv };
  }));
  for (const [i, x] of played.entries()) check(x.srv.mine && x.srv.mine.us === x.local.us && x.srv.mine.them === x.local.them && x.srv.mine.rating === x.local.rating, `감독 ${i}: 화면 ${x.local.us}:${x.local.them} 평점 ${x.local.rating} = 서버 재계산 ${x.srv.mine?.us}:${x.srv.mine?.them} ${x.srv.mine?.rating} (승부처 ${x.picks}번, ${x.srv.mine?.rank}위)`);
  const p = played[3].p; await p.reload(); await p.click("[data-daily]"); await p.waitForSelector("[data-my-place]"); await p.waitForTimeout(700); const now = await p.evaluate(() => fetch("/api/daily").then((r) => r.json()));
  check((await text(p, "[data-my-place]")).includes(`오늘 전국 ${now.mine.rank}위`) && now.total >= 4, `내 순위: ${await text(p, "[data-my-place]")}`); const brag = await p.locator("[data-sharecard]").getAttribute("data-brag"); check(brag.includes(`감독 평점 ${now.mine.rating.toFixed(1)}`) && brag.includes(`오늘 전국 ${now.mine.rank}위`) && (now.total >= 20 || !brag.includes("상위")), `결과 카드: "${brag}"`);
  await shot(p, "today-result"); await p.locator("[data-sharecard]").screenshot({ path: path.join(OUT, "today-card.png") }); await p.locator(".today-sec").screenshot({ path: path.join(OUT, "today-mine.png") });
  check(now.rows.every((r, i, a) => !i || r.rating <= a[i - 1].rating) && now.rows.some((r) => r.name === "익명 감독"), `순서대로, 이름 없는 감독은 익명: ${now.rows.map((r) => `${r.rank} ${r.name} ${r.rating}`).join(" / ")}`);
  // 2. 조작 방지
  const post = (q, body) => q.evaluate(async (x) => { const r = await fetch("/api/daily", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(x) }); return { s: r.status, b: await r.json() }; }, body), day = now.day;
  const twice = await post(p, { day, week, acts: [] }); check(twice.s === 200 && twice.b.again && twice.b.board.total === now.total && twice.b.board.mine.rating === now.mine.rating, "같은 기기에서 다시 보내면 처음 기록이 그대로");
  const cheat = await fresh(); await cheat.goto(BASE); const forged = await post(cheat, { day, week, acts: [], us: 99, them: 0, rating: 10, score: 999999 }), auto = played[0].local; check(forged.b.board.mine.us === auto.auto[0] && forged.b.board.mine.rating < 10, `99:0 이라고 보내도 서버는 ${forged.b.board.mine.us}:${forged.b.board.mine.them}로 계산`);
  const bad = await fresh(); await bad.goto(BASE); check((await post(bad, { day, week, acts: [{ t: 1, k: "pick", i: 0 }] })).b.error === "rules" && (await post(bad, { day: "2026-01-01", week, acts: [] })).b.error === "day" && (await post(bad, { day, week: "2026-01-04", acts: [] })).b.error === "week" && (await post(bad, { day, week, acts: "x" })).b.error === "shape", "없는 승부처, 지난 날, 다른 주, 깨진 기록은 거절");
  check(JSON.stringify(now).match(/device|account|email|id"/) === null, "순위 응답에 기기 · 계정 표식이 없음");
  // 3. 자바스크립트 없이도 순위가 읽힌다
  const raw = await fresh({ javaScriptEnabled: false }); await raw.goto(BASE + "/today"); check((await raw.locator("[data-board] li").count()) >= 4 && (await raw.innerText("main")).includes("시험 감독"), `첫 HTML 의 순위: ${await text(raw, "[data-board]")}`); await shot(raw, "today-page"); await raw.goto(BASE); check((await raw.locator("[data-board] li").count()) === 3 && (await text(raw, "[data-comeback]")).includes("내일 새 대진") && /\d+승/.test(await text(raw, "[data-example]")), "첫 화면 HTML 에 오늘의 1~3위, 다시 올 이유, 실제 승패 숫자");
  // 4. 서버가 안 될 때: 안내하고, 다시 누르면 올린다
  const off = await fresh(); await start(off); await off.route("**/api/daily", (r) => r.abort()); await end(off); await off.waitForSelector("[data-board-fail]"); check((await text(off, "[data-board-fail]")).includes("이어서 올려요") && (await off.locator("[data-sharecard]").isVisible()), `끊겼을 때: ${await text(off, "[data-board-fail]")}`); await off.unroute("**/api/daily"); await off.click("[data-board-fail] button"); await off.waitForSelector("[data-my-place]"); check(true, `다시 누르면 ${await text(off, "[data-my-place]")}`);
  // 5. 결과에서 바로 다음 경기
  await off.click("[data-next]"); await off.waitForSelector("[data-field]"); check(!(await text(off, ".clock")).includes("오늘의 경기"), `오늘의 경기 결과에서 바로 내 팀의 다음 경기: ${await text(off, ".tname")}`); await off.click("[data-skip]"); await off.waitForSelector("[data-outcome]"); const label = await text(off, "[data-next]"), url = off.url(); await shot(off, "result-next"); await off.click("[data-next]"); await off.waitForSelector("[data-field]"); check(off.url() === url && label.includes("바로"), `"${label}"를 누르면 화면 이동 없이 다음 경기`);
  // 6. 맞대결 바로 아래의 뒤집기 버튼: 진 팀의 감독이 된다
  const d = await fresh(); await d.goto(BASE); await d.locator("[data-picker] button").click(); await d.waitForSelector("[data-versus]"); const y = await d.locator("[data-friendly]").evaluate((e) => ({ bottom: e.getBoundingClientRect().bottom, prev: e.previousElementSibling.className })), who = await text(d, "[data-friendly] small"); check(y.prev === "duel-score" && y.bottom <= 844, `뒤집기 버튼이 결과 바로 아래, 화면 안(${Math.round(y.bottom)}px): ${await text(d, "[data-friendly]")}`); await shot(d, "versus-revenge"); await d.click("[data-friendly]"); await d.waitForSelector("[data-field]"); check(who.startsWith((await d.locator(".tname").first().innerText()).split("\n")[0]), "그 팀의 감독으로 시작");
  // 7. 스크롤 없이 시작
  for (const [w, h] of [[320, 568], [360, 640], [390, 664], [390, 844], [1366, 768]]) { const q = await fresh({ viewport: { width: w, height: h }, isMobile: w < 1000 }); await q.goto(BASE); const r = await q.evaluate(() => [...document.querySelectorAll("[data-picker] select, [data-picker] button, [data-comeback]")].map((e) => Math.round(e.getBoundingClientRect().bottom))); check(r.length === 4 && Math.max(...r) <= h, `${w}×${h}: 고르는 칸, 버튼, 다시 올 이유가 ${Math.max(...r)}px 안에`); await q.context().close(); }
  if (errors.length) check(false, "브라우저 오류: " + errors.slice(0, 3).join(" | "));
  await b.close(); console.log(process.exitCode ? "오늘의 순위 E2E 실패" : "오늘의 순위 E2E 통과");
})().catch((e) => { console.error(e); process.exit(1); });
