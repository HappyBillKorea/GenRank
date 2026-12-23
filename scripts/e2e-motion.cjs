/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 경기 연출: 평상시 · 공격 전개 · 슛 · 선방 · 골 · 교체 · 포메이션 순간을 찍고, 후반 속도 저하와 프레임을 잰다.
// 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e-motion.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000";
const OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
const start = async (page) => {
  await page.goto(BASE);
  await page.locator("[data-offer]").first().click();
  await page.click("[data-first]");
  await page.waitForSelector("[data-field]");
};
const pos = (page) => page.$$eval("[data-token]", (els) => Object.fromEntries(els.filter((e) => Number(e.style.opacity) > 0.5).map((e) => { const m = e.style.transform.match(/translate3d\(([-\d.]+)px, ?([-\d.]+)px/); return [e.dataset.token, [Number(m[1]), Number(m[2]), Number(document.querySelector(`[data-tag="${CSS.escape(e.dataset.token)}"] i`).style.transform.match(/[\d.]+/)?.[0] ?? 1), document.querySelector(`[data-tag="${CSS.escape(e.dataset.token)}"] b`).textContent]]; })));

(async () => {
  const browser = await chromium.launch();
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" };
  // 1. 시계를 한 칸씩 돌리며 순간을 찍는다
  const page = await (await browser.newContext(phone)).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.clock.install();
  const shot = (n) => page.screenshot({ path: path.join(OUT, `${n}.png`) });
  const log = () => page.evaluate(() => JSON.parse(document.querySelector("[data-field]").dataset.log ?? "{}"));
  const time = async () => Number(await page.getAttribute(".match", "data-t"));
  const seen = {}, first = {};
  let prev = null;
  const speeds = { fit: [], tired: [] }; // 필드 선수만, 체력 45 이상과 22 이하로 나눠 잰다
  for (let game = 0; game < 4 && !(seen.goal && seen.save && seen.sub); game++) {
    if (game === 0) {
      await start(page);
      await page.clock.pauseAt(new Date(Date.now() + 60_000)).catch(() => {});
    } else { await page.click('[data-again]'); await page.click('[data-go]'); await page.waitForSelector("[data-field]"); }
    let last = null;
    prev = null;
    for (let i = 0; i < 1300 && !(await page.locator("[data-finish]").count()); i++) {
      await page.clock.runFor(50);
      if (await page.locator("[data-choice]").count()) { await page.locator("[data-choice]").first().click(); await page.clock.runFor(50); }
      const l = await log(), t = await time();
      if (!last) { last = l; continue; }
      if (!seen.idle && t > 1.4 && t < 2.6) { seen.idle = 1; await shot("a1-idle"); }
      if (!seen.build && l.run > last.run && t > 3) { await page.clock.runFor(550); seen.build = 1; await shot("a2-build"); }
      if (!seen.shot && l.shot > last.shot) { await page.clock.runFor(120); seen.shot = 1; first.fx = await page.$$eval("[data-fx], [data-spark]", (e) => e.filter((x) => x.dataset.fx !== "home" && x.dataset.fx !== "away" && Number(x.style.opacity) > 0.2).map((x) => x.dataset.fx ?? "spark")); first.zoom = await page.$eval("[data-zoom]", (e) => e.style.transform); await shot("a3-shot"); }
      if (!seen.save && l.save > last.save) { await page.clock.runFor(60); await shot("a4-save-hit"); await page.clock.runFor(60); seen.save = 1; first.saveFx = await page.$$eval("[data-fx], [data-spark]", (e) => e.filter((x) => Number(x.style.opacity) > 0.2).map((x) => x.dataset.fx ?? "spark")); await shot("a4-save"); }
      if (!seen.goal && l.goal > last.goal) { await page.clock.runFor(150); await shot("a5-goal-hit"); await page.clock.runFor(180); seen.goal = 1; first.goalFx = await page.$$eval("[data-fx], [data-shard]", (e) => e.filter((x) => Number(x.style.opacity) > 0.2).map((x) => x.dataset.fx ?? "shard")); first.net = await page.$$eval("[data-net]", (e) => e.map((x) => x.style.transform)); await shot("a5-goal"); }
      if (!seen.formation && t > 14) {
        const a = await pos(page), f = await page.getAttribute('[data-f][aria-pressed="true"]', "data-f");
        await page.click(`[data-f="${f === "attack" ? "defense" : "attack"}"]`);
        for (let k = 0; k < 80 && !(await page.locator("[data-note]").count()); k++) await page.clock.runFor(50);
        await page.clock.runFor(650);
        seen.formation = 1; first.note = (await page.innerText("[data-note]")).replace(/\s+/g, " "); await shot("a6-formation");
        const b = await pos(page); first.moved = Object.keys(a).filter((k) => b[k] && Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1]) > 12).length;
      }
      if (!seen.sub && t > 32) {
        const before = Object.keys(await pos(page)).length;
        await page.click("[data-sub]"); await page.locator("[data-bench] .pick").first().click(); await page.click("[data-confirm]");
        for (let k = 0; k < 80 && (await page.locator("[data-booked]").count()); k++) await page.clock.runFor(50);
        await page.clock.runFor(420);
        seen.sub = 1; first.during = [before, Object.keys(await pos(page)).length]; await shot("a7-sub");
        await page.clock.runFor(2500); first.after = Object.keys(await pos(page)).length;
      }
      last = await log();
      const p = await pos(page), t2 = await time();
      if (prev && t2 - prev.t > 0.03 && t2 - prev.t < 0.2) for (const k of Object.keys(p)) if (prev.p[k]) (p[k][1] < 90 || p[k][1] > 400 || Number(p[k][3]) === 1 ? [] : p[k][2] >= 0.45 ? speeds.fit : p[k][2] <= 0.22 ? speeds.tired : []).push(Math.hypot(p[k][0] - prev.p[k][0], p[k][1] - prev.p[k][1]) / (t2 - prev.t));
      prev = { p, t: t2 };
    }
    if (game === 0) { const l = await log(); check(l.pass > 15 && l.run > 4 && l.shot > 8, `한 경기 재생: 패스 ${l.pass} · 태클 ${l.tackle} · 침투 ${l.run} · 슛 ${l.shot} · 선방 ${l.save} · 골 ${l.goal}`);
      const goals = Number(await page.innerText("[data-us]")) + Number(await page.innerText("[data-them]")); check(goals === l.goal, `화면 점수 합 ${goals} = 재생한 골 ${l.goal}`); }
    await page.clock.runFor(300); await page.click("[data-finish]"); await page.waitForSelector("[data-sharecard]");
  }
  for (const k of ["idle", "build", "shot", "save", "goal", "formation", "sub"]) check(!!seen[k], `장면 확인: ${k}`);
  check(Number(first.zoom.match(/scale\(([\d.]+)/)?.[1]) > 1.25, `슛 순간 카메라가 당겨짐: ${first.zoom}`);
  check(["burst", "ring", "comet"].every((x) => first.fx?.includes(x)), `슛 효과: ${first.fx}`);
  check(["wave", "flash", "spark"].every((x) => first.saveFx?.includes(x)), `선방 효과: ${[...new Set(first.saveFx)]}`);
  check(["rays", "spot", "shard"].every((x) => first.goalFx?.includes(x)), `골 효과: ${[...new Set(first.goalFx)]}`);
  check(first.net?.some((x) => /scaleY/.test(x)), `골망 흔들림: ${first.net}`);
  check(first.moved >= 3, `포메이션 변경 뒤 ${first.moved}명이 자리를 옮김 | ${first.note}`);
  check(first.during?.[1] > first.during?.[0] && first.after === first.during?.[0], `교체 중 화면의 선수 ${first.during?.join(" → ")}명, 끝난 뒤 ${first.after}명`);
  const top = (a) => { const s = [...a].sort((x, y) => x - y); return [s[Math.floor(s.length * 0.5)], s[Math.floor(s.length * 0.8)]]; };
  const e = top(speeds.fit), z = top(speeds.tired);
  check(z[1] < e[1] * 0.85, /* 원근 때문에 먼 쪽 선수는 화면에서 덜 움직인다 */ `필드 선수 속도(px/초) 가운데값: 체력 45 이상 ${e[0].toFixed(0)} → 22 이하 ${z[0].toFixed(0)}, 빠른 쪽 20%는 ${e[1].toFixed(0)} → ${z[1].toFixed(0)}`);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("rankmon.save")).matches[0]);
  check(saved && saved.scorers.length === saved.us + saved.them, "전적 저장 그대로");

  // 2. 실제 시계로 프레임을 잰다(CPU 4배 느리게)
  const slow = await (await browser.newContext(phone)).newPage();
  await start(slow);
  const cdp = await slow.context().newCDPSession(slow);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const fps = await slow.evaluate(() => new Promise((ok) => { const d = []; let p = performance.now(); const s = p; const f = (n) => { d.push(n - p); p = n; if (n - s < 7000) requestAnimationFrame(f); else { d.sort((a, b) => a - b); ok({ fps: d.length / 7, p95: d[Math.floor(d.length * 0.95)] }); } }; requestAnimationFrame(f); }));
  check(fps.fps > 35 /* 그래픽 장치 없이 CPU 로만, 그것도 4배 느리게 그리는 시험 환경이다. 보통 속도에서는 60이다 */, `CPU 4배 느린 조건에서 초당 ${fps.fps.toFixed(0)}프레임, 95% 프레임 간격 ${fps.p95.toFixed(1)}ms`);
  const moves = await slow.evaluate(() => new Promise((ok) => { const seen = new Set(), t0 = performance.now(); const f = () => { document.querySelectorAll("[data-move]").forEach((e) => seen.add(e.dataset.move)); if (performance.now() - t0 < 6000) requestAnimationFrame(f); else ok([...seen].sort()); }; f(); }));
  check(moves.length >= 5, `6초 동안 나온 전신 동작 ${moves.length}가지: ${moves.join(" ")}`);
  // 3. 탭이 숨겨지면 멈춘다
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  const t = () => slow.getAttribute(".match", "data-t");
  await slow.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
  await slow.waitForTimeout(300); const t1 = await t(), p1 = JSON.stringify(await pos(slow)); await slow.waitForTimeout(900);
  check((await t()) === t1 && JSON.stringify(await pos(slow)) === p1, `탭이 숨겨지면 멈춤(${t1}초에서)`);
  await slow.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); });
  await slow.waitForTimeout(700); check(Number(await t()) - Number(t1) < 1.2 && Number(await t()) > Number(t1), "돌아오면 이어서 진행");
  if (errors.length) check(false, "브라우저 오류: " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(process.exitCode ? "연출 E2E 실패" : "연출 E2E 통과");
})().catch((e) => { console.error(e); process.exit(1); });
