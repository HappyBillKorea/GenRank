/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 디자인 확인: 여러 폭에서 가로 넘침, 누르는 크기, 글자 크기와 대비, 첫 화면에서 스크롤 없이 시작할 수 있는지를 잰다.
// 사용: BASE=http://localhost:3000 node scripts/e2e-design.cjs
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3000";
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
const SIZES = [[320, 568], [360, 640], [390, 844], [430, 932], [768, 1024]];
(async () => {
  const b = await chromium.launch(), first = await (await b.newContext()).newPage();
  await first.goto(BASE); const brand = await first.locator('.index a[href^="/brand/"]').first().getAttribute("href");
  const pages = ["/", "/versus?a=&b=", "/finds", brand, "/category/products-fashion-denim"];
  await Promise.all(SIZES.map(async ([width, height]) => {
    const c = await b.newContext({ viewport: { width, height }, isMobile: width < 700, hasTouch: true, locale: "ko-KR" }), p = await c.newPage(); let low = 99, small = 99, tap = 99, n = 0, bad = [];
    for (const url of pages) {
      await p.goto(BASE + url); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
      const r = await p.evaluate(() => {
        const lum = (c) => { const [r, g, b] = c.map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, rgb = (s) => s.match(/[\d.]+/g).map(Number);
        const back = (e) => { for (; e; e = e.parentElement) { const k = rgb(getComputedStyle(e).backgroundColor); if ((k[3] ?? 1) > 0.95) return k.slice(0, 3); } return [10, 18, 14]; };
        const out = { wide: document.documentElement.scrollWidth, low: 99, small: 99, tap: 99, n: 0, bad: [] };
        for (const e of document.querySelectorAll("main *, footer *, header *")) {
          const s = getComputedStyle(e), box = e.getBoundingClientRect();
          if (!box.width || s.visibility === "hidden" || e.closest("details:not([open]) > :not(summary)")) continue;
          if ([...e.childNodes].some((t) => t.nodeType === 3 && t.textContent.trim())) {
            const [x, y] = [lum(rgb(s.color).slice(0, 3)), lum(back(e))], k = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); out.n++; out.low = Math.min(out.low, k); out.small = Math.min(out.small, parseFloat(s.fontSize)); if (k < 4.5) out.bad.push(`${e.className || e.tagName} ${k.toFixed(1)}`);
          }
          // 문장 속 출처 링크는 글줄이므로 빼고, 버튼과 줄 전체를 누르는 것만 잰다.
          if (e.matches("button, select, summary, .btn, .go, .pickrow, .rankline, .pairs a, .linkbtn")) { out.tap = Math.min(out.tap, box.height); if (box.height < 47.5) out.bad.push(`${e.className || e.tagName} ${box.height}px`); }
        }
        return out;
      });
      if (r.wide > width) bad.push(`${url} 넘침 ${r.wide}`);
      [low, small, tap, n] = [Math.min(low, r.low), Math.min(small, r.small), Math.min(tap, r.tap), n + r.n]; bad.push(...r.bad.slice(0, 3));
    }
    await p.goto(BASE); await p.waitForSelector("[data-login]", { state: "attached" }); await p.waitForTimeout(200); const go = await p.locator("[data-picker] button").boundingBox(), art = await p.locator("[data-hero] h1").boundingBox();
    check(!bad.length, `${width}px: 가로 넘침 없음 · 글 ${n}개 대비 최저 ${low.toFixed(1)}:1 · 가장 작은 글자 ${small}px · 누르는 높이 최소 ${Math.round(tap)}px ${bad.slice(0, 5).join(" / ")}`);
    check(go.y + go.height <= height && art.y >= 0, `${width}×${height}: 스크롤 없이 시작 버튼까지 보임(버튼 아래 끝 ${Math.round(go.y + go.height)}px)`);
  }));
  // 게임 홈: 끝까지 내렸을 때 마지막 줄이 아래에 붙은 버튼과 탭에 가리지 않는지
  const h = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "ko-KR" })).newPage(); await h.goto(BASE); await h.waitForSelector("[data-login]", { state: "attached" }); await h.locator("[data-offer]").first().click(); await h.waitForSelector("[data-first]"); await h.reload(); await h.waitForSelector(".dock");
  await h.evaluate(() => scrollTo(0, 1e6)); await h.waitForTimeout(300); const end = await h.evaluate(() => ({ last: document.querySelector(".source").getBoundingClientRect().bottom, card: document.querySelector("[data-switch]").getBoundingClientRect().bottom, dock: document.querySelector(".dock").getBoundingClientRect().top, tabs: document.querySelector(".tabs").getBoundingClientRect(), gap: document.querySelector(".tabs").getBoundingClientRect().top - document.querySelector(".dock").getBoundingClientRect().bottom }));
  check(end.last <= end.dock && end.card < end.dock && Math.abs(end.gap) < 1, `홈 끝까지 내리면 마지막 버튼 아래 끝 ${Math.round(end.card)}px, 출처 줄 ${Math.round(end.last)}px, 고정 영역은 ${Math.round(end.dock)}px부터(높이 ${Math.round(844 - end.dock)}px)`);
  // 게임 홈의 대진 포스터와 기록의 전광판: 좁은 폭과 긴 이름에서도 넘치지 않는지, 글이 겹치지 않는지
  for (const width of [320, 360, 430]) {
    await h.setViewportSize({ width, height: 780 }); await h.evaluate(() => scrollTo(0, 0)); await h.waitForTimeout(250);
    const v = await h.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), [l, m, q] = [...document.querySelectorAll(".bout-sides > *")].map((e) => e.getBoundingClientRect()), top = r(".bout-top"), box = r(".bout"); return { wide: document.documentElement.scrollWidth, gap: Math.min(m.left - l.right, q.left - m.right), clear: l.top - top.bottom, cut: box.bottom - Math.max(l.bottom, q.bottom), art: [...document.querySelectorAll(".bout-art img")].every((i) => i.complete && i.naturalWidth), rows: [...document.querySelectorAll(".line, .climb .rankline")].map((e) => e.getBoundingClientRect().height) }; });
    check(v.wide <= width && v.gap >= 6 && v.clear >= 0 && v.cut >= 0 && v.art && Math.min(...v.rows) >= 44, `${width}px 대진 포스터: 넘침 없음, 이름과 VS 사이 ${Math.round(v.gap)}px, 메뉴 한 줄 ${Math.round(Math.min(...v.rows))}px 이상`);
  }
  // 작전판 그림: 첫 HTML 에 들어 있고, 읽어 주는 글이 있고, 글자가 그림 밖으로 나가지 않는지
  const board = await (await b.newContext({ viewport: { width: 360, height: 780 }, javaScriptEnabled: false })).newPage(); await board.goto(`${BASE}/finds`); const next = await board.locator('[data-fact="upset"] .acts-line a, [data-fact] .acts-line a').last().getAttribute("href");
  for (const u of ["/finds", "/versus?a=&b=", next.split("#")[0], brand]) { if (u.startsWith("/versus?")) { await board.goto(BASE); await board.locator("[data-picker] button").click(); await board.waitForSelector("[data-versus]"); } else await board.goto(BASE + u);
    const v = await board.$$eval("svg.tactic", (e) => e.map((s) => { const q = s.getBoundingClientRect(); return { kind: s.dataset.draw ?? "lineups", said: s.querySelector("title").textContent.length, out: [...s.querySelectorAll("text")].filter((x) => { const r = x.getBoundingClientRect(); return r.left < q.left - 0.5 || r.right > q.right + 0.5 || r.top < q.top - 1 || r.bottom > q.bottom + 1; }).map((x) => x.textContent) }; }));
    check(v.length > 0 && v.every((x) => x.said > 20 && !x.out.length), `${decodeURIComponent(u)} 작전판 ${v.length}장(${v.map((x) => x.kind).join(", ")}): 읽어 주는 글 있음, 잘린 글자 ${v.flatMap((x) => x.out).join(" / ") || "없음"}`); }
  const pc = await (await b.newContext({ viewport: { width: 1366, height: 900 } })).newPage(); for (const u of ["/", "/finds", "/split", brand, "/category/products-fashion-denim", "/versus"]) { await pc.goto(BASE + u); await pc.waitForTimeout(250); const w = await pc.evaluate(() => document.documentElement.scrollWidth); if (w > 1366) check(false, `PC ${u} 넘침 ${w}`); } check(true, "PC 1366px 여섯 화면 확인");
  const html = await (await fetch(BASE)).text(), css = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? ""; check(css.includes("--gold") && css.includes(".hero") && css.includes(".picker") && html.indexOf("<style>") < html.indexOf("data-hero"), `첫 HTML 에 첫 화면 꾸밈 ${Math.round(css.length / 1024)}KB`);
  await b.close();
  console.log(process.exitCode ? "디자인 E2E 실패" : "디자인 E2E 통과");
})().catch((e) => { console.error(e); console.log("디자인 E2E 실패"); process.exit(1); });
