/* eslint-disable @typescript-eslint/no-require-imports */
// 빈 DB(업종 자료 0건)에서 시작하는 검증. 모의 서버와 로컬 DB 를 상대로만 실행한다.
// 업종·캐시·호출 기록 테이블을 비우고 시작하므로, 운영 DB 에는 절대 쓰지 않는다(아래에서 막는다).
//   1) npm run mock      2) npm run dev      3) node --env-file=.env scripts/e2e-cold.cjs
// 확인하는 것:
//   - 수집된 자료가 없어도 입력 폼이 보이고 제출된다 (순위표 자리만 "준비 중")
//   - 수집 실패(429) 시 재시도 없이 안내하고, 신청 접수는 된다
//   - 캐시가 없는 업종은 제출할 때 1회 수집해 캐시에 넣고 결과를 보여준다
//   - 시드(npm run seed)가 분당 한도를 넘기지 않고 대표 업종을 채우며, 다시 실행해도 호출이 늘지 않는다
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.E2E_BASE || "http://localhost:3000";
const MOCK = (process.env.GENRANK_BASE_URL || "").replace(/\/api\/v2\/?$/, "");
const SHOTS = process.env.E2E_SHOTS || "";
const VIEW = { width: 390, height: 844 };
const TOP3 = ["가상헤어 본점", "모의살롱", "테스트커트"];
const PER_MINUTE = Number(process.env.GENRANK_PER_MINUTE || 9);
// 초기 대표 업종(src/config/categories.ts)과, 그 이름이 연결되는 모의 서버의 카테고리 이름
const SEED_NAMES = ["미용실", "식당", "카페", "영어학원", "수학학원", "치과", "네일샵", "헬스장"];
const SEED_CATEGORIES = ["미용실", "식당", "카페 및 베이커리", "영어학원", "수학학원", "치과", "네일샵", "헬스장"];

const local = (u) => /^[a-z]+:\/\/([^@/]*@)?(localhost|127\.0\.0\.1)[:/]/.test(u || "");
if (!local(MOCK) || !local(process.env.DATABASE_URL)) {
  console.error("GENRANK_BASE_URL 과 DATABASE_URL 이 모두 localhost 여야 합니다. 실제 API·운영 DB 를 상대로는 실행하지 않습니다.");
  process.exit(2);
}

const prisma = new PrismaClient();
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const calls = async () => (await (await fetch(`${MOCK}/__stats`)).json()).total;
const mockMode = (m) => fetch(`${MOCK}/__mode?m=${m}`);
const text = (page) => page.evaluate(() => document.body.innerText);
const shot = async (page, name, fullPage = false) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForLoadState("networkidle").catch(() => {});
  await sleep(300);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
};

async function submitCheck(page, name, pick) {
  await page.goto(BASE + "/owner");
  await page.fill('input[name="name"]', name);
  await pick();
  await sleep(1700); // 봇 차단: 폼을 받은 직후의 제출은 거절된다
  await page.click('button:has-text("무료로 확인하기")');
  await page.waitForURL(/\/diagnosis\//, { timeout: 30_000 });
  await page.waitForLoadState("networkidle");
}

(async () => {
  // ── 운영 첫 배포와 같은 상태로: 업종 자료·호출 기록이 하나도 없다 ──
  await prisma.categoryCache.deleteMany({});
  await prisma.shopRank.deleteMany({});
  await prisma.category.deleteMany({});
  await prisma.region.deleteMany({});
  await prisma.appState.deleteMany({});
  await prisma.apiCallLog.deleteMany({});
  await prisma.rateLimitLog.deleteMany({});
  await prisma.lead.deleteMany({});
  await prisma.diagnosis.deleteMany({});
  await fetch(`${MOCK}/__reset`);
  await mockMode("ok");

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: VIEW });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => check(`페이지 오류 없음 (${page.url()})`, false, e.message));

  // ════ 1. 자료가 없는 랜딩: 폼은 항상 보인다 ════
  await page.goto(BASE + "/owner");
  await page.waitForLoadState("networkidle");
  await shot(page, "cold-01-landing");
  let body = await text(page);
  check("[빈 캐시] '업종 자료를 준비하고 있어요' 로 폼을 가리지 않는다", !/업종 자료를 준비하고 있어요/.test(body));
  const first = await page.evaluate(() => {
    const r = (el) => (el ? el.getBoundingClientRect() : null);
    const cta = [...document.querySelectorAll("button")].find((b) => b.textContent.includes("무료로 확인하기"));
    return {
      h1Top: r(document.querySelector("h1")).top,
      formBottom: r(document.querySelector("#check-form"))?.bottom ?? null,
      ctaTop: r(cta).top, ctaH: r(cta).height, ctaDisabled: cta.disabled,
      name: !!document.querySelector('input[name="name"]'),
      category: !!document.querySelector('input[aria-label="업종 검색"]'),
      region: !!document.querySelector('select[aria-label="지역"], select[aria-label="지역 (시/도)"]'),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  check("[빈 캐시] 가게 이름·업종·지역 입력이 모두 있다", first.name && first.category && first.region, JSON.stringify({ name: first.name, category: first.category, region: first.region }));
  check("[빈 캐시] 390px 첫 화면에 제목과 입력 폼이 다 보인다", first.h1Top >= 0 && first.formBottom != null && first.formBottom <= first.ctaTop, `폼 하단 ${Math.round(first.formBottom)}px / 고정 버튼 상단 ${Math.round(first.ctaTop)}px`);
  check("[빈 캐시] 주 버튼 높이 56px 이상, 누를 수 있음", first.ctaH >= 56 && !first.ctaDisabled, `${Math.round(first.ctaH)}px`);
  check("[빈 캐시] 가로 넘침 없음", first.overflow <= 0);
  const chips = await page.locator("#check-form button.rounded-full").allInnerTexts();
  check("[빈 캐시] 대표 업종 8개를 바로 고를 수 있다", SEED_NAMES.every((c) => chips.includes(c)) && chips.length === SEED_NAMES.length, chips.join(", "));
  check("[빈 캐시] 순위표 자리만 '순위 자료를 준비하고 있어요'", /순위 자료를 준비하고 있어요/.test(body));
  check("[빈 캐시] 랜딩 방문은 GenRank 호출 0건", (await calls()) === 0);

  // ════ 2. 업종 선택: 자료가 없으면 순위표 자리만 준비 중 ════
  await page.fill('input[name="name"]', "달빛가위 미용실");
  await page.click('button:text-is("미용실")');
  await page.waitForSelector("text=상위 3곳");
  await shot(page, "cold-02-category-no-data");
  body = await text(page);
  check("[빈 캐시] 업종 선택 후에도 제출 버튼은 그대로 있다", (await page.locator('button:has-text("무료로 확인하기")').isEnabled()));
  check("[빈 캐시] 업종 선택은 GenRank 호출 0건", (await calls()) === 0);

  // ════ 3. 수집 실패(429): 재시도 없이 안내, 신청 접수는 가능 ════
  await mockMode("429");
  let before = await calls();
  await sleep(1700);
  await page.click('button:has-text("무료로 확인하기")');
  await page.waitForURL(/\/diagnosis\//, { timeout: 30_000 });
  await page.waitForLoadState("networkidle");
  const pendingUrl = page.url();
  await shot(page, "cold-03-result-pending", true);
  body = await text(page);
  check("[수집 실패] 429 에 재시도하지 않는다 (호출 1건)", (await calls()) - before === 1, `호출 ${(await calls()) - before}건`);
  check("[수집 실패] 순위 자료가 없으면 칭호·AI 답변 예시·대결 카드·공유 카드를 만들지 않는다", (await page.locator('[aria-label="가게 칭호"]').count()) === 0 && (await page.locator('button:has-text("AI에게 직접 물어보기")').count()) === 0 && (await page.locator("section[aria-labelledby=s5]").count()) === 0 && (await page.locator("[data-share]").count()) === 0 && (await page.request.get(page.url().replace("/diagnosis/", "/share/") + "/card")).status() === 404);
  check("[수집 실패] 결과 화면이 깨지지 않고 '순위 자료를 준비하고 있어요'", /순위 자료를 준비하고 있어요/.test(body));
  check("[수집 실패] '잠시 후 다시 시도해 주세요' 안내", /잠시 후 다시 시도해 주세요/.test(body));
  check("[수집 실패] 고른 업종 이름이 보인다", /미용실/.test(body));
  check("[수집 실패] 출처 없는 수치를 보여주지 않는다", !/출처: GenRank/.test(body.split("순위·질문")[0]));
  // 동의 없이 신청 → 거절
  await page.click('button:has-text("내 가게 순위 자세히 보기")');
  await page.fill("#contact", "010-1111-2222");
  await page.evaluate(() => document.querySelectorAll("form [required]").forEach((el) => el.removeAttribute("required")));
  await sleep(1700);
  await page.click('form:has(#contact) button[type="submit"]');
  await page.waitForSelector("text=개인정보 수집·이용에 동의해 주세요.");
  check("[수집 실패] 동의 없이는 신청이 접수되지 않는다", (await prisma.lead.count()) === 0);
  await page.check('input[name="consent"]');
  await page.click('form:has(#contact) button[type="submit"]');
  await page.waitForSelector("text=확인 신청이 접수됐어요");
  const lead = await prisma.lead.findFirst({ where: { type: "diagnosis_detail", contact: "010-1111-2222" } });
  check("[수집 실패] 신청(연락처)은 접수된다", !!lead && lead.businessName === "달빛가위 미용실", lead ? `${lead.type} / ${lead.businessName}` : "리드 없음");
  check("[수집 실패] 신청 접수가 추가 호출을 만들지 않는다", (await calls()) - before === 1);

  // ════ 4. 정상: 캐시 없는 업종은 제출할 때 1회 수집 ════
  await mockMode("ok");
  before = await calls();
  await submitCheck(page, "달빛가위 미용실", () => page.click('button:text-is("미용실")'));
  body = await text(page);
  const used = (await calls()) - before;
  check("[1회 수집] 카테고리 확인 1건 + 순위·질문·참고 사이트 3건 + 1위 가게 정보 1건", used === 5, `호출 ${used}건`);
  check("[1회 수집] 수집한 자료로 칭호·AI 답변 예시·대결 카드(1위 가게 칸)가 만들어진다", /아직 발견 전인 가게/.test(body) && (await page.locator('button:has-text("AI에게 직접 물어보기")').count()) === 1 && (await page.locator("section[aria-labelledby=s5] [data-mark=yes]").count()) === 3);
  check("[1회 수집] 결과에 상위 3곳 실명", TOP3.every((n) => body.includes(n)));
  check("[1회 수집] 출처·기준 주차·전국 기준 표기", /출처: GenRank\.com · 기준 주차 2026-12-13 주 · 전국 기준 순위/.test(body));
  check("[1회 수집] category_cache 에 저장", (await prisma.categoryCache.count()) === 1);
  const order = ["AI가 추천하는 가게들", "이렇게 물어봐요", "AI가 참고하는 사이트", "그리고 사장님 가게는"].map((t) => body.replace(/\s+/g, " ").indexOf(t));
  check("[결과] 순서: 경쟁 가게 → 질문 → 참고 사이트 → 내 가게", order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), order.join(" < "));
  check("[결과] 내 가게는 '아직 확인 전', [내 가게 순위 자세히 보기] 버튼", /아직 확인 전/.test(body) && (await page.locator('button:has-text("내 가게 순위 자세히 보기")').count()) === 1);
  const names = await page.evaluate((top) => top.map((n) => { const el = [...document.querySelectorAll("main p")].find((p) => p.textContent === n); return el ? Math.round(el.getBoundingClientRect().bottom) : null; }), TOP3);
  check("[결과] 390px 에서 경쟁 가게 실명이 스크롤 없이 보인다", names.every((b) => b != null && b <= VIEW.height), `이름 하단 ${names.join(", ")}px / 화면 ${VIEW.height}px`);
  await shot(page, "cold-04-result");

  // 같은 업종 두 번째 제출은 캐시만 쓴다
  before = await calls();
  await submitCheck(page, "두번째 가게", () => page.click('button:text-is("미용실")'));
  check("[1회 수집] 같은 업종의 다음 제출은 호출 0건", (await calls()) - before === 0);

  // ════ 5. 준비 중이던 결과 화면: 자료가 들어오면 다시 열 때 보인다 (호출 0건) ════
  before = await calls();
  await page.goto(pendingUrl);
  body = await text(page);
  check("[다시 불러오기] 준비 중이던 결과에 순위가 채워진다", TOP3.every((n) => body.includes(n)) && !/순위 자료를 준비하고 있어요/.test(body));
  check("[다시 불러오기] 호출 0건", (await calls()) - before === 0);

  // ════ 6. 랜딩: 수집된 업종은 고르는 즉시 순위표 (호출 0건) ════
  before = await calls();
  await page.goto(BASE + "/owner");
  await page.click('button:text-is("미용실")');
  await page.waitForSelector("text=사장님 가게는 몇 위일까요?");
  body = await text(page);
  check("[미리보기] 업종을 고르면 상위 3곳 실명이 바로 보인다", TOP3.every((n) => body.includes(n)));
  check("[미리보기] 호출 0건", (await calls()) - before === 0);

  // ════ 7. 목록에 없는 업종 이름: 그대로 제출할 수 있고, 못 찾으면 준비 중으로 접수 ════
  before = await calls();
  await submitCheck(page, "모의 필라테스", async () => {
    await page.fill('input[aria-label="업종 검색"]', "필라테스");
    await page.click('button:has-text("‘필라테스’ 업종으로 확인하기")');
  });
  body = await text(page);
  check("[직접 입력 업종] 제출되고 결과 화면이 열린다", /순위 자료를 준비하고 있어요/.test(body) && /필라테스/.test(body));
  check("[직접 입력 업종] 카테고리 확인 1건만 호출", (await calls()) - before === 1, `호출 ${(await calls()) - before}건`);

  // ════ 8. 시드: 대표 업종을 즉시 수집 (분당 한도 준수) ════
  console.log("… npm run seed 실행 (분당 한도를 지키느라 몇 분 걸립니다)");
  const t0 = Date.now();
  const run = () => spawnSync("npm", ["run", "seed", "--silent"], { env: { ...process.env, PREFETCH_PAUSE_MS: "0" }, encoding: "utf8", timeout: 600_000 });
  const seed = run();
  console.log(seed.stdout.trim().split("\n").map((l) => "    " + l).join("\n"));
  check("[시드] 정상 종료", seed.status === 0, seed.stderr.slice(-300));
  const targets = await prisma.category.findMany({ where: { prefetch: true } });
  const caches = await prisma.categoryCache.findMany({ where: { categoryKey: { in: targets.map((t) => t.key) } } });
  const targetNames = targets.map((t) => t.nameKo);
  check("[시드] 대표 업종 8개가 수집 대상", targets.length === 8 && SEED_CATEGORIES.every((n) => targetNames.includes(n)), targetNames.join(", "));
  check("[시드] 이름이 비슷한 다른 분류(네일 케어·스터디카페·음악학원)에 연결하지 않는다", !["네일 케어", "스터디카페 및 독서실", "음악학원"].some((n) => targetNames.includes(n)));
  check("[시드] 8개 모두 순위·질문·참고 사이트 저장", caches.length === 8 && caches.every((c) => c.rankings && c.questions && c.citations && c.weekStart === "2026-12-13"), `캐시 ${caches.length}개`);
  const log = await prisma.apiCallLog.findMany({ where: { provider: "genrank" }, orderBy: { createdAt: "asc" } });
  let worst = 0;
  for (let i = 0; i < log.length; i++) {
    let n = 0;
    for (let j = i; j < log.length && log[j].createdAt - log[i].createdAt < 60_000; j++) n++;
    worst = Math.max(worst, n);
  }
  check(`[시드] 어느 1분에도 ${PER_MINUTE}건을 넘지 않는다`, worst <= PER_MINUTE, `최대 ${worst}건/분, 전체 ${log.length}건, ${Math.round((Date.now() - t0) / 1000)}초`);
  const seedCalls = log.filter((l) => l.purpose.startsWith("seed:"));
  check("[시드] 이미 캐시된 미용실은 다시 받지 않는다 (목록 1 + 지역 1 + 7업종×4 = 30건)", seedCalls.length === 30, `seed 호출 ${seedCalls.length}건`);
  check("[시드] 8개 모두 1위 가게 정보까지 저장", caches.every((c) => c.leader && c.leader.overview));
  check("[시드] 모든 호출이 기록되고 200 응답", seedCalls.every((l) => l.status === 200));
  before = await calls();
  const again = run();
  check("[시드] 다시 실행해도 호출이 늘지 않는다", again.status === 0 && (await calls()) - before === 0, again.stdout.trim().split("\n")[0]);
  const state = await prisma.appState.findUnique({ where: { key: "prefetch_last_run" } });
  check("[시드] 마지막 실행 기록이 남는다", !!state && state.value.trigger === "seed-script" && state.value.ok === true);

  // ════ 9. 시드 뒤 랜딩: 대표 업종마다 고르는 즉시 순위표 ════
  before = await calls();
  await page.goto(BASE + "/owner");
  await page.waitForLoadState("networkidle");
  const chips2 = await page.locator("#check-form button.rounded-full").allInnerTexts();
  check("[시드 뒤] 대표 업종 칩 8개가 정해 둔 순서대로", chips2.join("|") === SEED_CATEGORIES.join("|"), chips2.join(", "));
  check("[시드 뒤] 예시 순위표는 첫 번째 대표 업종(미용실)", /“미용실 추천해 줘”/.test(await text(page)));
  await page.click('button:text-is("카페 및 베이커리")');
  await page.waitForSelector("text=사장님 가게는 몇 위일까요?");
  body = await text(page);
  check("[시드 뒤] 카페를 고르면 상위 3곳 + 출처·기준 주차·전국 기준", ["가상커피", "모의카페", "테스트로스터스"].every((n) => body.includes(n)) && /출처: GenRank\.com · 기준 주차 2026-12-13 주 · 전국 기준 순위/.test(body));
  check("[시드 뒤] 예시 순위표가 실제 자료로 바뀐다", !/순위 자료를 준비하고 있어요/.test(body));
  check("[시드 뒤] 호출 0건", (await calls()) - before === 0);
  await shot(page, "cold-05-after-seed");

  // ════ 10. 대표 업종 목록이 바뀌면: 예전에 자동 지정한 업종은 빼고, 관리자가 고른 업종은 그대로 ════
  const flagged = async () => (await prisma.category.findMany({ where: { prefetch: true } })).map((t) => t.nameKo);
  await prisma.category.updateMany({ where: { nameKo: { in: ["네일 케어", "꽃집"] } }, data: { prefetch: true } });
  await prisma.category.updateMany({ where: { nameKo: { in: SEED_CATEGORIES } }, data: { prefetch: false } });
  await prisma.appState.update({ where: { key: "prefetch_seed" }, data: { value: { keywords: ["네일"], keys: { 네일: "products-beauty-nails" } } } });
  before = await calls();
  const changed = run();
  let now = await flagged();
  check("[목록 변경] 예전 목록으로 자동 지정한 업종(네일 케어)은 대상에서 빠진다", changed.status === 0 && !now.includes("네일 케어"), now.join(", "));
  check("[목록 변경] 관리자가 고른 업종(꽃집)은 그대로, 새 목록 8개는 다시 지정", now.includes("꽃집") && SEED_CATEGORIES.every((n) => now.includes(n)) && now.length === 9);
  check("[목록 변경] 새로 필요한 자료만 받는다 (꽃집 4건)", (await calls()) - before === 4, `호출 ${(await calls()) - before}건`);
  // 자동 지정 기록을 남기지 않던 이전 버전에서 넘어온 DB
  await prisma.appState.delete({ where: { key: "prefetch_seed" } });
  await prisma.appState.upsert({ where: { key: "prefetch_seeded" }, create: { key: "prefetch_seeded", value: true }, update: { value: true } });
  await prisma.category.updateMany({ where: { nameKo: { in: ["네일 케어", "음악학원"] } }, data: { prefetch: true } });
  await prisma.category.updateMany({ where: { nameKo: { in: ["네일샵", "식당"] } }, data: { prefetch: false } });
  before = await calls();
  const legacy = run();
  now = await flagged();
  check("[이전 버전 DB] 잘못 연결됐던 업종은 빠지고 새 목록 8개만 남는다", legacy.status === 0 && now.length === 8 && SEED_CATEGORIES.every((n) => now.includes(n)), now.join(", "));
  check("[이전 버전 DB] 이미 받은 자료는 다시 받지 않는다 (호출 0건)", (await calls()) - before === 0, `호출 ${(await calls()) - before}건`);

  await browser.close();
  await prisma.rateLimitLog.deleteMany({});
  await prisma.$disconnect();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 통과`);
  process.exit(failed.length ? 1 : 0);
})().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
