/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 전적: 기록 없음 화면 → 경기 3판 → 새로고침 유지 → 상세 펼침 → 초기화 확인 → 예전 저장본 옮기기 → 손상 안내.
// 시계를 빨리 돌려 1분 안에 끝난다. 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e-records.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000";
const OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.clock.install();
  // 전적만 보므로 경기 장면은 그리지 않는다(빨리 감기가 훨씬 빨라진다).
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  const shot = (n, full) => page.screenshot({ path: path.join(OUT, `${n}.png`), fullPage: !!full });
  const tab = (n) => page.click(`.tabs button:has-text("${n}")`);
  const store = (k = "rankmon.save") => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), k);
  const text = async (s) => (await page.innerText(s)).replace(/\s+/g, " ");
  const play = async () => {
    await page.waitForSelector(".match");
    await page.clock.runFor(12_000);
    const f = await page.getAttribute('[data-f][aria-pressed="true"]', "data-f");
    await page.click(`[data-f="${f === "attack" ? "defense" : "attack"}"]`);
    await page.clock.runFor(16_000);
    await page.click("[data-sub]"); await page.locator("[data-bench] .pick").first().click(); await page.click("[data-confirm]");
    for (let i = 0; i < 40 && !(await page.locator("[data-finish]").count()); i++) await page.clock.runFor(1_000);
    const s = [Number(await page.innerText("[data-us]")), Number(await page.innerText("[data-them]"))];
    await page.click("[data-finish]"); await page.waitForSelector("[data-sharecard]");
    return s;
  };

  await page.goto(BASE);
  await page.locator("[data-offer]").first().click();
  await page.waitForSelector("[data-first]");
  // 첫 경기 전에 새로고침하고 기록 탭을 연다
  await page.reload(); await page.waitForSelector("[data-play]"); await tab("기록");
  check((await text("[data-empty]")).includes("아직 경기 기록이 없어요"), "기록이 없을 때: 안내와 첫 경기 버튼"); await shot("r0-empty");
  const p0 = await store("rankmon.profile");
  check(/^[0-9a-f-]{36}$/.test(p0.id) && Object.keys(p0).join() === "v,id,nickname,since", "익명 프로필: 임의 ID · 닉네임 · 시작일만");
  await page.click("[data-empty] .btn");
  const scores = [await play()];
  for (let i = 0; i < 2; i++) { await page.click('button:has-text("다음 경기")'); scores.unshift(await play()); }
  await page.click("[data-home]"); await page.waitForSelector("[data-play]"); await tab("기록");
  const before = [await text("[data-totals]"), await text("[data-recent]"), await text("[data-rivals]"), await text("[data-derby-record]")];
  const v = await store();
  check(v.matches.length === 3 && JSON.stringify(v.matches.map((m) => [m.us, m.them])) === JSON.stringify(scores), `경기 3판 저장: ${scores.map((s) => s.join(":")).join(", ")}`);
  check(v.matches.every((m) => m.scorers.filter((s) => s.us).length === m.us && m.scorers.filter((s) => !s.us).length === m.them && m.formations.length === 2 && m.subs === 1), "득점 선수 · 포메이션 · 교체 횟수가 경기와 일치");
  await page.reload(); await page.waitForSelector("[data-play]"); await tab("기록");
  const after = [await text("[data-totals]"), await text("[data-recent]"), await text("[data-rivals]"), await text("[data-derby-record]")];
  check(JSON.stringify(before) === JSON.stringify(after), `새로고침 뒤 그대로: ${after[0]}`);
  check((await store("rankmon.profile")).id === p0.id, "익명 ID 유지");
  console.log("  ", after[3], "|", after[2]);
  await page.click('button:has-text("닉네임 정하기")'); await page.fill('[aria-label="닉네임"]', "밤의지휘자"); await page.click(".me .btn");
  check((await text("[data-nickname]")) === "밤의지휘자 감독", "닉네임 저장");
  await page.evaluate(() => window.scrollTo(0, 0)); await shot("r1-totals"); await shot("r1-full", true);
  await page.locator("[data-game]").first().locator("summary").click();
  const more = await text("[data-game] .game-more");
  check(/감독 평점 [\d.]+/.test(more) && /우리 득점/.test(more) && /포메이션 .+ → /.test(more) && /교체 1회/.test(more), `상세 펼침: ${more}`);
  await page.locator("[data-recent]").scrollIntoViewIfNeeded(); await page.evaluate(() => document.querySelector("[data-recent]").scrollIntoView({ block: "start" })); await shot("r2-detail");
  check((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, "가로로 넘치지 않음");

  // 초기화: 범위 → 확인 → 기록만
  await page.click("[data-reset]");
  await page.clock.runFor(300); await shot("r3-reset");
  check((await text("[data-scope]")).includes("남는 것") && (await store()).matches.length === 3, `기록만 지우기 범위: ${await text("[data-scope]")}`);
  await page.click('[role="radio"]:has-text("처음부터")'); await shot("r4-reset-all");
  check((await text("[data-scope]")).includes("해금한 팀"), `모두 지우기 범위: ${await text("[data-scope]")}`);
  await page.click('[role="radio"]:has-text("경기 기록만")'); await page.click("[data-reset-next]"); await shot("r5-reset-confirm");
  check((await store()).matches.length === 3, "확인 단계에서는 아직 지우지 않음");
  await page.click("[data-reset-go]");
  const c = await store();
  check(c.matches.length === 0 && c.team.id === v.team.id && Object.keys(c.unlocked).length === Object.keys(v.unlocked).length && JSON.stringify(c.league) === JSON.stringify(v.league) && c.coins === v.coins, "기록만 지워지고 팀 · 해금 · 리그 · 코인은 남음");

  // 예전 저장본(스키마 2) 옮기기
  await page.evaluate((v) => {
    const { matches, carry, ...rest } = v; void carry;
    const old = { ...rest, v: 2, record: { win: 5, draw: 1, loss: 2 }, history: matches.map((m) => ({ at: m.at, week: m.week, tier: m.tier, mine: m.mine.name, rival: m.rival.name, derby: m.derby, us: 1, them: 0, rating: m.rating, outcome: "win" })) };
    localStorage.clear(); localStorage.setItem("rankmon.team.v3", JSON.stringify(old));
  }, v);
  await page.reload(); await page.waitForSelector("[data-play]"); await tab("기록");
  const m = await store(), t = await text("[data-totals]");
  check(m.v === 3 && m.team.id === v.team.id && t.includes("5승 1무 2패"), `예전 저장본 옮김: ${t}`);
  await shot("r6-migrated");

  // 손상된 저장본
  await page.evaluate(() => localStorage.setItem("rankmon.save", '{"v":3,"team":'));
  await page.reload(); await page.waitForSelector("[data-broken]");
  check((await page.evaluate(() => localStorage.getItem("rankmon.save"))) === '{"v":3,"team":', "손상: 안내만 하고 원본은 그대로");
  await page.click('button:has-text("처음부터 새로 시작")'); await shot("r7-broken");
  check((await text("[data-confirm-broken]")).includes("해금한 팀"), "손상 초기화도 확인 단계와 범위 표시");
  await page.click('button:has-text("지우고 새로 시작")'); await page.waitForSelector("[data-offer]");
  check((await page.locator("[data-offer]").count()) === 3, "새로 시작하면 팀 고르기로");
  if (errors.length) check(false, "브라우저 오류: " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(process.exitCode ? "전적 E2E 실패" : "전적 E2E 통과");
})().catch((e) => { console.error(e); process.exit(1); });
