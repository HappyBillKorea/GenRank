/* eslint-disable @typescript-eslint/no-require-imports -- 설치된 playwright 를 그대로 쓰는 Node 스크립트 */
// 계정과 도전 사다리: 게스트 경기 → 잠금 안내 → 가입 검증 → 병합 → 다른 브라우저 → 전체 순위 → 로그인 제한 → 탈퇴.
// 만든 계정은 끝에서 모두 탈퇴시킨다. 사용: BASE=http://localhost:3000 OUT=./shots node scripts/e2e-account.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.BASE || "http://localhost:3000", OUT = process.env.OUT || path.join(process.cwd(), "e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const check = (ok, m) => { if (ok) console.log("•", m); else { console.error("✗", m); process.exitCode = 1; } };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" };
const tag = Date.now().toString(36).slice(-6), PW = "correct horse 9";
const errors = [], bodies = [];

(async () => {
  const browser = await chromium.launch();
  const fresh = async () => {
    const c = await browser.newContext(phone), p = await c.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("response", async (r) => { if (r.url().includes("/api/")) bodies.push(await r.text().catch(() => "")); });
    return p;
  };
  const same = (x, y) => require("node:util").isDeepStrictEqual(x, y);
  const save = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("rankmon.save")));
  const text = async (p, s) => (await p.locator(s).first().innerText()).replace(/\s+/g, " ").trim();
  const shot = (p, n, full) => p.screenshot({ path: path.join(OUT, `${n}.png`), fullPage: !!full });
  const tab = (p, n) => p.click(`.tabs button:has-text("${n}")`);
  const begin = async (p) => { await p.goto(BASE); await p.locator("[data-offer]").first().click(); await p.click("[data-first]"); await skip(p); };
  const skip = async (p) => { await p.waitForSelector("[data-field], [data-go]"); if (await p.locator("[data-go]").count()) await p.click("[data-go]"); await p.waitForSelector("[data-field]"); await p.click("[data-skip]"); await p.waitForSelector("[data-sharecard]"); };
  const synced = (p) => p.waitForSelector('[data-sync="ok"]', { timeout: 15_000 });
  const signup = async (p, f, agree = true) => { for (const k of ["nickname", "email", "password", "confirm"]) await p.fill(`#${k}`, f[k]); await p.setChecked('[name="agree"]', agree); await p.click("[data-submit]"); };
  const errs = (p) => p.$$eval("[data-err]", (e) => e.map((x) => `${x.dataset.err}: ${x.textContent}`));
  const leave = async (p, pw = PW) => { await tab(p, "기록"); await p.click("[data-withdraw]"); await p.fill("#bye", pw); await p.click("[data-withdraw-go]"); };
  const signin = async (p, email, pw) => { await p.fill("#email", email); await p.fill("#password", pw); await p.click("[data-submit]"); };

  // ── 1. 게스트: 사다리 ──
  const a = await fresh();
  await a.goto(BASE); await a.locator("[data-offer]").first().click(); await a.waitForSelector("[data-first]");
  await a.reload(); await a.waitForSelector("[data-rankline]");
  check(/현재 8위 · 다음 도전 7위 /.test(await text(a, "[data-rankline]")), `홈 한 줄: ${await text(a, "[data-rankline]")}`);
  await a.click("[data-rankline]"); await a.waitForSelector("[data-opponents]");
  check((await a.locator('[data-opp="locked"]').count()) === 6 && (await a.locator('[data-opp="next"]').count()) === 1, "8위: 두 단계 이상 위 6팀은 잠김, 7위가 다음 도전");
  await a.locator('[data-opp="locked"]').nth(2).click();
  check(/^먼저 7위 .+ 이기세요$/.test(await text(a, "[data-need]")) && !(await a.locator("[data-field]").count()), `잠긴 3위를 누르면: ${await text(a, "[data-need]")}`);
  const locks = () => a.$$eval("[data-opp]", (e) => e.map((x) => `${x.dataset.rank}:${x.dataset.opp}`).join(" "));
  const l0 = await locks(); await a.reload(); await a.waitForSelector("[data-rankline]"); await a.click("[data-rankline]"); await a.waitForSelector("[data-opponents]");
  check((await locks()) === l0, "새로고침해도 잠금 그대로");
  // 시즌 중반에 내가 6위인 저장본을 넣고, 5위를 이긴 경우와 못 이긴 경우를 본다
  const base = await save(a), order = [...base.league.season.teams].reverse(), t = order.map((x) => x.id); // 5위 자리에 센 팀을 둔다
  const mid = [...[6, 5, 4, 3, 2].flatMap((n, k) => Array.from({ length: n }, () => ({ a: t[k], b: "-", x: 1, y: 0 }))), { a: "me", b: "-", x: 1, y: 0 }, ...Array.from({ length: 3 }, () => ({ a: "-", b: "-", x: 0, y: 0 }))];
  const sixth = async () => { await a.evaluate((v) => localStorage.setItem("rankmon.save", JSON.stringify(v)), { ...base, league: { tier: 0, season: { ...base.league.season, head: false, games: mid } } }); await a.reload(); await a.waitForSelector("[data-rankline]"); };
  const seen = {};
  for (let i = 0; i < 70 && !(seen.win && seen.held); i++) {
    await sixth();
    if (!i) {
      check(/현재 6위 · 다음 도전 5위 /.test(await text(a, "[data-rankline]")), `6위: ${await text(a, "[data-rankline]")}`);
      await a.click("[data-rankline]"); await a.waitForSelector("[data-opponents]"); await a.click('[data-rank="3"]');
      check(/^먼저 5위 /.test(await text(a, "[data-need]")), `3위를 누르면: ${await text(a, "[data-need]")}`); await shot(a, "opponents-locked"); await a.click("[data-target]");
    } else await a.click("[data-play]");
    await skip(a);
    const out = await a.getAttribute("[data-outcome]", "data-outcome"), v = await save(a);
    if (out !== "win" && !seen.held) { seen.held = 1; check(!v.league.season.opened.length && !(await a.locator("[data-opened]").count()) && (await text(a, "[data-again]")).includes("재도전"), `5위와 ${out}: 열린 팀 없음, 버튼 "${await text(a, "[data-again]")}"`); await a.click("[data-again]"); await a.waitForSelector("[data-brief]"); }
    if (out === "win" && !seen.win) {
      seen.win = 1;
      const line = await text(a, "[data-opened]"), name = order[3].name;
      check(line.includes(`다음 도전이 열렸어요`) && line.includes(name) && (await text(a, "[data-again]")).includes(name), `5위를 이기면: ${line}, 버튼 "${await text(a, "[data-again]")}"`); await shot(a, "result-opened");
      await a.click("[data-rivals-open]"); await a.waitForSelector("[data-opponents]"); check((await text(a, "[data-news]")).includes(`${name} 도전 가능`), `풀린 안내: ${await text(a, "[data-news]")}`); await a.waitForTimeout(900); await shot(a, "opponents-unlocked");
      const l1 = await locks(); await a.reload(); await a.waitForSelector("[data-rankline]"); await a.click("[data-rankline]"); await a.waitForSelector("[data-opponents]"); check((await locks()) === l1 && l1.includes("locked"), `새로고침해도 유지: ${l1}`);
    }
  }
  check(seen.win && seen.held, "이긴 경우와 못 이긴 경우를 모두 확인");
  // 이제부터는 처음부터 이어서 6경기
  await a.evaluate((v) => localStorage.setItem("rankmon.save", JSON.stringify(v)), base); await a.reload(); await a.waitForSelector("[data-play]"); await a.click("[data-play]");
  for (let i = 0; i < 6; i++) { await skip(a); if (i < 5) await a.click("[data-again]"); }
  await a.click("[data-home]");
  if (!(await a.locator("[data-rankline]").count())) { await a.reload(); }
  await a.waitForSelector("[data-rankline]"); await shot(a, "home-rank-guest");
  await tab(a, "기록"); await a.waitForSelector("[data-standings]");
  check((await a.locator("[data-standings] tbody tr").count()) === 8 && (await a.locator("[data-standings] .mine").count()) === 1, "리그 순위표 8팀, 내 줄 강조"); await shot(a, "standings");
  await a.click("[data-rules]"); await a.waitForTimeout(300); const rules = await text(a, "[data-rules-sheet]");
  check(["이기면 3점", "골득실", "직접 붙어", "순서대로 이겨야", "승격", "시뮬레이션", "승률"].every((x) => rules.includes(x)), "순위 산정 방법: 승점 · 동점 · 도전 · 마감 · 전체 순위"); await shot(a, "rules");
  await a.click('[aria-label="닫기"]');

  // ── 2. 가입 ──
  const guest = await save(a), me = { nickname: `감독${tag}`, email: `one-${tag}@example.com`, password: PW, confirm: PW };
  await a.locator("[data-signup]").first().click(); await a.waitForSelector('[data-account="signup"]');
  check((await a.locator(".form-col input:not([type=checkbox])").count()) === 4 && (await text(a, ".account")).includes("비밀번호를 잊으면 계정을 찾을 수 없어요"), "입력은 네 칸, 비밀번호 분실 안내 있음");
  await signup(a, { ...me, password: "short", confirm: "other" }, false);
  check((await errs(a)).map((x) => x.split(":")[0]).join() === "password,confirm,agree", `걸러짐: ${(await errs(a)).join(" / ")}`);
  await a.fill("#password", PW); await a.click("[data-eye]"); check((await a.getAttribute("#password", "type")) === "text", "비밀번호 보기"); await a.click("[data-eye]");
  await a.setChecked('[name="agree"]', true); await a.fill("#confirm", PW); await shot(a, "signup", true); await a.locator(".consent").screenshot({ path: path.join(OUT, "signup-consent.png") });
  await signup(a, me); await a.waitForSelector("[data-joined]");
  const v1 = await save(a), merged = await text(a, "[data-merged]"); await shot(a, "signup-merged");
  check(merged.includes(`경기 ${guest.matches.length}개`) && v1.matches.length === guest.matches.length, `병합 안내: ${merged}`);
  await a.click("[data-joined-go]"); await tab(a, "기록"); await synced(a);
  check(!(await a.evaluate(() => document.cookie)).includes("rankmon_session"), "세션 쿠키는 스크립트에서 보이지 않음(httpOnly)");

  // ── 3. 중복 검사 · 로그인 제한 · 다른 브라우저 ──
  const b = await fresh(); await b.goto(BASE); await b.click("[data-login]"); await b.click("[data-mode]");
  await signup(b, { ...me, nickname: me.nickname.toUpperCase(), email: me.email.toUpperCase() }); await b.waitForSelector("[data-err]");
  check((await errs(b)).length === 2 && (await errs(b)).every((x) => x.includes("이미")), `중복: ${(await errs(b)).join(" / ")}`); await shot(b, "signup-duplicate", true);
  await b.click("[data-mode]");
  await signin(b, me.email, "wrong password"); await b.waitForSelector('[data-err="login"]'); const e1 = await text(b, '[data-err="login"]');
  await signin(b, `none-${tag}@example.com`, "wrong password"); await b.waitForFunction(() => !document.querySelector("[data-submit]").disabled); const e2 = await text(b, '[data-err="login"]');
  check(e1 === e2, `실패 이유를 구분하지 않음: ${e1}`);
  await signin(b, me.email, PW); await b.waitForSelector("[data-joined]"); await b.click("[data-joined-go]"); await tab(b, "기록"); await synced(b);
  const v2 = await save(b);
  check(JSON.stringify(v2.matches.map((m) => m.id)) === JSON.stringify(v1.matches.map((m) => m.id)) && v2.team.id === v1.team.id && same(v2.league, v1.league) && v2.coins === v1.coins, `다른 브라우저 로그인: ${v2.matches.length}경기, 같은 팀 · 리그 · 도전 잠금 · 코인`);
  // B 에서 한 경기 더 → A 를 새로 열면 이어진다
  await tab(b, "홈"); await b.click("[data-play]"); await skip(b); await b.click("[data-home]"); await tab(b, "기록"); await synced(b);
  await a.reload(); await a.waitForSelector("[data-rankline]"); await tab(a, "기록"); await synced(a);
  await a.waitForFunction((n) => JSON.parse(localStorage.getItem("rankmon.save")).matches.length === n, v2.matches.length + 1, { timeout: 10_000 });
  check(true, "한쪽에서 한 경기가 다른 쪽에도 이어짐");
  // 게스트로 한 경기 한 세 번째 브라우저가 같은 계정에 로그인 → 합쳐짐
  const c = await fresh(); await begin(c); await c.click("[data-home]"); const gid = (await save(c)).matches[0].id;
  await c.locator('[data-invite] button:has-text("로그인")').click(); await signin(c, me.email, PW); await c.waitForSelector("[data-joined]"); await shot(c, "login-merged");
  const v3 = await save(c); check(v3.matches.length === v2.matches.length + 2 && v3.matches.some((m) => m.id === gid) && new Set(v3.matches.map((m) => m.id)).size === v3.matches.length, `게스트 1경기 + 계정 ${v2.matches.length + 1}경기 = ${v3.matches.length}경기, 중복 없음`);
  await c.click("[data-joined-go]");
  for (let i = v3.matches.length; i < 5; i++) { await c.click("[data-play]"); await skip(c); await c.click("[data-home]"); }

  // ── 4. 전체 감독 순위 ──
  const d = await fresh(); await begin(d); for (let i = 1; i < 5; i++) { await d.click("[data-again]"); await skip(d); } await d.click("[data-home]");
  await d.locator("[data-signup]").first().click(); const you = { nickname: `상대${tag}`, email: `two-${tag}@example.com`, password: PW, confirm: PW }; await signup(d, you); await d.waitForSelector("[data-joined]"); await d.click("[data-joined-go]");
  await tab(c, "기록"); await synced(c); await tab(c, "홈"); await c.waitForSelector("[data-total-rank] b"); check(/전체 감독 중 \d+위/.test(await text(c, "[data-total-rank]")), `홈: ${await text(c, "[data-total-rank]")}`); await c.evaluate(() => scrollTo(0, 0)); await shot(c, "home-rank");
  await c.click("[data-total-rank]"); await c.waitForSelector("[data-ranking] tbody tr");
  const page = await text(c, "[data-ranking]"), rows = await c.$$eval("[data-ranking] tbody tr", (r) => r.map((x) => ({ me: x.dataset.me, c: [...x.children].map((y) => y.innerText.trim()) })));
  check((await text(c, "[data-me]")).includes(me.nickname) && page.includes(you.nickname) && !page.includes("@"), `순위: 닉네임과 내 줄 강조, 이메일 없음 | ${rows.slice(0, 3).map((r) => r.c.join(" ").replace(/\s+/g, " ")).join(" | ")}`);
  const key = (r) => { const [w, x, l] = r.c[2].split("-").map(Number); return [w * 3 + x, w / (w + x + l)]; };
  check(rows.every((r, i) => !i || key(rows[i - 1])[0] > key(r)[0] || (key(rows[i - 1])[0] === key(r)[0] && key(rows[i - 1])[1] >= key(r)[1])), "승점 → 승률 순서"); await shot(c, "ranking");

  // ── 5. 로그아웃 · 잠금 · 탈퇴 ──
  await c.click(".back"); await tab(c, "기록"); await c.click("[data-logout]"); await c.click("[data-logout-go]"); await c.waitForSelector("[data-offer]"); check((await save(c)) === null, "로그아웃하면 이 기기에서 지워짐");
  await a.reload(); await a.waitForSelector("[data-rankline]"); await tab(a, "기록"); await synced(a);
  await a.click("[data-withdraw]"); await a.waitForTimeout(300); await shot(a, "withdraw"); check((await text(a, "[data-withdraw-scope]")).includes("경기 히스토리"), "탈퇴 확인에 삭제 범위 표시");
  await a.fill("#bye", "wrong password"); await a.click("[data-withdraw-go]"); await a.waitForSelector(".sheet .err"); check((await text(a, ".sheet .err")).includes("맞지 않아요"), "비밀번호가 틀리면 탈퇴되지 않음");
  await a.fill("#bye", PW); await a.click("[data-withdraw-go]"); await a.waitForSelector("[data-left]"); check((await save(a)).matches.length > 0, "탈퇴 뒤 이 기기 기록은 게스트로 남음");
  await b.reload(); await b.waitForSelector("[data-expired]"); check(true, "다른 기기의 세션도 끝남");
  await c.click("[data-login]"); await signin(c, me.email, PW); await c.waitForSelector('[data-err="login"]'); check(!(await c.request.get(`${BASE}/api/ranking`).then((r) => r.text())).includes(me.nickname), "탈퇴한 계정은 로그인도 순위도 없음");
  let last = ""; for (let i = 0; i < 5; i++) { await signin(c, `lock-${tag}@example.com`, "wrong password"); await c.waitForFunction(() => !document.querySelector("[data-submit]").disabled); last = await text(c, '[data-err="login"]'); }
  check(last.includes("잠시 막았어요"), `5번 실패: ${last}`);
  await leave(d); await d.waitForSelector("[data-left]");
  const p = await fresh(); await p.goto(`${BASE}/privacy`); check(/\d+일 동안 접속하지 않은 계정/.test(await text(p, "[data-retention]")), await text(p, "[data-retention]")); await shot(p, "privacy", true);
  const wide = await d.evaluate(() => document.documentElement.scrollWidth); check(wide <= 390, `가로 넘침 없음(${wide})`);
  check(!bodies.some((x) => x.includes("@example.com") || x.includes(PW) || x.includes("argon2")), `API 응답 ${bodies.length}건에 이메일 · 비밀번호 · 해시 없음`);
  if (errors.length) check(false, "브라우저 오류: " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(process.exitCode ? "계정 E2E 실패" : "계정 E2E 통과");
})().catch((e) => { console.error(e); console.log("계정 E2E 실패"); process.exit(1); });
