/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 동기화: 탭 숨김 · 2배속 · 바로보기 · 연출 중 예약 · 중복 저장 막기 · 중단된 경기 · 배치.
// 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e-sync.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000";
const OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async () => {
    const page = await (await browser.newContext(phone)).newPage();
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(BASE);
    await page.locator("[data-offer]").first().click();
    await page.click("[data-first]");
    await page.waitForSelector("[data-field]");
    return page;
  };
  const save = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("rankmon.save")));
  const now = async (p) => Number(await p.getAttribute(".match", "data-t"));
  const state = (p) => p.evaluate(() => JSON.stringify([document.querySelector(".match").dataset.t, document.querySelector("[data-us]").textContent, document.querySelector("[data-them]").textContent, [...document.querySelectorAll("[data-token], [data-ball]")].map((e) => e.style.transform)]));
  const hide = (p, v) => p.evaluate((v) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); }, v);

  // 두 경기를 나란히: A 는 2배속으로 끝까지, B 는 탭 숨김과 예약, 바로보기, 새로고침
  const speedRun = (async () => {
    const a = await open(), t0 = Date.now();
    await a.click("[data-speed]");
    await a.waitForTimeout(300);
    await a.screenshot({ path: path.join(OUT, "s1-layout-2x.png") });
    // 승부처가 나오면 곧바로 고른다
    await a.evaluate(() => { const f = () => { document.querySelector("[data-choice]")?.click(); if (!document.querySelector("[data-finish]")) setTimeout(f, 100); }; f(); });
    await a.waitForSelector("[data-finish]", { timeout: 45_000 });
    const sec = (Date.now() - t0) / 1000, v = await save(a);
    check(sec > 28 && sec < 34, `2배속 한 경기 ${sec.toFixed(1)}초`);
    const shown = [Number(await a.innerText("[data-us]")), Number(await a.innerText("[data-them]"))];
    check(v.matches.length === 1 && v.matches[0].us === shown[0] && v.matches[0].them === shown[1], `휘슬과 함께 기록 1판, 화면 점수 ${shown.join(":")}와 같음`);
    await a.screenshot({ path: path.join(OUT, "s2-whistle.png") });
    await a.reload(); await a.waitForSelector("[data-play]");
    check((await save(a)).matches.length === 1 && !(await a.locator("[data-stopped]").count()), "휘슬 뒤 새로고침: 기록 그대로, 중단 안내 없음");
    await a.click("[data-play]"); await a.click("[data-go]"); await a.waitForSelector("[data-field]");
    check((await a.getAttribute("[data-speed]", "data-speed")) === "2", "다음 경기에도 2배속 유지");
  })();

  const rest = (async () => {
    const p = await open();
    // 1. 탭 숨김
    await p.waitForFunction(() => Number(document.querySelector(".match").dataset.t) > 1.5);
    await hide(p, true); await p.waitForTimeout(150);
    const s0 = await state(p); await p.waitForTimeout(3000); const s1 = await state(p);
    await hide(p, false); await p.waitForTimeout(250); const t1 = await now(p);
    check(s0 === s1, `탭을 숨긴 3초 동안 시계 · 점수 · 토큰 · 공이 그대로(${JSON.parse(s0)[0]}초)`);
    check(t1 - Number(JSON.parse(s0)[0]) < 0.6 && t1 > Number(JSON.parse(s0)[0]), `돌아오면 이어서: ${JSON.parse(s0)[0]} → ${t1}초`);
    // 6. 가려지는 것이 없는지
    const box = (s) => p.locator(s).first().boundingBox();
    const [score, field, say, ctl, sub, sp, sk] = await Promise.all([".score", ".pitch-match", "[data-say]", ".controls", "[data-sub]", "[data-speed]", "[data-skip]"].map(box));
    const end = (b) => b.y + b.height;
    check(score.y === 0 && end(score) <= field.y + 1 && end(field) <= say.y + 1 && end(say) <= ctl.y + 1 && end(ctl) <= 845, `위에서부터 점수 ${score.height | 0} · 경기장 ${field.height | 0} · 중계 ${say.height | 0} · 버튼 ${ctl.height | 0}px, 겹침 없음`);
    check([sub, sp, sk].every((b) => b.height >= 48 && b.x >= 0 && b.x + b.width <= 390), `교체 ${sub.width | 0}×${sub.height | 0}, 배속 ${sp.width | 0}×${sp.height | 0}, 바로보기 ${sk.width | 0}×${sk.height | 0}px`);
    // 5. 슛 연출 중 교체: 골 장면을 기다리고, 없으면 선방 장면으로
    const target = await p.evaluate(() => new Promise((ok) => { const f = document.querySelector("[data-field]"); let n = 0; const t0 = performance.now(); const w = () => { const b = f.dataset.busy; if (b === "goal" || (b && performance.now() - t0 > 14_000)) ok(b); else if (n++ > 4000) ok(""); else requestAnimationFrame(w); }; w(); }));
    const before = await p.evaluate(() => document.querySelector("[data-sub]").textContent.trim());
    await p.click("[data-sub]"); await p.locator("[data-bench] .pick").first().click(); await p.click("[data-confirm]");
    const busy = await p.getAttribute("[data-field]", "data-busy"), booked = await p.locator("[data-booked]").count() ? (await p.innerText("[data-booked]")).replace(/\s+/g, " ") : "";
    await p.screenshot({ path: path.join(OUT, "s3-booked.png") });
    check(!!busy && /교체 예약됨/.test(booked), `${target} 연출 중 교체 → ${booked}`);
    await p.waitForFunction(() => /투입/.test(document.querySelector("[data-note]")?.textContent ?? ""), null, { timeout: 5000 });
    const after = await p.evaluate(() => document.querySelector("[data-sub]").textContent.trim());
    check(!(await p.locator("[data-booked]").count()) && before !== after, `연출 직후 적용: ${before} → ${after}, ${(await p.innerText("[data-note] b"))}`);
    await p.click("[data-say]"); await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, "s4-feed.png") });
    check((await p.locator("[data-feed] li").count()) >= 2, "지난 중계는 접혀 있다가 누르면 열림"); await p.click('[aria-label="닫기"]');
    // 2. 바로보기
    const t0 = Date.now(); await p.click("[data-skip]"); await p.waitForSelector("[data-sharecard]"); const ms = Date.now() - t0;
    const v = await save(p), m = v.matches[0];
    check(ms < 1500 && v.matches.length === 1, `결과 바로보기 ${ms}ms, 기록 1판 ${m.us}:${m.them}`);
    check(m.scorers.length === m.us + m.them && m.subs === 1 && (await p.getAttribute("[data-sharecard]", "aria-label")).includes(`${m.us} 대 ${m.them}`), "바로보기 경기도 득점 선수 · 교체까지 똑같이 기록");
    // 3. 결과 화면 새로고침 · 뒤로 갔다 오기
    await p.reload(); await p.waitForSelector("[data-play]");
    const r1 = await save(p); check(r1.matches.length === 1 && r1.coins === v.coins && JSON.stringify(r1.league) === JSON.stringify(v.league), "결과 화면 새로고침: 전적 · 코인 · 리그 그대로");
    check(!(await p.locator("[data-stopped]").count()), "끝난 경기에는 중단 안내가 없음");
    await p.goto("about:blank"); await p.goBack(); await p.waitForSelector("[data-play], [data-sharecard]");
    check((await save(p)).matches.length === 1, "뒤로 갔다 와도 1판");
    // 4. 경기 중 새로고침
    await p.click("[data-play]"); await p.click("[data-go]"); await p.waitForSelector("[data-field]"); await p.waitForTimeout(1500);
    await p.reload(); await p.waitForSelector("[data-play]");
    const r2 = await save(p);
    check((await p.innerText("[data-stopped]")).includes("중단된 경기는 전적에 반영되지 않았어요") && r2.matches.length === 1 && r2.coins === v.coins, "경기 중 새로고침: 홈으로 돌아와 안내, 전적 변화 없음");
    await p.screenshot({ path: path.join(OUT, "s5-stopped.png") });
    await p.reload(); await p.waitForSelector("[data-play]"); check(!(await p.locator("[data-stopped]").count()), "안내는 한 번만");
  })();
  await Promise.all([speedRun, rest]);
  if (errors.length) check(false, "브라우저 오류: " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(process.exitCode ? "동기화 E2E 실패" : "동기화 E2E 통과");
})().catch((e) => { console.error(e); process.exit(1); });
