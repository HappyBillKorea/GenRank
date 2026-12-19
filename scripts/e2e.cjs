/* eslint-disable @typescript-eslint/no-require-imports */
// 완료 기준 + 디자인 검증 E2E. 모의 서버(scripts/mock-genrank.mjs)와 로컬 DB 를 상대로만 실행한다.
//   1) npm run mock            2) npm run seed (모의 서버 대상)      3) npm run dev
//   4) node --env-file=.env scripts/e2e.cjs
// Playwright 가 설치되어 있어야 한다 (프로젝트 의존성에는 넣지 않았다).
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.E2E_BASE || "http://localhost:3000";
const MOCK = (process.env.GENRANK_BASE_URL || "http://localhost:4010/api/v2").replace(/\/api\/v2\/?$/, "");
const SHOTS = process.env.E2E_SHOTS || "";
const SECRETS = [process.env.GENRANK_API_KEY, process.env.ANTHROPIC_API_KEY, process.env.SESSION_SECRET, process.env.ADMIN_PASSWORD].filter((s) => s && s.length >= 6);
const USER_BUDGET = Number(process.env.GENRANK_DAILY_USER || 80);
const FORBIDDEN = /언급률|인용|인덱스|엔티티|진단/;
const TOP3 = ["가상헤어 본점", "모의살롱", "테스트커트"];
const VIEW = { width: 390, height: 844 };

if (!/^https?:\/\/(localhost|127\.0\.0\.1)/.test(MOCK)) {
  console.error("GENRANK_BASE_URL 이 로컬 모의 서버가 아닙니다. 실제 API·운영 DB 를 상대로는 실행하지 않습니다.");
  process.exit(2);
}

const prisma = new PrismaClient();
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const calls = async () => (await (await fetch(`${MOCK}/__stats`)).json()).total;
const mockMode = (m) => fetch(`${MOCK}/__mode?m=${m}`);
const PER_MINUTE = Number(process.env.GENRANK_PER_MINUTE || 9);
/**
 * 분당 한도에 n건의 자리가 날 때까지 기다린다. 서버는 분당 한도를 넘는 호출을 보내지 않으므로(재시도도 없음),
 * 호출이 일어나야 하는 단계 앞에서는 테스트가 기다려야 한다. 서버가 예열돼 테스트가 빨리 돌 때 필요하다.
 */
async function roomFor(n) {
  for (let i = 0; i < 70; i++) {
    const used = await prisma.apiCallLog.count({ where: { provider: "genrank", createdAt: { gte: new Date(Date.now() - 61_000) } } });
    if (used + n <= PER_MINUTE) return;
    await sleep(1000);
  }
}
const shot = async (page, name, fullPage = false) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  // 하이드레이션 전에 찍으면 Playwright 가 넣는 스타일 때문에 React 가 불일치 경고를 낸다
  await page.waitForLoadState("networkidle").catch(() => {});
  await sleep(300);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
};

const leaked = [];
const consoleErrors = [];
function watch(page) {
  page.on("pageerror", (e) => check(`페이지 오류 없음 (${page.url()})`, false, e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) consoleErrors.push(`${new URL(page.url()).pathname}: ${m.text().slice(0, 200)}`); });
  page.on("response", async (res) => {
    const type = res.headers()["content-type"] || "";
    if (!res.url().startsWith(BASE) || !/text|json|javascript/.test(type)) return;
    const body = await res.text().catch(() => "");
    for (const s of SECRETS) if (body.includes(s)) leaked.push(`${res.url()} ← ${s.slice(0, 4)}…`);
  });
}

/** 디자인 방향 검증: 금지 용어, 주 버튼 56px, 가로 넘침, 배경색·글꼴 */
async function design(page, label, { admin = false } = {}) {
  const r = await page.evaluate(() => {
    const visible = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
    return {
      text: document.body.innerText,
      primary: [...document.querySelectorAll(".btn-primary")].filter(visible).map((el) => Math.round(el.getBoundingClientRect().height)),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      bg: getComputedStyle(document.body).backgroundColor,
      font: getComputedStyle(document.body).fontFamily,
      reds: [...document.querySelectorAll("*")].filter((el) => /\b(text|bg|border)-red-/.test(el.className?.toString?.() || "")).length,
    };
  });
  const bad = r.text.match(FORBIDDEN);
  if (!admin) check(`[디자인] ${label}: 어려운 용어 없음`, !bad, bad ? `"${bad[0]}"` : "");
  else check(`[디자인] ${label}: 금지 용어(언급률·인용·인덱스·엔티티) 없음`, !/언급률|인용|인덱스|엔티티/.test(r.text));
  if (!admin) check(`[디자인] ${label}: 주 버튼 높이 56px 이상`, r.primary.every((h) => h >= 56), `높이 ${r.primary.join(", ") || "주 버튼 없음"}`);
  if (!admin) check(`[디자인] ${label}: 390px 에서 가로 넘침 없음`, r.overflow <= 0, `넘침 ${r.overflow}px`);
  check(`[디자인] ${label}: 오프화이트 배경 + Pretendard`, r.bg === "rgb(250, 248, 245)" && /Pretendard/.test(r.font), `${r.bg} / ${r.font.slice(0, 30)}`);
  check(`[디자인] ${label}: 빨간색 클래스 없음`, r.reds === 0);
}

async function startCheck(page, name, chip = "미용실") {
  await page.goto(BASE + "/owner");
  await page.fill('input[name="name"]', name);
  await page.click(`button:text-is("${chip}")`);
  await page.waitForSelector("text=사장님 가게는 몇 위일까요?");
  await sleep(1700); // 봇 차단: 폼을 받은 직후의 제출은 거절된다
  await page.click('button:has-text("무료로 확인하기")');
}
async function requestDetail(page, contact, { consent = true, open = "내 가게 순위 자세히 보기" } = {}) {
  await page.click(`button:has-text("${open}")`);
  await page.fill("#contact", contact);
  if (consent) await page.check('input[name="consent"]');
  else await page.evaluate(() => document.querySelectorAll("form [required]").forEach((el) => el.removeAttribute("required")));
  await sleep(1700); // 사람이 연락처를 적는 시간. 폼을 받자마자 보내는 제출은 봇으로 본다
  await page.click('form:has(#contact) button[type="submit"]');
}

(async () => {
  // ── 준비: 테스트가 만든 흔적만 지운다 ──
  await prisma.rateLimitLog.deleteMany({});
  await prisma.apiCallLog.deleteMany({ where: { purpose: "user:e2e-fill" } });
  await prisma.entitySearchCache.deleteMany({});
  await prisma.extractedPage.deleteMany({ where: { url: { startsWith: MOCK } } });
  // 가게별 순위 기록은 비우고, "모의살롱"의 지난주 기록(4위)만 넣어 둔다 → 이번 주 2위와 비교해 "2계단 올랐어요"
  await prisma.shopRank.deleteMany({});
  await prisma.shopRank.create({ data: { nameKey: "모의살롱", name: "모의살롱", categoryKey: "services-beauty-hair", weekStart: "2026-12-06", rank: 4, coverage: 5 } });
  await mockMode("ok");
  const cacheOf = async (nameKo) => {
    const c = await prisma.category.findFirst({ where: { nameKo } });
    return c ? prisma.categoryCache.findUnique({ where: { categoryKey: c.key } }) : null;
  };
  const hair = await cacheOf("미용실");
  if (!hair) { console.error("미용실 캐시가 없습니다. 먼저 `npm run seed` 를 모의 서버 대상으로 실행하세요."); process.exit(2); }

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: SHOTS ? 2 : 1, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  watch(page);

  // ════ A1. 랜딩 ════
  let before = await calls();
  await page.goto(BASE + "/owner");
  await page.waitForLoadState("networkidle");
  await shot(page, "01-landing-first-screen");
  const first = await page.evaluate(() => {
    const box = (sel) => { const el = document.querySelector(sel); return el ? el.getBoundingClientRect() : null; };
    const cta = [...document.querySelectorAll("button")].find((b) => b.textContent.includes("무료로 확인하기")).getBoundingClientRect();
    const h1 = box("h1"), form = box("#check-form");
    const point = [...document.querySelectorAll("h1 span")].map((s) => [s.textContent, getComputedStyle(s).color]);
    return { h1Top: h1.top, h1Bottom: h1.bottom, formBottom: form.bottom, ctaTop: cta.top, ctaH: cta.height, point, h1: document.querySelector("h1").textContent };
  });
  check("[A1] 390px 첫 화면: 가로 넘침 없음", (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0);
  check("[A1] 타이틀 문구", first.h1 === "AI에게 추천을 물으면, 사장님 가게 대신 다른 가게 이름이 나옵니다.", first.h1);
  check("[A1] 390px 첫 화면에 타이틀과 입력 폼이 모두 보임", first.h1Top >= 0 && first.formBottom <= first.ctaTop, `폼 하단 ${Math.round(first.formBottom)}px / 고정 버튼 상단 ${Math.round(first.ctaTop)}px`);
  check("[A1] '다른 가게 이름'만 포인트 컬러", first.point.length === 1 && first.point[0][0] === "다른 가게 이름" && first.point[0][1] === "rgb(238, 108, 47)", JSON.stringify(first.point));
  check("[A1] 서브 문구", await page.locator("text=ChatGPT가 추천하는 가게들 사이에 사장님 가게가 있는지, 무료로 확인해 보세요.").count() === 1);

  await page.fill('input[name="name"]', "별빛미용실");
  await page.click('button:text-is("미용실")');
  await page.waitForSelector("text=사장님 가게는 몇 위일까요?");
  const previewText = await page.locator("#check-form + section").innerText();
  check("[A1] 업종 선택 즉시 상위 3곳 실명 표시", TOP3.every((n) => previewText.includes(n)), previewText.replace(/\n+/g, " | ").slice(0, 90));
  check("[A1] 순위 카드에 출처·전국 기준 표기", /출처: GenRank\.com/.test(previewText) && /전국 기준/.test(previewText));
  await sleep(700);
  await shot(page, "02-landing-category-selected", true);
  await design(page, "랜딩");
  check("[A1] 가격 블록: 총액·월 환산·VAT 안내", await page.evaluate(() => /300,000원/.test(document.body.innerText) && /12,500원/.test(document.body.innerText) && /VAT 별도, 도메인 구입비 별도/.test(document.body.innerText)));
  await sleep(1000);
  const clickedAt = Date.now();
  await page.click('button:has-text("무료로 확인하기")');
  // 확인 중 연출: 말풍선 10개가 차오르고, 찾은 가게 수가 올라간다(스피너만 보여주지 않는다)
  await page.waitForSelector("text=AI 답변 10개 확인 중");
  const loading = [];
  while (!/\/diagnosis\//.test(page.url()) && Date.now() - clickedAt < 15000) {
    // 결과 화면으로 넘어가면 이 요소가 사라진다. 기본 대기(30초)를 쓰면 그 시간이 소요 시간에 섞인다.
    const t = await page.locator('[role="status"]').first().innerText({ timeout: 300 }).catch(() => "");
    if (t && t !== loading[loading.length - 1]) loading.push(t);
    await sleep(120);
  }
  await page.waitForURL(/\/diagnosis\//, { timeout: 30000 });
  const took = Date.now() - clickedAt;
  const steps = loading.map((t) => Number(/(\d+)\s*\/\s*10/.exec(t)?.[1] ?? -1));
  const counts = loading.map((t) => Number(/가게 이름 (\d+)곳 발견/.exec(t)?.[1] ?? -1)).filter((n) => n >= 0);
  check("[확인 중] 'AI 답변 10개 확인 중' 말풍선이 1→10으로 차오른다", steps.some((n) => n > 0 && n < 10) && steps.includes(10) && steps.every((n, i) => i === 0 || n >= steps[i - 1]), steps.join(","));
  check("[확인 중] 찾은 가게 수가 올라가 실제 순위 자료의 가게 수(5곳)에서 멈춘다", counts.length > 1 && counts[counts.length - 1] === 5 && counts.every((n, i) => i === 0 || n >= counts[i - 1]), counts.join(","));
  check("[확인 중] 가게 수에 출처 표기", loading.some((t) => /출처: GenRank\.com/.test(t)));
  check("[확인 중] 2~3초 안에 끝난다 (실제 처리 시간과 무관)", took >= 2000 && took <= 4500, `${took}ms`);
  const diag1 = page.url();
  check("[완료기준] 1단계 확인: GenRank API 호출 0건", (await calls()) - before === 0, `호출 ${(await calls()) - before}건`);

  // ════ A2. 결과 ════
  await page.waitForSelector("text=AI가 추천하는 가게들");
  await sleep(900);
  await shot(page, "03-result-first-screen");
  const res = await page.evaluate((names) => {
    const cta = document.querySelector(".btn-primary").getBoundingClientRect();
    const tops = names.map((n) => { const el = [...document.querySelectorAll("main p")].find((p) => p.textContent.trim() === n); return el ? el.getBoundingClientRect().bottom : 9999; });
    const y = (t) => { const el = [...document.querySelectorAll("h1,h2")].find((h) => h.textContent.replace(/\s+/g, " ").includes(t)); return el ? el.getBoundingClientRect().top + window.scrollY : -1; };
    return { tops, ctaTop: cta.top, order: [y("AI가 추천하는 가게들"), y("손님들은 AI에게"), y("AI가 참고하는 사이트"), y("그리고 사장님 가게는")], text: document.body.innerText };
  }, TOP3);
  check("[A2] 스크롤 없이 경쟁 가게 이름 3곳이 보임", res.tops.every((b) => b <= res.ctaTop), `이름 하단 ${res.tops.map(Math.round).join(", ")} / 고정 버튼 상단 ${Math.round(res.ctaTop)}`);
  check("[A2] 구성 순서: 다른 가게 → 질문 → 참고 사이트 → 사장님 가게", res.order.every((v, i) => v > 0 && (i === 0 || v > res.order[i - 1])), res.order.map(Math.round).join(" < "));
  check("[A2] 출처·기준 주차 표기", /출처: GenRank\.com · 기준 주차 2026-12-13 주/.test(res.text));
  check("[A2] 전국 순위를 지역 순위로 표기하지 않음", /전국 기준 순위/.test(res.text) && !/지역 순위/.test(res.text));
  check("[A2] 1단계에서는 내 가게 '확인 전' (조회 안 함)", /아직 확인 전이에요/.test(res.text));
  check("[A2] 대표 질문 5개 말풍선", (await page.locator("section[aria-labelledby=s2] li").count()) === 5);
  check("[A2] 참고 사이트를 쉬운 말로 표시 (10번 중 ○번)", /10번 중 \d+번/.test(await page.locator("section[aria-labelledby=s3]").innerText()));
  await design(page, "결과 화면");
  await shot(page, "04-result-full", true);

  // ════ 재미 요소 (모두 저장된 자료로만 그린다: GenRank 호출 0건) ════
  const funBefore = await calls();
  // 1) 가게 칭호: 순위 목록에 없는 가게 → "아직 발견 전인 가게" (화면 맨 위, 응원 문구)
  const hero = await page.evaluate(() => {
    const el = document.querySelector('[aria-label="가게 칭호"]');
    return el ? { text: el.innerText, top: el.getBoundingClientRect().top + window.scrollY, h1: document.querySelector("h1").getBoundingClientRect().top + window.scrollY, tier: el.querySelector("[data-title-tier]")?.dataset.titleTier, size: parseFloat(getComputedStyle(el.querySelector("[data-title-tier]")).fontSize) } : null;
  });
  check("[칭호] 순위권 밖 가게: '아직 발견 전인 가게'를 결과 화면 맨 위에 크게", !!hero && hero.tier === "undiscovered" && /아직 발견 전인 가게/.test(hero.text) && hero.top < hero.h1 && hero.size >= 24, hero ? hero.text.replace(/\n+/g, " | ") : "칭호 없음");
  check("[칭호] 근거(상위 5곳에 이름 없음)를 함께 적고, 놀리는 말 없이 응원", !!hero && /상위 5곳에 아직 이름이 없어요/.test(hero.text) && /알려 나가면 돼요/.test(hero.text) && !/꼴찌|실패|망/.test(hero.text));
  check("[순위 변동] 지난 기록이 없으면 영역을 숨긴다", (await page.locator("[data-rank-change]").count()) === 0);

  // 3) AI 답변 체험: 버튼 → 질문·답변이 한 글자씩. 실제 순위의 가게 이름만, 내 가게는 없는 그대로
  await page.click('button:has-text("AI에게 직접 물어보기")');
  await page.waitForSelector('[data-ask-ai="typing"]');
  const typed = [];
  for (let i = 0; i < 80 && !(await page.locator('[data-ask-ai="done"]').count()); i++) {
    typed.push((await page.locator("[data-ask-ai] p[aria-label] >> nth=-1").innerText().catch(() => "")).length);
    await sleep(100);
  }
  await page.waitForSelector('[data-ask-ai="done"]', { timeout: 20000 });
  const ask = await page.locator("[data-ask-ai]").innerText();
  const answer = await page.locator("[data-ask-ai] p[aria-label] >> nth=1").getAttribute("aria-label");
  check("[AI 답변 체험] 한 글자씩 타이핑되듯 나타난다", new Set(typed).size >= 8, `표시 글자 수 변화 ${new Set(typed).size}단계`);
  check("[AI 답변 체험] 질문은 '[업종] 추천해줘'", (await page.locator("[data-ask-ai] p[aria-label] >> nth=0").getAttribute("aria-label")) === "미용실 추천해줘");
  check("[AI 답변 체험] 답변은 실제 순위의 상위 가게 이름으로 구성", [...TOP3, "샘플헤어", "예시미용실"].every((n) => answer.includes(n)), answer);
  check("[AI 답변 체험] 내 가게가 순위에 없으면 답변에 넣지 않고, 없다고 그대로 알린다", !answer.includes("별빛미용실") && (await page.locator('[data-ask-ai-result="out"]').count()) === 1 && /‘별빛미용실’ 이름은 아직 없어요/.test(ask));
  check("[AI 답변 체험] 'AI 답변 예시' 표기 + 전국 기준·출처·기준 주차", /AI 답변 예시/.test(ask) && /^전국 기준으로/.test(answer) && /출처: GenRank\.com · 기준 주차 2026-12-13 주/.test(ask) && !/지역 순위/.test(ask));
  await page.locator("[data-ask-ai]").scrollIntoViewIfNeeded();
  await shot(page, "04b-ask-ai");

  // 2) 대결 카드: 내 가게 칸은 아직 조회 전이라 전부 "확인 안 됨", 1위 가게 칸은 저장된 자료
  const marks = () => page.locator("section[aria-labelledby=s5] [data-mark]").evaluateAll((els) => els.map((e) => e.dataset.mark).join(","));
  const duel1 = await page.locator("section[aria-labelledby=s5]").innerText();
  check("[대결 카드] 사장님 가게 vs 1위 가게, 세 항목(홈페이지·온라인 정보량·AI 답변 등장 횟수)", /별빛미용실/.test(duel1) && /가상헤어 본점/.test(duel1) && ["홈페이지", "온라인 정보량", "AI 답변 등장 횟수"].every((t) => duel1.includes(t)));
  check("[대결 카드] 자료가 없는 칸은 지어내지 않고 '확인 안 됨'", (await marks()) === "unknown,yes,unknown,yes,unknown,yes" && (duel1.match(/확인 안 됨/g) || []).length >= 3, await marks());
  check("[대결 카드] 1위 가게 칸은 저장된 자료 + 출처 표기", /AI가 참고한 사이트 4곳/.test(duel1) && /10번 중 7번/.test(duel1) && /출처: GenRank\.com/.test(duel1));

  // 6) 미션 체크리스트: 직접 체크 → 게이지가 차오른다. 1번은 시안 신청으로 연결
  const mission = async () => ({ n: await page.locator("[data-mission-count]").getAttribute("data-mission-count"), g: await page.locator("[data-mission-gauge]").getAttribute("data-mission-gauge") });
  const m0 = await mission();
  await page.click('button[aria-label="가게 정보 채우기 완료 표시"]');
  const m1 = await mission();
  await page.click('button[aria-label="후기 모으기 완료 표시"]');
  const m2 = await mission();
  check("[미션] 3단계(홈페이지 만들기 → 가게 정보 채우기 → 후기 모으기)", /1\. 홈페이지 만들기[\s\S]*2\. 가게 정보 채우기[\s\S]*3\. 후기 모으기/.test(await page.locator("section[aria-labelledby=s6]").innerText()));
  check("[미션] 체크할 때마다 진행 게이지가 차오른다", m0.n === "0" && m0.g === "0" && m1.n === "1" && m1.g === "33" && m2.n === "2" && m2.g === "67", `${m0.g}% → ${m1.g}% → ${m2.g}%`);
  check("[미션] 1번 미션은 기존 시안 신청 화면으로 연결", (await page.locator("[data-mission-link]").getAttribute("href")) === `/draft/new?d=${diag1.split("/").pop()}`);
  await page.locator("section[aria-labelledby=s6]").scrollIntoViewIfNeeded();
  await sleep(800);
  await shot(page, "04c-missions");
  await page.reload();
  await page.waitForSelector('[data-mission-count="2"]', { timeout: 10000 }).then(() => check("[미션] 체크 상태가 유지된다 (다시 열어도 2/3)", true), () => check("[미션] 체크 상태가 유지된다 (다시 열어도 2/3)", false));
  await page.click('button[aria-label="후기 모으기 완료 표시"]');
  check("[미션] 다시 누르면 체크가 풀린다", (await mission()).n === "1");

  // 7) 공유 카드: 이미지 카드 + 카카오톡·인스타 공유 버튼
  const shareId = diag1.split("/").pop();
  const cardRes = await page.request.get(`${BASE}/share/${shareId}/card`);
  const cardBody = await cardRes.body();
  check("[공유 카드] 결과를 이미지(PNG 1080×1080)로 만든다", cardRes.status() === 200 && cardRes.headers()["content-type"] === "image/png" && cardBody.readUInt32BE(16) === 1080 && cardBody.readUInt32BE(20) === 1080, `${cardRes.status()} ${cardRes.headers()["content-type"]} ${cardBody.length}B`);
  await page.locator("section[aria-labelledby=s7]").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => { const i = document.querySelector("section[aria-labelledby=s7] img"); return i && i.complete && i.naturalWidth === 1080; }, null, { timeout: 15000 }).then(() => check("[공유 카드] 결과 화면에 카드 미리보기", true), () => check("[공유 카드] 결과 화면에 카드 미리보기", false));
  check("[공유 카드] 카카오톡·인스타 공유 버튼 (주 버튼은 여전히 하나)", (await page.locator('[data-share="kakao"]').count()) === 1 && (await page.locator('[data-share="instagram"]').count()) === 1 && (await page.locator(".btn-primary").count()) === 1);
  await sleep(500);
  await shot(page, "04d-share");
  await page.click('[data-share="kakao"]');
  await page.waitForSelector("section[aria-labelledby=s7] [role=status]");
  check("[공유 카드] 공유 창이 없는 브라우저에서는 공유 링크를 복사한다", (await page.evaluate(() => navigator.clipboard.readText())) === `${BASE}/share/${shareId}`, await page.locator("section[aria-labelledby=s7] [role=status]").innerText());
  const dl = page.waitForEvent("download", { timeout: 15000 }).catch(() => null);
  await page.click('[data-share="instagram"]');
  const file = await dl;
  check("[공유 카드] 이미지 공유가 안 되는 브라우저에서는 이미지를 저장한다", !!file && /\.png$/.test(file.suggestedFilename()), file ? file.suggestedFilename() : "다운로드 없음");
  check("[재미 요소] 칭호·AI 답변 예시·대결 카드·미션·공유 카드 모두 GenRank 호출 0건", (await calls()) === funBefore, `호출 ${(await calls()) - funBefore}건`);

  // 공유 링크를 받은 사람이 보는 화면
  await page.goto(`${BASE}/share/${shareId}`);
  await page.waitForLoadState("networkidle");
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  const shareText = await page.evaluate(() => document.body.innerText);
  check("[공유 페이지] 카드 + 출처·기준 주차 + '내 가게도 무료로 확인하기'", /별빛미용실/.test(shareText) && /아직 발견 전인 가게/.test(shareText) && /출처: GenRank\.com · 기준 주차 2026-12-13 주 · 전국 기준 순위/.test(shareText) && (await page.locator('a.btn-primary[href="/owner"]:has-text("내 가게도 무료로 확인하기")').count()) === 1);
  check("[공유 페이지] 링크 미리보기 이미지(전체 주소, 1200×630)", og === `${BASE}/share/${shareId}/card?wide=1` && (await page.request.get(og)).status() === 200, og);
  check("[공유 페이지] 검색에 노출하지 않음 + 연락처 등 개인정보 없음", /noindex/.test(await page.locator('meta[name="robots"]').getAttribute("content")) && !/010-|@/.test(shareText));
  await design(page, "공유 페이지");
  await shot(page, "04e-share-page", true);
  check("[공유 카드] 없는 결과는 404", (await page.request.get(`${BASE}/share/nope/card`)).status() === 404 && (await page.request.get(`${BASE}/share/nope`)).status() === 404);
  await page.goto(diag1);
  await page.waitForSelector("text=AI가 추천하는 가게들");

  // 동의 없이는 접수되지 않는다 (브라우저 검증을 우회해도 서버가 거절)
  before = await calls();
  const leads0 = await prisma.lead.count();
  await requestDetail(page, "010-1111-2222", { consent: false });
  await page.waitForSelector("text=개인정보 수집·이용에 동의해 주세요.");
  check("[완료기준] 개인정보 동의 없이는 접수 불가 (상세 확인)", (await prisma.lead.count()) === leads0 && (await calls()) === before);

  // 연락처 + 동의 → 2단계. 목록에 없는 가게여도 화면이 깨지지 않는다.
  await page.check('input[name="consent"]');
  await page.click('form:has(#contact) button[type="submit"]');
  await page.waitForSelector("text=아직 AI 답변에 없어요", { timeout: 30000 });
  check("[완료기준] 2단계는 연락처 입력 후에만 실행 (업체 검색 1건)", (await calls()) - before === 1, `호출 ${(await calls()) - before}건`);
  check("[완료기준] 목록에 없는 가게도 화면이 깨지지 않음 ('아직 AI 답변에 없어요', 다른 가게로 오인 안 함)", !(await page.locator("text=전혀다른가게").count()) && TOP3.every((n) => res.text.includes(n)));
  check("[A2] 연락처가 리드로 저장됨", (await prisma.lead.count({ where: { type: "diagnosis_detail", contact: "010-1111-2222", refId: diag1.split("/").pop() } })) === 1);
  await shot(page, "05-result-absent", true);

  // 순위가 있는 가게: 검색 + 개요 2건, 같은 가게 재조회는 캐시(0건)
  before = await calls();
  await startCheck(page, "모의살롱");
  await page.waitForURL(/\/diagnosis\//);
  await page.waitForSelector('[aria-label="가게 칭호"]');
  const hero2 = await page.locator('[aria-label="가게 칭호"]').innerText();
  check("[칭호] 1~3위 가게: 'AI 단골 가게' (실제 순위 2위에 근거, 호출 0건)", /AI 단골 가게/.test(hero2) && /미용실 전국 2위/.test(hero2) && (await calls()) === before, hero2.replace(/\n+/g, " | "));
  check("[순위 변동] 지난주 기록(4위)과 비교: '지난주보다 2계단 올랐어요'", (await page.locator('[data-rank-change="up"]').innerText().catch(() => "")) === "지난주보다 2계단 올랐어요", await page.locator("[data-rank-change]").innerText().catch(() => "없음"));
  check("[순위 변동] 가게 이름+업종 기준으로 이번 주 기록 저장", (await prisma.shopRank.count({ where: { nameKey: "모의살롱", categoryKey: "services-beauty-hair", weekStart: "2026-12-13", rank: 2 } })) === 1);
  check("[A2] 순위 목록에 있는 가게는 조회 전에도 그 순위를 보여준다", /전국 2위/.test(await page.locator("section[aria-labelledby=s4]").innerText()));
  await page.click('button:has-text("AI에게 직접 물어보기")');
  await page.waitForSelector('[data-ask-ai-result="in"]', { timeout: 20000 }).then(() => check("[AI 답변 체험] 순위에 있는 가게는 답변에 이름이 들어 있다", true), () => check("[AI 답변 체험] 순위에 있는 가게는 답변에 이름이 들어 있다", false));
  await shot(page, "06a-result-listed-top");
  before = await calls();
  await requestDetail(page, "owner@example.com");
  await page.waitForSelector("text=AI 답변 10번 중", { timeout: 30000 });
  const found = await page.locator("section[aria-labelledby=s4]").innerText();
  check("[A2] 순위가 있는 가게: 전국 순위 + 'AI 답변 10번 중 ○번 등장'", /전국 2위/.test(found) && /AI 답변 10번 중 \d+번 등장/.test(found) && (await calls()) - before === 2, found.replace(/\n+/g, " | ").slice(0, 120));
  check("[A2] 지역 순위는 업체 조회로 확인된 경우에만 표시", /지역 순위/.test(found));
  check("[확인 중] 조회 결과: AI 답변 10개 중 이름이 나온 만큼 점이 채워진다 (실제 값 3)", (await page.locator('[data-answer-dots="3"]').count()) === 1);
  const duel2 = await page.locator("section[aria-labelledby=s5]").innerText();
  check("[대결 카드] 조회 뒤에는 내 가게 칸이 채워진다 (체크/엑스, 모르는 칸은 '확인 안 됨')", (await page.locator("section[aria-labelledby=s5] [data-mark]").evaluateAll((els) => els.map((e) => e.dataset.mark).join(","))) === "unknown,yes,no,yes,yes,yes" && /10번 중 3번/.test(duel2) && /확인 안 됨/.test(duel2), duel2.replace(/\n+/g, " | ").slice(0, 160));
  await sleep(1300);
  await shot(page, "06-result-found", true);
  await design(page, "결과 화면(순위 있음)");

  await startCheck(page, "모의살롱");
  await page.waitForURL(/\/diagnosis\//);
  before = await calls();
  await requestDetail(page, "010-3333-4444");
  await page.waitForSelector("text=AI 답변 10번 중", { timeout: 30000 });
  check("[완료기준] 같은 가게 재조회는 캐시 사용 (API 0건)", (await calls()) - before === 0, `호출 ${(await calls()) - before}건`);

  // ════ 예산 소진 ════
  await prisma.rateLimitLog.deleteMany({ where: { action: "detail" } });
  await prisma.apiCallLog.createMany({ data: Array.from({ length: USER_BUDGET }, () => ({ provider: "genrank", endpoint: "e2e", purpose: "user:e2e-fill", status: 200 })) });
  before = await calls();
  await startCheck(page, "예산테스트헤어");
  await page.waitForURL(/\/diagnosis\//);
  const exhausted = await page.evaluate(() => document.body.innerText);
  check("[완료기준] 예산 소진 시에도 1단계 확인 정상 동작", TOP3.every((n) => exhausted.includes(n)) && (await calls()) === before);
  check("[예산] 소진 안내: '신청하시면 상세 결과지를 보내드립니다'", /신청하시면 상세 결과지를 보내드립니다/.test(exhausted));
  await requestDetail(page, "010-5555-6666");
  await page.waitForSelector("text=확인 신청이 접수됐어요", { timeout: 30000 });
  check("[예산] 소진 상태에서 신청은 접수되고 API 는 호출하지 않음", (await calls()) === before && (await prisma.lead.count({ where: { contact: "010-5555-6666", refId: page.url().split("/").pop() } })) === 1);
  await shot(page, "07-result-budget-exhausted", true);
  await prisma.apiCallLog.deleteMany({ where: { purpose: "user:e2e-fill" } });

  // ════ 429: 재시도 없이 캐시로 대체 ════
  await prisma.rateLimitLog.deleteMany({ where: { action: "detail" } });
  await startCheck(page, "테스트커트");
  await page.waitForURL(/\/diagnosis\//);
  await mockMode("429");
  before = await calls();
  await requestDetail(page, "010-7777-8888");
  await page.waitForSelector("text=확인 신청이 접수됐어요", { timeout: 30000 });
  await sleep(1500);
  check("[완료기준] 429 응답 시 재시도하지 않음 (호출 1건) + 캐시 화면 유지", (await calls()) - before === 1 && TOP3.every((n) => exhausted.includes(n)), `호출 ${(await calls()) - before}건`);
  await mockMode("ok");

  // ════ IP 당 하루 5회 ════
  await page.goto(BASE + "/owner");
  await page.fill('input[name="name"]', "여섯번째가게");
  await page.click('button:text-is("미용실")');
  await sleep(1700);
  await page.click('button:has-text("무료로 확인하기")');
  await page.waitForSelector("text=횟수(5회)", { timeout: 15000 }).then(() => check("[남용 방지] IP 당 하루 5회 초과 시 안내", true), () => check("[남용 방지] IP 당 하루 5회 초과 시 안내", false));
  check("[확인 중] 확인할 수 없을 때는 연출을 닫고 안내를 보여준다", (await page.locator("text=AI 답변 10개 확인 중").count()) === 0 && (await page.inputValue('input[name="name"]')) === "여섯번째가게");
  await prisma.rateLimitLog.deleteMany({});

  // 4~10위 가게의 칭호
  await startCheck(page, "샘플헤어");
  await page.waitForURL(/\/diagnosis\//);
  await page.waitForSelector('[aria-label="가게 칭호"]');
  const hero3 = await page.locator('[aria-label="가게 칭호"]').innerText();
  check("[칭호] 4~10위 가게: 'AI가 알아보는 가게'", /AI가 알아보는 가게/.test(hero3) && /미용실 전국 4위/.test(hero3), hero3.replace(/\n+/g, " | "));
  await prisma.rateLimitLog.deleteMany({});

  // ════ A3. 시안 만들기 (링크 → 문구 생성 → 수정 → 시안) ════
  await page.goto(diag1);
  await page.click('a:has-text("내 가게 홈페이지 시안 만들어 보기")');
  await page.waitForURL(/\/draft\/new\?d=/);
  await page.waitForSelector("#d-name");
  check("[A3] 결과 화면에서 넘어오면 가게 이름·업종이 채워져 있음", (await page.inputValue("#d-name")) === "별빛미용실" && (await page.locator("text=미용실").count()) > 0);
  await shot(page, "08-draft-new");
  await design(page, "시안 만들기");

  const gen = async (url) => { await page.fill('input[aria-label="홈페이지 또는 블로그 링크"]', url); await page.click('button:has-text("링크 내용 가져오기")'); await page.waitForSelector('p[role="status"]', { timeout: 30000 }); return page.locator('p[role="status"]').first().innerText(); };
  await sleep(1700); // 봇 차단: 폼을 받은 직후의 제출은 거절된다
  let note = await gen(`${MOCK}/private/secret`);
  check("[A3] robots.txt 가 막은 페이지는 읽지 않고 직접 입력으로 안내", /직접 입력/.test(note) && (await page.locator("#d-tagline").count()) === 1, note.slice(0, 70));
  for (const [label, u] of [["로그인 필요 페이지", "/login-wall"], ["HTML 이 아닌 파일", "/file.pdf"]]) {
    await page.reload(); await page.waitForSelector("#d-name"); await sleep(1600);
    note = await gen(MOCK + u);
    check(`[A3] ${label}: 실패 처리 + 직접 입력 안내 (신청을 막지 않음)`, /직접 입력/.test(note) && (await page.locator("#d-tagline").count()) === 1, note.slice(0, 70));
  }
  await page.reload(); await page.waitForSelector("#d-name"); await sleep(1600);
  note = await gen(`${MOCK}/shop`);
  const g = await page.evaluate(() => ({
    tagline: document.querySelector("#d-tagline").value, intro: document.querySelector("#d-intro").value, hours: document.querySelector("#d-hours").value,
    address: document.querySelector("#d-address").value, phone: document.querySelector("#d-phone").value,
    all: [...document.querySelectorAll("#draft-form input, #draft-form textarea")].map((el) => el.value).join(" | "),
  }));
  check("[완료기준] 링크 입력 → 문구 자동 생성", /문구를 채웠습니다/.test(note) && g.tagline.length > 0 && g.intro.includes("별빛미용실") && g.hours.includes("10:00"), g.tagline);
  check("[완료기준] 원문에 없는 메뉴·가격은 만들지 않음", !g.all.includes("두피 스케일링") && !g.all.includes("99,000") && !g.all.includes("70,000") && g.all.includes("여성 커트") && g.all.includes("25,000원"));
  check("[A3] 원문에 없는 전화번호는 비움 / 주소·영업시간은 원문 그대로", g.phone === "" && g.address.includes("망원로"), `phone="${g.phone}"`);
  check("[A3] FAQ 는 GenRank 질문에서만 선택 (목록 밖 질문 제거)", !g.all.includes("목록에 없는 질문") && !g.all.includes("아무 질문"));
  await shot(page, "09-draft-generated", true);

  await page.fill("#d-tagline", "망원동 골목, 한 분만 모시는 예약제 미용실");
  await page.fill("#d-applicant", "김별빛");
  await page.fill("#d-contact", "010-1234-5678");
  const biz0 = await prisma.business.count();
  await page.evaluate(() => document.querySelectorAll("#draft-form [required]").forEach((el) => el.removeAttribute("required")));
  await page.click('button:has-text("시안 만들기")');
  await page.waitForSelector("text=개인정보 수집·이용에 동의해 주세요.");
  check("[완료기준] 개인정보 동의 없이는 시안 접수 불가", (await prisma.business.count()) === biz0);
  await page.check('#draft-form input[name="consent"]');
  await page.click('button:has-text("시안 만들기")');
  await page.waitForSelector("text=시안이 만들어졌어요", { timeout: 30000 });
  const done = await page.evaluate(() => document.body.innerText);
  check("[A3] 완료 화면: 시안 링크 + '확인 후 연락드리겠습니다'", /확인 후 연락드리겠습니다/.test(done) && /\/draft\/[a-z0-9-]+/.test(done));
  await shot(page, "10-draft-done");
  const self = await prisma.business.findFirst({ where: { source: "self_service" }, orderBy: { createdAt: "desc" }, include: { faqItems: true } });
  check("[완료기준] 수정한 내용으로 시안 생성 + 리드 저장", self?.tagline === "망원동 골목, 한 분만 모시는 예약제 미용실" && (await prisma.lead.count({ where: { type: "draft", refId: self.slug } })) === 1);

  // ════ A4. 시안 페이지 ════
  await page.click('a:has-text("내 가게 시안 보기")');
  await page.waitForURL(/\/draft\/[^/]+$/);
  await page.waitForSelector("h1");
  await shot(page, "11-draft-page-first-screen");
  const dp = await page.evaluate(() => {
    const px = (t) => { const el = [...document.querySelectorAll("p")].find((p) => p.textContent.trim() === t); return el ? parseFloat(getComputedStyle(el).fontSize) : 0; };
    const y = (sel) => document.querySelector(sel)?.getBoundingClientRect().top + window.scrollY;
    return {
      robots: document.querySelector('meta[name="robots"]')?.content, h1: document.querySelector("h1").textContent, text: document.body.innerText,
      total: px("300,000원"), monthly: px("한 달 12,500원꼴"), heroTop: y("h1"), aiTop: y("#sec-ai"), priceTop: y("#sec-price"), applyTop: y("#apply"),
      faq: document.querySelectorAll("section[aria-labelledby=sec-faq] li").length, grayBox: !!document.querySelector("header img, header [aria-hidden]"),
    };
  });
  check("[완료기준] 시안 페이지 noindex", /noindex/.test(dp.robots || ""), dp.robots);
  check("[A4] 상단은 실제 가게 홈페이지 (히어로·소개·메뉴·영업시간)", dp.h1 === "별빛미용실" && /소개/.test(dp.text) && /여성 커트/.test(dp.text) && /영업시간/.test(dp.text) && dp.grayBox);
  check("[A4] 누락 정보(전화)는 섹션에서 생략", !/전화하기/.test(dp.text));
  check("[A4] 점검·가격 블록은 본문 아래로 분리", dp.heroTop < dp.aiTop && dp.aiTop < dp.priceTop && dp.priceTop < dp.applyTop, [dp.heroTop, dp.aiTop, dp.priceTop, dp.applyTop].map(Math.round).join(" < "));
  check("[A4] AI 점검 블록: 다른 가게 실명 + 출처", TOP3.every((n) => dp.text.includes(n)) && /출처: GenRank\.com/.test(dp.text));
  check("[A4] FAQ 미리보기 3~5개", dp.faq >= 3 && dp.faq <= 5, `${dp.faq}개`);
  check("[A4] 가격: 총액 300,000원이 가장 크고 그 아래 월 12,500원", dp.total >= 36 && dp.monthly > 0 && dp.monthly < dp.total && /2년 동안 이 가격/.test(dp.text), `${dp.total}px / ${dp.monthly}px`);
  check("[하지 말 것] 순위 상승 보장 문구 없음", !/(순위|노출).{0,12}(보장합니다|보장해|올려 ?드립니다)/.test(dp.text));
  await design(page, "시안 페이지");
  await shot(page, "12-draft-page-full", true);
  const viewed = await prisma.business.findUnique({ where: { id: self.id } });
  check("[A4] 열람 기록 (first_viewed_at, view_count)", viewed.viewCount === 1 && !!viewed.firstViewedAt, `view_count=${viewed.viewCount}`);

  await page.click('a:has-text("이 시안으로 제작 신청하기")');
  await sleep(1200);
  check("[A4] 신청 폼이 보이면 하단 고정 버튼은 숨김 (주 버튼 하나)", await page.evaluate(() => document.querySelector('a[href="#apply"]').closest("[aria-hidden]").getAttribute("aria-hidden") === "true"));
  await page.fill("#a-name", "김별빛");
  await page.fill("#a-contact", "010-1234-5678");
  await page.evaluate(() => document.querySelectorAll("#apply [required]").forEach((el) => el.removeAttribute("required")));
  await page.click('#apply button[type="submit"]');
  await page.waitForSelector("#apply >> text=개인정보 수집·이용에 동의해 주세요.");
  check("[완료기준] 개인정보 동의 없이는 제작 신청 불가", (await prisma.application.count({ where: { businessId: self.id } })) === 0);
  await page.check('#apply input[name="consent"]');
  await page.click('#apply button[type="submit"]');
  await page.waitForSelector("text=신청 완료", { timeout: 30000 });
  check("[A4] 제작 신청 접수 → '신청 완료'", (await prisma.application.count({ where: { businessId: self.id } })) === 1 && (await prisma.lead.count({ where: { type: "application", contact: "010-1234-5678", businessName: "별빛미용실" } })) >= 1);
  await page.reload();
  await page.waitForSelector("text=신청 완료");
  check("[A4] 이미 신청한 시안은 '신청 완료' 상태로 표시", (await page.locator('a[href="#apply"]').count()) === 0);
  check("[하지 말 것] 온라인 결제 없음", !/결제하기|카드 ?결제|계좌 ?이체/.test(await page.evaluate(() => document.body.innerText)));
  await shot(page, "13-draft-applied", true);

  // ════ B. 관리자 ════
  const admin = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const ap = await admin.newPage();
  watch(ap);
  ap.on("dialog", (d) => d.accept());
  await ap.goto(BASE + "/admin");
  check("[B] 로그인 없이는 관리자 화면 접근 불가", /\/admin\/login/.test(ap.url()));
  await ap.fill("#password", "wrong-password");
  await ap.click('button:has-text("로그인")');
  await ap.waitForSelector('p[role="alert"]');
  check("[B] 틀린 비밀번호 거절", /\/admin\/login/.test(ap.url()));
  await ap.fill("#password", process.env.ADMIN_PASSWORD);
  await ap.click('button:has-text("로그인")');
  await ap.waitForURL(/\/admin$/);
  await design(ap, "관리자 영업 대상", { admin: true });
  const adminText = await ap.evaluate(() => document.body.innerText);
  check("[하지 말 것] 대량 메일·문자 발송 기능 없음 (링크 복사·상태 기록만)", !(await ap.locator('button:has-text("발송"), button:has-text("일괄")').count()) && /대량 메일·문자 발송 기능이 없으며/.test(adminText));

  // B1. 영업 대상 등록
  const pname = `테스트화원 망원점 ${Date.now() % 100000}`;
  await ap.fill("#p-name", pname);
  // 대표 업종은 시드로 모두 캐시되므로, 캐시가 없는 업종(꽃집)을 검색해서 고른다
  await ap.fill('form:has(#p-name) input[aria-label="업종 검색"]', "꽃집");
  await ap.click('form:has(#p-name) [role="listbox"] button:has-text("꽃집")');
  await ap.fill("#p-region", "서울 마포구");
  await ap.fill("#p-address", "서울 마포구 망원로 1");
  await ap.fill("#p-phone", "02-000-0000");
  await ap.click('button:has-text("영업 대상 등록")');
  await ap.waitForURL(/\/admin\/prospects\//, { timeout: 30000 });
  await ap.waitForSelector("text=AI 추천 점검 미리보기");
  const prospectUrl = ap.url();
  check("[B1] 영업 대상 등록 → 상세", (await prisma.prospect.count({ where: { name: pname, status: "candidate" } })) === 1);
  check("[B2] 캐시 없는 업종도 상위 3곳(카테고리 목록의 leaders) 표시", (await ap.evaluate(() => document.body.innerText)).includes("가상플라워"));

  // 캐시 없는 업종은 선택 시 1회 조회(순위·질문·참고 사이트 3건 + 1위 가게 정보 1건), 업체 조회는 목록에 없으면 1건
  await roomFor(4);
  before = await calls();
  await ap.click('button:has-text("업종 자료 수집")');
  await ap.waitForSelector('p[role="status"]');
  check("[캐시] 캐시에 없는 업종은 1회 조회 후 캐시에 저장 (4건)", (await calls()) - before === 4 && !!(await cacheOf("꽃집")), `호출 ${(await calls()) - before}건`);
  await roomFor(2);
  before = await calls();
  await ap.click('button:has-text("업체 조회")');
  await ap.waitForSelector("text=아직 AI 답변에 없어요", { timeout: 30000 });
  check("[B2] 관리자 업체 조회 (검색 1건)", (await calls()) - before === 1);

  // 허락 전에는 링크 전달 불가
  await ap.selectOption("#p-status", "delivered");
  await ap.click('form:has(#p-name) button[type="submit"]');
  await ap.waitForSelector("text=허락을 받은 뒤에만");
  check("[B1] 허락 없이는 '시안 전달함'으로 바꿀 수 없음", (await prisma.prospect.findFirst({ where: { name: pname } })).status === "candidate");
  await ap.selectOption("#p-status", "candidate");

  // B2. 직접 입력으로 시안 제작
  await ap.click('#draft button[role="tab"]:has-text("직접 입력")');
  await ap.fill("#d-tagline", "망원동 동네 꽃집");
  await ap.fill("#d-intro", "예약 주문을 받는 꽃집입니다.");
  await ap.click('#draft button:has-text("메뉴 · 서비스 추가")');
  await ap.fill('#draft input[aria-label="메뉴 1 이름"]', "꽃다발");
  await ap.fill('#draft input[aria-label="메뉴 1 가격"]', "40,000원");
  await ap.click('#draft button:has-text("시안 저장하고 링크 만들기")');
  await ap.waitForURL(/\/admin\/drafts\//, { timeout: 30000 });
  await ap.goto(prospectUrl);
  await ap.waitForSelector("#draft >> text=시안 수정·관리");
  const prospect = await prisma.prospect.findFirst({ where: { name: pname }, include: { business: true } });
  check("[완료기준] 관리자: 영업 대상 → 시안 생성", !!prospect.business && prospect.business.source === "admin", prospect.business?.slug);
  check("[B1] 허락 전: 링크 복사 대신 안내 문구", (await ap.locator("#draft >> text=허락을 기록한 뒤에 링크를 전달할 수 있습니다.").count()) === 1 && (await ap.locator('#draft button:has-text("링크 복사")').count()) === 0);
  await shot(ap, "20-admin-prospect", true);

  await ap.check('input[name="permissionGranted"]');
  await ap.fill("#p-pdate", "2026-12-18");
  await ap.selectOption("#p-status", "delivered");
  await ap.click('form:has(#p-name) button[type="submit"]');
  await ap.waitForSelector("text=저장되었습니다.");
  await ap.reload();
  await ap.click('#draft button:has-text("링크 복사")');
  const copied = await ap.evaluate(() => navigator.clipboard.readText());
  check("[완료기준] 관리자: 허락 기록 후 링크 복사", copied === `${BASE}/draft/${prospect.business.slug}`, copied);

  // 운영자 미리보기는 열람으로 세지 않고, 받은 사람이 열면 열람으로 기록된다
  const preview = await admin.newPage();
  await preview.goto(copied);
  await preview.waitForSelector("h1");
  check("[B2] 운영자 미리보기는 열람 수에 넣지 않음", (await prisma.business.findUnique({ where: { id: prospect.business.id } })).viewCount === 0);
  await preview.close();
  await page.goto(copied);
  await page.waitForSelector("h1");
  const adminDraft = await page.evaluate(() => ({ text: document.body.innerText, robots: document.querySelector('meta[name="robots"]')?.content }));
  check("[A4] 영업용 시안: 사진 없이도 업종 커버 + 점검 블록('아직 AI 답변에 없어요')", /꽃다발/.test(adminDraft.text) && /아직 AI 답변에 없어요/.test(adminDraft.text) && /noindex/.test(adminDraft.robots));
  await shot(page, "14-draft-admin-made", true);
  await design(page, "영업용 시안 페이지");
  const after = await prisma.prospect.findFirst({ where: { name: pname }, include: { business: true } });
  check("[완료기준] 관리자: 열람 확인 (열람 1회, 상태 '열람함')", after.business.viewCount === 1 && after.status === "viewed", `view_count=${after.business.viewCount}, status=${after.status}`);
  await ap.goto(BASE + "/admin");
  check("[B1] 목록에 열람 횟수 표시", (await ap.locator(`tr:has-text("${pname}")`).innerText()).includes("열람 1회"));
  await shot(ap, "21-admin-prospects", true);

  // B4. 홈페이지 전환 → noindex 해제 / 삭제 → 비공개
  await ap.goto(`${BASE}/admin/drafts/${self.id}`);
  await ap.click('button:has-text("홈페이지로 전환")');
  await ap.waitForSelector("text=홈페이지로 전환했습니다");
  await page.goto(`${BASE}/draft/${self.slug}`);
  await page.waitForURL(/\/site\//);
  const site = await page.evaluate(() => ({ robots: document.querySelector('meta[name="robots"]')?.content, text: document.body.innerText, ld: !!document.querySelector('script[type="application/ld+json"]') }));
  check("[완료기준] 전환 시 noindex 해제", /index/.test(site.robots || "") && !/noindex/.test(site.robots || ""), site.robots);
  check("[B4] 전환 시 점검·가격·신청 블록 제거 + FAQ 정식 반영", !/300,000원/.test(site.text) && !TOP3.some((n) => site.text.includes(n)) && !/제작 신청/.test(site.text) && /자주 묻는 질문/.test(site.text) && site.ld);
  await design(page, "전환된 홈페이지");
  await shot(page, "15-site-published", true);
  await ap.click('button:has-text("삭제(비공개) 처리")');
  await ap.waitForSelector("text=비공개 처리했습니다");
  const gone = [await page.goto(`${BASE}/draft/${self.slug}`), await page.goto(`${BASE}/site/${self.slug}`)].map((r) => r.status());
  check("[완료기준] 삭제 요청 시 비공개 (404)", gone.every((s) => s === 404), gone.join(", "));

  // 삭제 요청 상태 → 연결된 시안 비공개
  await ap.goto(prospectUrl);
  await ap.selectOption("#p-status", "delete_requested");
  await ap.click('form:has(#p-name) button[type="submit"]');
  await ap.waitForSelector("text=저장되었습니다.");
  check("[B1] '삭제 요청' 상태로 바꾸면 시안 비공개", (await page.goto(copied)).status() === 404);

  // B3 · 운영
  await ap.goto(BASE + "/admin/leads");
  const leadsText = await ap.evaluate(() => document.body.innerText);
  check("[B3] 리드·제작 신청 목록", /010-1111-2222/.test(leadsText) && /김별빛/.test(leadsText) && /내 가게 확인 신청/.test(leadsText));
  await shot(ap, "22-admin-leads", true);
  await ap.goto(BASE + "/admin/operations");
  const ops = await ap.evaluate(() => document.body.innerText);
  check("[B] 오늘 GenRank 호출 수·잔여 예산 표시 + 프리페치 목록 관리", /오늘/.test(ops) && /미용실/.test(ops) && /\d+\s*\/\s*100/.test(ops), ops.match(/\d+\s*\/\s*100/)?.[0]);
  check("[B] 수동 수집 버튼 + 마지막 수집 시각 + 자동 수집 주기 안내", (await ap.locator('button:has-text("밀린 업종 지금 수집")').count()) === 1 && /마지막 수집 시각\s*\d{2}\. \d{2}\. \d{2}\./.test(ops) && /6시간마다/.test(ops) && /마지막 수집 실행/.test(ops), ops.match(/마지막 수집 시각\s*[^\n]*/)?.[0]);
  await design(ap, "관리자 운영", { admin: true });
  await shot(ap, "23-admin-operations", true);
  await ap.goto(BASE + "/admin/drafts");
  await shot(ap, "24-admin-drafts", true);

  // 공개 안내 페이지
  await page.goto(BASE + "/privacy");
  await design(page, "개인정보 처리 안내");

  check("브라우저 콘솔 오류 없음", consoleErrors.length === 0, [...new Set(consoleErrors)].slice(0, 3).join(" / "));

  // ════ 보안 ════
  check("[완료기준] API 키·비밀값이 화면 응답에 노출되지 않음", leaked.length === 0, leaked.slice(0, 3).join("; "));
  const unauth = await fetch(`${BASE}/api/cron/prefetch`, { method: "POST" });
  check("[보안] 크론 엔드포인트는 CRON_SECRET 없이는 거절", unauth.status === 401 || unauth.status === 503 || unauth.status === 404, `status ${unauth.status}`);
  const up = await fetch(`${BASE}/api/uploads`, { method: "POST", body: (() => { const f = new FormData(); f.set("file", new Blob(["<script>alert(1)</script>"], { type: "image/png" }), "x.png"); return f; })() });
  check("[보안] 이미지가 아닌 파일 업로드 거절", (await up.json().catch(() => ({ ok: false }))).ok === false);

  await browser.close();
  await prisma.rateLimitLog.deleteMany({});
  await prisma.$disconnect();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 통과${failed.length ? `, 실패 ${failed.length}건:\n` + failed.map((f) => ` - ${f.name} ${f.detail}`).join("\n") : ""}`);
  process.exit(failed.length ? 1 : 0);
})().catch(async (e) => {
  console.error(e);
  await prisma.apiCallLog.deleteMany({ where: { purpose: "user:e2e-fill" } }).catch(() => {});
  await mockMode("ok").catch(() => {});
  process.exit(1);
});
