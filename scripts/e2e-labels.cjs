/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 표시 확인: 한 경기를 끝까지 돌리며 이름표 겹침 · 잘림을 매 프레임 재고, 선수층 숫자와 검색 · 공유 메타를 본다.
// 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e-labels.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000", OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
(async () => {
  const browser = await chromium.launch(), errors = [];
  const match = async (width) => {
    const p = await (await browser.newContext({ viewport: { width, height: width === 360 ? 740 : 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" })).newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(BASE); await p.waitForSelector("[data-offer]");
    const offers = await p.$$eval("[data-offer]", (e) => e.map((b) => [b, b.closest("li")]).map(([b, x]) => ({ n: Number(b.dataset.offer), t: x.querySelector(".grow").innerText.replace(/\s+/g, " "), alt: x.querySelector(".depth").getAttribute("aria-label"), dots: x.querySelectorAll(".depth i").length })));
    check(offers.every((o) => o.t.includes(`실제 선수 ${o.n}명 · 유소년`) && o.alt === `실제 선수 ${o.n}명` && o.dots === o.n), `${width}px 팀 선택: ${offers.map((o) => o.t.match(/실제 선수 \d+명 · 유소년 \d+명/)?.[0]).join(" / ")}`);
    if (width === 390) await p.screenshot({ path: path.join(OUT, "labels-pick.png") });
    await p.locator("[data-offer]").first().click(); await p.click("[data-first]"); await p.waitForSelector("[data-field]");
    // 매 프레임 이름표를 재는 검사기. 승부처는 저절로 고른다.
    await p.evaluate(() => {
      const r = (window.__r = { frames: 0, over: 0, out: 0, worst: 0, tags: 0, named: 0, noNumber: 0, cut: 0, small: 99, dup: 0, repeat: 0, banner: 0, seen: {} });
      const f = () => {
        if (document.querySelector("[data-choice]")) setTimeout(() => document.querySelector("[data-choice]")?.click()); // 손가락처럼 프레임 밖에서 누른다
        const box = document.querySelector("[data-field]")?.getBoundingClientRect();
        if (box && !document.querySelector("[data-intro]")) {
          const t = [...document.querySelectorAll("[data-tag]")].filter((e) => e.style.display !== "none").map((e) => ({ e, b: e.getBoundingClientRect() }));
          r.frames++; r.tags += t.length;
          for (const { e, b } of t) {
            if (b.left < box.left - 0.5 || b.right > box.right + 0.5 || b.top < box.top - 0.5 || b.bottom > box.bottom + 0.5) r.out++;
            const n = e.querySelector("b").getBoundingClientRect(); if (n.width < 5 || n.right > b.right + 0.5) r.noNumber++;
            if (!e.classList.contains("num")) { r.named++; const s = e.querySelector("span"); if (s.scrollWidth > s.clientWidth + 1) r.cut++; }
            r.small = Math.min(r.small, parseFloat(getComputedStyle(e).fontSize));
          }
          // 같은 이름은 한 번만. 겹치는 이름이라 등번호만 남긴 것은 이름 비율에서 뺀다.
          const names = t.filter(({ e }) => !e.classList.contains("num")).map(({ e }) => e.querySelector("span").textContent); r.dup += names.length - new Set(names).size; r.repeat += t.filter(({ e }) => e.classList.contains("num") && names.includes(e.querySelector("span").textContent)).length;
          // 배너(선방 · 빗나감 · 골 · 승부처 · 종료)와 다시보기 표시가 이름표를 덮지 않는지. 움직임이 끝난 제자리로 잰다.
          const replay = "replay" in document.querySelector(".pitch-match").dataset, spot = (n) => ({ left: box.left + n.offsetLeft, top: box.top + n.offsetTop, right: box.left + n.offsetLeft + n.offsetWidth, bottom: box.top + n.offsetTop + n.offsetHeight });
          const boards = replay ? [spot(document.querySelector(".replaytag")), { left: box.left, right: box.right, top: box.top, bottom: box.top + 26 }, { left: box.left, right: box.right, top: box.bottom - 26, bottom: box.bottom }] : [...document.querySelectorAll("[data-banner]")].map((n) => { r.seen[n.className.split(" ")[0] + ":" + n.textContent.slice(0, 5)] = 1; return spot(n); });
          if (replay) r.seen["다시보기"] = 1;
          for (const { b } of t) for (const a of boards) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) r.banner++;
          for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) { const a = t[i].b, b = t[j].b, w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 0.5 && h > 0.5) { r.over++; r.worst = Math.max(r.worst, w * h); } }
        }
        if (!document.querySelector("[data-finish]")) requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
    for (const s of [6, 20, 33]) { await p.waitForFunction((x) => Number(document.querySelector(".match")?.dataset.t) >= x, s, { timeout: 60000 }); await p.screenshot({ path: path.join(OUT, `labels-${width}-${s}.png`) }); }
    await p.waitForSelector("[data-finish]", { timeout: 70000 });
    const r = await p.evaluate(() => window.__r);
    check(r.over === 0, `${width}px 한 경기 끝까지 ${r.frames}프레임 · 이름표 ${r.tags}개: 겹침 ${r.over}번`);
    check(r.banner === 0, `${width}px 배너가 이름표를 덮은 횟수 ${r.banner}번 (나온 배너: ${Object.keys(r.seen).join(", ")})`);
    check(r.out === 0 && r.noNumber === 0, `${width}px 경기장 밖으로 나간 이름표 ${r.out}개, 등번호가 안 보인 이름표 ${r.noNumber}개`);
    check(r.dup === 0, `${width}px 같은 이름이 두 번 나온 횟수 ${r.dup}번`);
    check(r.named / (r.tags - r.repeat) > 0.8 && r.small >= 14, `${width}px 이름까지 보인 비율 ${((r.named / (r.tags - r.repeat)) * 100).toFixed(1)}% (그중 말줄임 ${((r.cut / Math.max(1, r.named)) * 100).toFixed(1)}%), 글자 ${r.small}px`);
    await p.click("[data-finish]"); await p.waitForSelector("[data-sharecard]"); await p.click("[data-home]"); await p.waitForSelector("[data-count]");
    const v = await p.evaluate(() => JSON.parse(localStorage.getItem("rankmon.save"))), count = (await p.innerText("[data-count]")).trim(), list = (await p.innerText("[data-list]")).trim(), ids = [...v.starters, ...v.bench], young = ids.filter((i) => i.startsWith("youth:")).length;
    const grade = v.cards.length >= 8 ? "초호화" : v.cards.length >= 6 ? "두꺼움" : v.cards.length >= 4 ? "보통" : "얇음";
    check(count.startsWith(`실제 선수 ${v.cards.length}명 · 유소년 `) && count.endsWith(grade) && (await p.locator(".clubhead .depth").getAttribute("aria-label")) === `실제 선수 ${v.cards.length}명`, `${width}px 홈: ${v.team.name} ${count}`);
    check(list.includes(`실제 선수 ${ids.length - young}명과 유소년 ${young}명`), `${width}px ${list}`);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth); check(wide <= width, `${width}px 가로 넘침 없음`);
    if (width === 390) { await p.locator("[data-list]").scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(OUT, "labels-home.png") }); await p.click('.tabs button:has-text("도감")'); await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, "labels-dex.png") }); }
  };
  const meta = async () => {
    const p = await (await browser.newContext()).newPage(), html = await (await p.request.get(BASE)).text(), get = (k, n) => html.match(new RegExp(`<meta ${k}="${n}" content="([^"]*)"`))?.[1];
    const title = "랭크몬 감독 — AI 브랜드 순위가 선수 능력치가 되는 감독 게임", desc = "점심시간에 동료와 유니클로냐 무신사냐로 말이 갈린 30대 직장인을 위한 1분 판가름. ChatGPT·Gemini 등 AI가 추천하는 브랜드 순위를 축구 선수 능력치로 바꾼 감독 게임입니다. 데이터 출처: GenRank.com";
    check(html.includes(`<title>${title}</title>`) && get("name", "description") === desc, "제목과 설명"); check([get("property", "og:title"), get("name", "twitter:title")].every((x) => x === title) && [get("property", "og:description"), get("name", "twitter:description")].every((x) => x === desc) && get("name", "twitter:card") === "summary_large_image", "Open Graph · Twitter 카드");
    const img = get("property", "og:image"); check(/\/og\.png$/.test(img) && get("name", "twitter:image") === img && get("name", "robots") === "index, follow" && /<link rel="canonical" href="https?:/.test(html), `대표 이미지 ${img}, canonical ${html.match(/rel="canonical" href="([^"]+)"/)?.[1]}, robots ${get("name", "robots")}`);
    const r = await p.request.get(`${BASE}/og.png`), b = await r.body(); check(r.status() === 200 && r.headers()["content-type"] === "image/png" && b.readUInt32BE(16) === 1200 && b.readUInt32BE(20) === 630, `/og.png 1200×630, ${Math.round(b.length / 1024)}KB`);
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]); check(ld["@type"].includes("VideoGame") && ld.name === "랭크몬 감독" && ld.url.startsWith("http") && !ld.aggregateRating, `JSON-LD: ${ld["@type"].join(" + ")}`);
  };
  await Promise.all([match(360), match(390), meta()]);
  if (errors.length) check(false, "브라우저 오류: " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(process.exitCode ? "표시 E2E 실패" : "표시 E2E 통과");
})().catch((e) => { console.error(e); console.log("표시 E2E 실패"); process.exit(1); });
