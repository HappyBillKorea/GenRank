/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 재미 요소: 약점 공략 → 승부처 → 보스 · 결정전 → 급상승 임대 → 별명 → 오늘의 경기.
// 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e-fun.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000", OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" };

(async () => {
  const browser = await chromium.launch(), errors = [];
  const fresh = async () => { const p = await (await browser.newContext(phone)).newPage(); p.on("pageerror", (e) => errors.push(String(e))); await p.goto(BASE); await p.locator("[data-offer]").first().click(); await p.waitForSelector("[data-first]"); await p.reload(); await p.waitForSelector("[data-play]"); return p; };
  const text = async (p, s) => (await p.locator(s).first().innerText()).replace(/\s+/g, " ").trim();
  const shot = (p, n, full) => p.screenshot({ path: path.join(OUT, `${n}.png`), fullPage: !!full });
  const save = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("rankmon.save")));
  const put = async (p, v) => { await p.evaluate((v) => localStorage.setItem("rankmon.save", JSON.stringify(v)), v); await p.reload(); await p.waitForSelector("[data-play]"); };
  const wide = async (p, n) => { const w = await p.evaluate(() => document.documentElement.scrollWidth); if (w > 390) check(false, `${n} 가로 넘침 ${w}`); };

  const match = (async () => {
    const p = await fresh(), t0 = Date.now();
    await p.click("[data-play]"); await p.waitForSelector("[data-brief]"); await wide(p, "경기 전");
    const weak = await text(p, "[data-weak]"); check(/약점 .+ 득점 확률 \+5%p/.test(weak), `약점: ${weak}`);
    if ((await p.getAttribute("[data-weak]", "data-weak")) === "open") await shot(p, "brief-open");
    for (const f of ["attack", "balanced", "defense"]) { if ((await p.getAttribute("[data-weak]", "data-weak")) === "met") break; await p.click(`[data-form="${f}"]`); }
    const met = (await p.getAttribute("[data-weak]", "data-weak")) === "met"; if (/나가기/.test(weak)) check(met, "포메이션을 맞추면 약점 공략 표시"); await shot(p, "brief-met");
    await p.click("[data-go]"); await p.waitForSelector("[data-field]");
    let n = 0;
    const titles = [];
    for (; n < 2; n++) {
      if (!(await p.waitForSelector("[data-clutch]", { timeout: 40_000 }).catch(() => null))) break;
      const t1 = Number(await p.getAttribute(".match", "data-t")), line = await text(p, "[data-clutch]"); titles.push(await text(p, "[data-clutch] .row b")); await p.waitForTimeout(400); await shot(p, `clutch-${n + 1}`); await wide(p, "승부처");
      const box = await p.locator("[data-choice]").first().boundingBox(); check(box.height >= 90 && box.y + box.height <= 844, `승부처 ${n + 1}: ${line} | 버튼 ${box.width | 0}×${box.height | 0}`);
      if (n === 0) {
        const want = await p.locator("[data-choice]").nth(1).getAttribute("data-choice"); await p.locator("[data-choice]").nth(1).click(); await p.waitForTimeout(80);
        const t2 = Number(await p.getAttribute(".match", "data-t")); check(t2 - t1 < 0.35, `고르는 동안 시계가 느려짐: ${t1} → ${t2}초`); check(!(await p.locator("[data-clutch]").count()) && Math.abs(Number((await text(p, "[data-note]")).match(/→ ([\d.]+)%/)?.[1]) - Number(want)) <= 0.51, `고른 결과: ${await text(p, "[data-note]")}`);
        const before = await p.evaluate(() => document.querySelector("[data-field]").dataset.log); await p.waitForFunction((b) => JSON.parse(document.querySelector("[data-field]").dataset.log).shot > JSON.parse(b).shot, before, { timeout: 8000 }); await p.waitForTimeout(700);
        await p.click("[data-say]"); const f = await text(p, "[data-feed]"); await p.click('[aria-label="닫기"]'); if (/몰아|패스로|세트피스|돌파|직접/.test(line)) console.log("  중계 내역:", f.slice(0, 170));
      } else { const t = Date.now(); await p.waitForSelector("[data-clutch]", { state: "detached", timeout: 8000 }); check(Date.now() - t < 6000, "고르지 않으면 5초 뒤 저절로 이어짐"); }
    }
    check(n === 2 && titles[0] !== titles[1], `승부처 ${n}번, 서로 다른 상황: ${titles.join(" / ")}`); await p.waitForSelector("[data-finish]", { timeout: 60_000 }); console.log(`  한 경기 ${((Date.now() - t0) / 1000).toFixed(0)}초`);
  })();

  const rest = (async () => {
    const p = await fresh(); let v = await save(p);
    await shot(p, "home-fun", true); await wide(p, "홈");
    check((await p.locator("[data-risers] li").count()) === 3, `급상승: ${await text(p, "[data-risers] ul")}`);
    await put(p, { ...v, coins: 1000 }); await p.click("[data-loan]"); await p.waitForTimeout(400); const half = await p.locator(".deal", { hasText: "급상승 반값" }).count(); check(half >= 1, `임대 시장에 반값 ${half}명`); await shot(p, "loan-risers"); await p.click('[aria-label="닫기"]');
    // 보스: 바로 위에 보스만 남은 순위표를 만들어 이길 때까지 도전
    const boss = v.league.season.teams[0], games = [...Array.from({ length: 6 }, () => ({ a: "me", b: "-", x: 2, y: 0 })), ...Array.from({ length: 5 }, () => ({ a: boss.id, b: "-", x: 3, y: 0 }))]; while (games.length < 36) games.push({ a: "-", b: "-", x: 0, y: 0 });
    const goal = (n, m) => ({ us: true, name: n, minute: m }), label = v.cards.find((c) => v.starters.includes(c.id) && c.label)?.label;
    const past = Array.from({ length: 2 }, (_, i) => ({ id: `old-${i}`, at: 1000 - i, week: v.form.week, mine: v.team, rival: { id: "x", name: "예전 상대" }, us: 2, them: 0, outcome: "win", tier: 0, derby: "시험", rating: 7, scorers: [goal(label, 80), goal(label, 82)], formations: ["balanced"], subs: 0 }));
    const near = { ...v, matches: past, league: { tier: 0, season: { ...v.league.season, games } } };
    let won = false, saw = false;
    for (let i = 0; i < 25 && !won; i++) {
      await put(p, near); await p.click("[data-play]"); await p.waitForSelector("[data-brief]");
      if (!i) { check((await text(p, "[data-decider]")).startsWith("승격 결정전") && (await text(p, ".bossline")).includes("100코인") && (await text(p, ".versus")).includes(boss.name), `결정전과 보스: ${await text(p, "[data-decider]")}`); await shot(p, "brief-boss"); }
      await p.click("[data-go]"); await p.waitForSelector("[data-field]"); if (!saw) { saw = true; check((await text(p, ".clock")).includes("승격 결정전"), "경기 화면에도 결정전 표시"); }
      await p.click("[data-skip]"); await p.waitForSelector("[data-sharecard]"); won = (await p.locator("[data-boss]").count()) > 0;
    }
    check(won && (await text(p, "[data-finish-season]")).includes("승격"), `보스를 이김: ${await text(p, "[data-boss]")} / ${await text(p, "[data-finish-season]")}`); await shot(p, "result-boss", true);
    await p.click("[data-home]"); await p.click('.tabs button:has-text("기록")'); check((await text(p, "[data-stars]")).includes("더비의 사나이"), `별명: ${await text(p, "[data-stars]")}`); await p.locator("[data-stars]").scrollIntoViewIfNeeded(); await shot(p, "records-stars");
    // 오늘의 경기
    await p.click('.tabs button:has-text("홈")'); await p.click("[data-daily]"); await p.waitForSelector("[data-daily-start]"); await shot(p, "daily"); const pair = await text(p, ".vs");
    v = await save(p); await p.click("[data-daily-start]"); await p.waitForSelector("[data-field]"); check((await text(p, ".clock")).includes("오늘의 경기"), "오늘의 경기 시작"); await p.click("[data-skip]"); await p.waitForSelector("[data-daily-result]"); const r = await text(p, "[data-daily-result]"), w = await save(p);
    check(w.matches.length === v.matches.length && w.coins === v.coins + 50 && w.daily.us === w.daily.auto[0] && w.daily.them === w.daily.auto[1], `${r} | 전적 그대로, 코인 +50, 개입하지 않으면 자동 결과와 같음`); await shot(p, "daily-result");
    await p.reload(); await p.waitForSelector("[data-daily]"); await p.click("[data-daily]"); check((await p.locator("[data-daily-result]").count()) === 1 && !(await p.locator("[data-daily-start]").count()), "하루 한 번: 다시 열면 결과만 보임");
    const q = await fresh(); await q.click("[data-daily]"); await q.waitForSelector(".vs"); check((await text(q, ".vs")) === pair, `다른 사람도 같은 대진: ${pair}`);
  })();
  await Promise.all([match, rest]);
  if (errors.length) check(false, "브라우저 오류: " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(process.exitCode ? "재미 E2E 실패" : "재미 E2E 통과");
})().catch((e) => { console.error(e); console.log("재미 E2E 실패"); process.exit(1); });
