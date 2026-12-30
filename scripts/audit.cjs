/* eslint-disable @typescript-eslint/no-require-imports -- Node 스크립트 */
// 마지막 점검: sitemap 의 모든 주소가 열리는지, 화면에서 갈 수 있는 브랜드 · 부문 · 질문 주소가 sitemap 에 빠짐없이 있는지,
// 자료 하나하나에 GenRank.com 링크와 측정 주가 붙어 있는지 첫 HTML 로 확인한다(자바스크립트를 쓰지 않는다).
// 사용: BASE=https://wonkrw.com node scripts/audit.cjs
const { chromium } = require("playwright");
const BASE = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
(async () => {
  const xml = await (await fetch(BASE + "/sitemap.xml")).text(), paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1].replaceAll("&amp;", "&")).pathname), map = new Set(paths), kinds = {};
  for (const p of paths) kinds[p.split("/")[1] || "첫 화면"] = (kinds[p.split("/")[1] || "첫 화면"] ?? 0) + 1;
  check(map.size === paths.length, `sitemap ${paths.length}개, 겹침 없음: ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(", ")}`);
  const b = await chromium.launch(), c = await b.newContext({ javaScriptEnabled: false }), found = { brand: new Set(), category: new Set(), question: new Set() }, broken = [], bare = [], dup = new Map(); let items = 0;
  await c.route(/\.(webp|png|jpg|woff2?|css|js)(\?|$)/, (r) => r.abort());
  // 맞대결은 짝이 많아 고르게 열두 개만 연다.
  const duels = paths.filter((p) => /^\/versus\/./.test(p)), todo = [...paths.filter((p) => !duels.includes(p)), ...duels.filter((_, i) => i % Math.ceil(duels.length / 12) === 0)], opened = todo.length;
  await Promise.all(Array.from({ length: 6 }, async () => {
    const p = await c.newPage();
    for (let u; (u = todo.shift()); ) {
      const r = await p.goto(BASE + u, { waitUntil: "domcontentloaded" }).catch(() => null);
      if (r?.status() !== 200) { broken.push(`${u} ${r?.status() ?? "응답 없음"}`); continue; }
      const got = await p.evaluate(() => {
        const has = (e) => /GenRank\.com · \d+월 \d+일 주 측정/.test(e.textContent) || /주 측정/.test(e.textContent), link = (e) => [...e.querySelectorAll('a[href^="https://www.genrank.com/"]')].some((a) => /GenRank/.test(a.textContent)) // 링크 글자에 무엇의 GenRank 페이지인지 적혀 있어야 한다;
        // 자료가 담긴 덩어리: 선수 기록, 발견, 갈림, 질문, 전력, 순위표, 부문
        const list = [...document.querySelectorAll("[data-versus], [data-brand] + section, .said > li, .asks > li, [data-records] > li, [data-fact], li[data-divide], [data-question], [data-power], [data-category], .picks > li, .sames > li, #votes")];
        return { waiting: !!document.querySelector("[data-waiting]"), foot: /주 측정/.test(document.querySelector(".source")?.textContent ?? ""), n: list.length, bad: list.filter((e) => !has(e) || !link(e)).map((e) => e.textContent.slice(0, 40)), links: [...document.querySelectorAll("a[href^='/']")].map((a) => new URL(a.href).pathname), canon: document.querySelector("link[rel=canonical]")?.href, title: document.title };
      });
      items += got.n; dup.set(got.title, [...(dup.get(got.title) ?? []), u]);
      if (got.waiting) broken.push(`${u} 자료 없음 안내`);
      if (got.bad.length) bare.push(`${u}: ${got.bad[0]}`);
      if (u !== "/privacy" && !got.foot) bare.push(`${u}: 화면 아래 측정 주 없음`);
      if (!got.canon) bare.push(`${u}: 대표 주소 없음`);
      for (const l of got.links) { const k = l.split("/")[1]; if (found[k]) found[k].add(l); }
    }
  }));
  check(!broken.length, `연 주소 ${opened}개가 모두 200${broken.length ? ": " + broken.slice(0, 5).join(" | ") : ""}`);
  for (const [k, name] of [["brand", "브랜드"], ["category", "부문"], ["question", "질문"]]) { const lost = [...found[k]].filter((x) => !map.has(x)), alone = [...map].filter((x) => x.startsWith(`/${k}/`) && !found[k].has(x)); check(!lost.length && !alone.length && found[k].size > 0, `${name} 주소 ${found[k].size}개가 화면과 sitemap 에서 똑같음${lost.length ? `, 빠짐 ${lost.slice(0, 3)}` : ""}${alone.length ? `, 링크 없음 ${alone.slice(0, 3)}` : ""}`); }
  check(!bare.length, `자료 ${items}건 모두에 GenRank.com 링크와 측정 주${bare.length ? ": " + bare.slice(0, 5).join(" | ") : ""}`);
  const same = [...dup].filter(([, u]) => u.length > 1); check(!same.length, `화면마다 제목이 다름${same.length ? ": " + same.slice(0, 3).map(([t, u]) => `${t} ${u.join(" ")}`).join(" | ") : ""}`);
  await b.close(); console.log(process.exitCode ? "점검 실패" : "점검 통과");
})();
