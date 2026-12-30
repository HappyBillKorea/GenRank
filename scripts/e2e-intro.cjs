/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 경기 시작 확인: 그림이 느리게 오거나 못 와도 빈 단색 화면이 없는지, 골키퍼 이름표가 구분되는지, 가장자리 선수가 잘리지 않는지.
// 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e-intro.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000", OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
(async () => {
  const b = await chromium.launch(), meter = await (await b.newContext()).newPage();
  // 찍은 그림에서 가장 넓게 깔린 한 가지 색의 비율과 금색 비율을 잰다.
  const measure = (png) => meter.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement("canvas"); c.width = 98; c.height = 98; const g = c.getContext("2d"); g.drawImage(i, 0, 0, 98, 98); const d = g.getImageData(0, 0, 98, 98).data, n = new Map(); let gold = 0; for (let k = 0; k < d.length; k += 4) { const key = `${d[k] >> 3},${d[k + 1] >> 3},${d[k + 2] >> 3}`; n.set(key, (n.get(key) ?? 0) + 1); if (d[k] > 190 && d[k + 1] > 140 && d[k + 2] < 110) gold++; } return { flat: Math.max(...n.values()) / 9604, gold: gold / 9604 }; }, `data:image/png;base64,${png.toString("base64")}`);
  const open = async (delay, width = 390) => {
    const c = await b.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true, locale: "ko-KR" }), p = await c.newPage(); let hold = 0;
    await p.route("**/art/*.webp", async (r) => { if (hold === -1 && !r.request().url().includes("-r")) return r.abort(); if (hold > 0) await new Promise((ok) => setTimeout(ok, hold)); await r.continue().catch(() => {}); });
    await p.addInitScript(() => { const r = (window.__i = { shown: 0, bare: 0, wait: 0, first: null }); const f = () => { const e = document.querySelector("[data-intro]"); if (e) { r.shown++; r.first ??= Number(document.querySelector(".match").dataset.t); const box = e.getBoundingClientRect(); if ([...e.querySelectorAll("img")].some((i) => !i.complete || !i.naturalWidth) || [...e.querySelectorAll("img")].some((i) => { const q = i.getBoundingClientRect(); return q.left > box.left + 0.5 || q.right < box.right - 0.5; })) r.bare++; } if (document.querySelector("[data-waiting-match]")) r.wait++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await p.goto(`${BASE}/versus`); const ids = await p.$$eval("select[name=a] option", (o) => o.map((x) => x.value)); hold = delay; return { p, c, ids };
  };
  const { ids } = await open(0), pairs = Array.from({ length: 6 }, (_, i) => [ids[(i * 11 + 3) % ids.length], ids[(i * 17 + 9) % ids.length]]).filter(([x, y]) => x !== y);
  // 1. 빠를 때 · 느릴 때 여러 번 시작
  await Promise.all([0, 0, 700, 1500].map(async (delay, k) => {
    const { p, c } = await open(delay); let worst = { flat: 0, gold: 0 }, n = 0; const seen = [];
    for (const [x, y] of pairs.slice(k % 2 ? 3 : 0, k % 2 ? 6 : 3)) {
      const go = p.goto(`${BASE}/?a=${x}&b=${y}`, { waitUntil: "commit" }); await go; const box = p.locator(".pitch-match"); await box.waitFor();
      for (const end = Date.now() + delay + 1300; Date.now() < end;) { const png = await box.screenshot({ animations: "allow", timeout: 3000 }).catch(() => null); if (!png) continue; const m = await measure(png); n++; worst = { flat: Math.max(worst.flat, m.flat), gold: Math.max(worst.gold, m.gold) }; if (m.flat > 0.5) seen.push(png); }
    }
    const r = await p.evaluate(() => window.__i); if (seen[0]) fs.writeFileSync(path.join(OUT, `intro-flat-${k}.png`), seen[0]);
    check(worst.flat < 0.5 && worst.gold < 0.12 && r.shown > 0 && r.bare === 0 && r.first < 0.3, `그림 ${delay}ms 늦게, 3번 시작: ${n}장 중 한 색이 가장 넓은 순간 ${Math.round(worst.flat * 100)}%, 금색 최대 ${Math.round(worst.gold * 100)}%, 빈 그림 ${r.bare}번, 소개는 ${r.first?.toFixed(2)}초부터`); await c.close();
  }));
  // 2. 그림을 끝내 못 받으면 소개 없이 경기
  { const { p, c } = await open(-1); await p.goto(`${BASE}/?a=${pairs[0][0]}&b=${pairs[0][1]}`); await p.waitForSelector("[data-field]", { timeout: 6000 }); await p.waitForTimeout(700); check((await p.evaluate(() => window.__i.shown)) === 0, "그림을 못 받으면 소개를 건너뛰고 경기 시작"); await c.close(); }
  // 3. 한 경기 동안 골키퍼 이름표 · 가장자리
  await Promise.all([360, 390].map(async (width) => {
    const { p } = await open(0, width), [x, y] = await p.evaluate(() => { const o = [...document.querySelectorAll("select[name=a] option")], f = (n) => o.find((e) => e.textContent === n)?.value; return [f("유니클로"), f("무신사 스탠다드")]; });
    await p.goto(`${BASE}/?a=${x}&b=${y}`); await p.waitForSelector("[data-field]");
    await p.evaluate(() => { const r = (window.__e = { n: 0, cut: 0, near: 99, same: 0, keepers: new Set(), border: new Set() }); const f = () => {
      if (document.querySelector("[data-choice]")) setTimeout(() => document.querySelector("[data-choice]")?.click()); const box = document.querySelector("[data-field]")?.getBoundingClientRect();
      if (box && !document.querySelector("[data-intro]")) {
        for (const e of document.querySelectorAll("[data-token]")) { const o = Number(e.style.opacity); if (e.style.display === "none" || o < 0.6 || e.dataset.bench != null) continue; const s = e.querySelector(".tk-shadow").getBoundingClientRect(), c = (s.left + s.right) / 2, half = s.width / 2; r.n++; if (c - half < box.left - 1 || c + half > box.right + 1) r.cut++; }
        const t = [...document.querySelectorAll("[data-tag]")].filter((e) => e.style.display !== "none"); for (const e of t) { const q = e.getBoundingClientRect(); r.near = Math.min(r.near, q.left - box.left, box.right - q.right, q.top - box.top, box.bottom - q.bottom); }
        const k = t.filter((e) => e.innerText.includes("골키퍼")).map((e) => e.innerText.replace(/\s+/g, " ").trim()); k.forEach((v) => r.keepers.add(v)); if (new Set(k).size < k.length) r.same++; for (const e of t) r.border.add((e.classList.contains("away") ? "상대 " : "우리 ") + getComputedStyle(e).boxShadow.match(/rgb\([^)]*\)/)[0]);
      } if (!document.querySelector("[data-finish]")) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await p.waitForFunction(() => Number(document.querySelector(".match")?.dataset.t) >= 8); await p.screenshot({ path: path.join(OUT, `intro-match-${width}.png`) });
    await p.waitForSelector("[data-finish]", { timeout: 85000 }); const r = await p.evaluate(() => ({ ...window.__e, keepers: [...window.__e.keepers], border: [...window.__e.border] }));
    check(r.cut === 0 && r.near >= 6, `${width}px 한 경기: 선수 ${r.n}번 중 옆에서 잘린 것 ${r.cut}번, 이름표와 경계 사이 최소 ${r.near.toFixed(0)}px`); check(r.same === 0 && r.border.length === 2, `${width}px 골키퍼: ${r.keepers.join(" / ")} · 테두리 ${r.border.join(", ")}`);
  }));
  await b.close(); console.log(process.exitCode ? "시작 E2E 실패" : "시작 E2E 통과");
})().catch((e) => { console.error(e); console.log("시작 E2E 실패"); process.exit(1); });
