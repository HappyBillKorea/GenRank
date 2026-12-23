/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 카테고리 리그: 리그 고르기 → 리그별로 따로 이어지는 순위 → 통합 순위 → 리그별 · 통합 감독 순위.
// 만든 계정은 끝에서 탈퇴시킨다. 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e-leagues.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000", OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
const tag = Date.now().toString(36).slice(-6), PW = "correct horse 9";

(async () => {
  const browser = await chromium.launch(), errors = [];
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" })).newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  const text = async (s) => (await p.locator(s).first().innerText()).replace(/\s+/g, " ").trim();
  const shot = (n) => p.screenshot({ path: path.join(OUT, `${n}.png`) });
  const save = () => p.evaluate(() => JSON.parse(localStorage.getItem("rankmon.save")));
  const tab = (n) => p.click(`.tabs button:has-text("${n}")`);
  const wide = async (n) => { const w = await p.evaluate(() => document.documentElement.scrollWidth); if (w > 390) check(false, `${n} 가로 넘침 ${w}`); };
  const play = async (times) => { for (let i = 0; i < times; i++) { await p.click("[data-play]"); await p.click("[data-go]"); await p.waitForSelector("[data-field]"); await p.click("[data-skip]"); await p.waitForSelector("[data-sharecard]"); await p.click("[data-home]"); await p.waitForSelector("[data-play]"); } };

  await p.goto(BASE); await p.locator("[data-offer]").first().click(); await p.waitForSelector("[data-first]"); await p.reload(); await p.waitForSelector("[data-play]");
  const home = await text("[data-league-name]"), v0 = await save(); check(v0.group !== "open" && home.endsWith("리그"), `처음 리그: ${v0.team.name} → ${home}`);
  await play(3); const v1 = await save(); check(v1.matches.every((m) => m.league === v0.group), "경기 기록에 리그가 남음"); await shot("league-home"); await wide("홈");
  await p.click("[data-leagues-open]"); await p.waitForSelector("[data-leagues]"); await shot("leagues"); await wide("리그 고르기");
  const rows = await p.$$eval("[data-pick]", (e) => e.map((x) => `${x.innerText.replace(/\s+/g, " ")}${x.disabled ? "(못 나감)" : ""}`)); check(rows.length === 5, rows.join(" | "));
  const locked = await p.locator("[data-pick]:disabled").count(); check(locked === 0 || rows.some((r) => r.includes("부문 선수가 없어요")), `나갈 수 없는 리그 ${locked}개는 이유 표시`);
  await p.click('[data-pick="open"]'); await p.waitForSelector("[data-opponents]"); check((await text(".lgname")) === "오픈 리그" && (await save()).league.season.games.length === 0, "오픈 리그는 새 시즌으로 시작"); await p.click(".back");
  await play(2); const v2 = await save(); check(v2.league.season.games.length === 8 && v2.parked[v0.group].season.games.length === 12 && JSON.stringify(v2.parked[v0.group]) === JSON.stringify(v1.league), "하던 리그는 그대로 쉬고 있음");
  // 리그별 · 통합 순위표
  await tab("기록"); await p.waitForSelector('[data-standings="open"]'); check((await p.locator("[data-standings] tbody tr").count()) === 8, `${await text("[data-standings] h2")}: 8팀`);
  await p.click(`[data-standings] [data-league="${v0.group}"]`); check((await text("[data-standings] h2")) === `${home} 순위` && (await text("[data-standings]")).includes("3/10경기"), `${home} 순위는 따로`); await p.locator("[data-standings]").scrollIntoViewIfNeeded(); await shot("standings-league");
  await p.click('[data-standings] [data-league="all"]'); const t = await text("[data-standings] .mine"); check((await text("[data-standings] h2")) === "통합 순위" && / 5 \d-\d-\d /.test(t), `통합 순위의 내 줄(5경기): ${t}, 전체 ${await p.locator("[data-standings] tbody tr").count()}팀`); await p.locator("[data-standings]").scrollIntoViewIfNeeded(); await shot("standings-total"); await wide("기록");
  check((await p.locator("[data-by-league] li").count()) === 2, `리그별 내 전적: ${await text("[data-by-league] ul")}`);
  // 새로고침 · 돌아가기
  await p.reload(); await p.waitForSelector("[data-play]"); await p.click("[data-leagues-open]"); await p.click(`[data-pick="${v0.group}"]`); await p.waitForSelector("[data-opponents]"); check(JSON.stringify((await save()).league) === JSON.stringify(v1.league), "돌아오면 순위와 잠금이 그대로"); await p.click(".back"); await play(3);
  // 감독 순위
  await p.locator("[data-signup]").first().click(); for (const [k, x] of [["nickname", `리그${tag}`], ["email", `lg-${tag}@example.com`], ["password", PW], ["confirm", PW]]) await p.fill(`#${k}`, x); await p.setChecked('[name="agree"]', true); await p.click("[data-submit]"); await p.waitForSelector("[data-joined]"); await p.click("[data-joined-go]");
  await tab("기록"); await p.waitForSelector('[data-sync="ok"]', { timeout: 15000 }); await p.locator("[data-open-ranking]").first().click(); await p.waitForSelector("[data-me]"); check((await text("[data-rank-title]")) === "통합 감독 순위" && (await text("[data-me]")).includes(`리그${tag}`), `통합: ${await text("[data-me]")}`); await shot("ranking-total");
  await p.click(`[data-ranking] [data-league="${v0.group}"]`); await p.waitForSelector("[data-me]"); const l = await text("[data-me]"); check((await text("[data-rank-title]")) === `${home} 감독 순위` && l.includes(`리그${tag}`), `${home}: ${l}`); await shot("ranking-league");
  await p.click('[data-ranking] [data-league="open"]'); await p.waitForSelector("[data-my-rank]"); check((await text("[data-my-rank]")).includes("3경기 더"), `오픈(2경기): ${await text("[data-my-rank]")}`); await wide("감독 순위");
  await p.click(".back"); await tab("기록"); await p.click("[data-withdraw]"); await p.fill("#bye", PW); await p.click("[data-withdraw-go]"); await p.waitForSelector("[data-left]");
  if (errors.length) check(false, "브라우저 오류: " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(process.exitCode ? "리그 E2E 실패" : "리그 E2E 통과");
})().catch((e) => { console.error(e); console.log("리그 E2E 실패"); process.exit(1); });
