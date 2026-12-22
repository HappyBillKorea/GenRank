// 로컬 개발용 가짜 GenRank API (http://localhost:4010/api/v2). 실제 GenRank 데이터가 아니다.
// 문서(https://www.genrank.com/api/v2/docs.md)의 응답 모양만 흉내 낸다. 운영에서는 쓰지 않는다.
//   공기청정기: matrix 가 503 (API 오류 화면 확인용)   노트북: rankings 가 12초 늦음(느린 응답 확인용)
//   카시트: 순위가 비어 있음(빈 결과 확인용)
import http from "node:http";

const PORT = Number(process.env.MOCK_PORT || 4010);
const WEEK = "2026-12-20", PREV = "2026-12-13", FROM = "2026-11-29";
const MODELS = [
  ["openai/gpt-mock", "모의 AI 가"],
  ["google/gemini-mock", "모의 AI 나"],
  ["anthropic/claude-mock", "모의 AI 다"],
  ["perplexity/sonar-mock", "모의 AI 라"],
  ["naver/hcx-mock", "모의 AI 마"],
  ["microsoft/copilot-mock", "모의 AI 바"],
];
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const uuid = (s) => {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  const x = (n) => ((h * (n + 7)) >>> 0).toString(16).padStart(8, "0");
  return `${x(1)}-${x(2).slice(0, 4)}-4${x(3).slice(0, 3)}-a${x(4).slice(0, 3)}-${x(5)}${x(6).slice(0, 4)}`;
};

// 질문별로 어느 브랜드를 몇 곳의 AI가 꺼내는지(4주 중 몇 주) 정해 둔다. [브랜드, 언급하는 AI 수, 주당 세기(1~4)]
const CATS = {
  "products-electronics-earbuds-wireless": {
    name: "무선 이어폰",
    brands: ["애플", "삼성전자", "소니", "보스", "젠하이저", "QCY", "JBL", "앤커"],
    aliases: { 애플: ["apple", "에어팟"], 삼성전자: ["삼성", "갤럭시 버즈"], 소니: ["sony"], QCY: ["큐씨와이"] },
    prev: { 애플: 2, 삼성전자: 1, 소니: 3, 보스: 4, 젠하이저: 5, QCY: 9, JBL: 6, 앤커: null },
    questions: [
      ["wireless-earbuds-gift-parents", "부모님 선물용 무선 이어폰 추천", [["애플", 6, 4], ["삼성전자", 5, 3], ["소니", 2, 2], ["보스", 1, 1]]],
      ["wireless-earbuds-value", "가성비 좋은 무선 이어폰 추천", [["QCY", 1, 4], ["앤커", 4, 3], ["삼성전자", 3, 2], ["소니", 2, 1], ["JBL", 2, 2]]],
      ["wireless-earbuds-commute-call", "출퇴근 통화 품질 좋은 무선 이어폰", [["소니", 5, 3], ["애플", 4, 3], ["보스", 3, 2], ["삼성전자", 3, 2], ["젠하이저", 1, 1]]],
      ["wireless-earbuds-workout", "운동할 때 쓰기 좋은 무선 이어폰", [["JBL", 4, 3], ["보스", 3, 2], ["애플", 3, 2], ["앤커", 2, 2]]],
      ["wireless-earbuds-noise-cancel", "노이즈 캔슬링 잘 되는 무선 이어폰 추천", [["소니", 6, 4], ["보스", 6, 3], ["애플", 4, 2], ["젠하이저", 3, 2], ["삼성전자", 2, 1]]],
      ["wireless-earbuds-10man", "10만원대 무선 이어폰 추천", [["삼성전자", 5, 3], ["소니", 3, 2], ["QCY", 1, 2], ["앤커", 3, 2]]],
      ["wireless-earbuds-iphone", "아이폰이랑 잘 맞는 무선 이어폰", [["애플", 6, 4], ["보스", 2, 1], ["소니", 2, 1]]],
    ],
    extra: [["브리츠", [["wireless-earbuds-value", 1, 1]]]],
  },
  "products-baby-stroller": {
    name: "유모차",
    brands: ["부가부", "사이벡스", "잉글레시나", "다이치", "리안", "스토케", "줄즈"],
    aliases: { 사이벡스: ["cybex"], 부가부: ["bugaboo"], 스토케: ["stokke"] },
    prev: { 부가부: 1, 사이벡스: 3, 잉글레시나: 2, 다이치: 4, 리안: 7, 스토케: 5, 줄즈: 6 },
    questions: [
      ["stroller-newborn", "신생아 때부터 쓰기 좋은 유모차", [["부가부", 6, 3], ["스토케", 5, 3], ["사이벡스", 4, 2], ["잉글레시나", 3, 2]]],
      ["stroller-light-travel", "가볍고 접기 쉬운 여행용 휴대 유모차", [["사이벡스", 5, 3], ["다이치", 4, 3], ["리안", 2, 2], ["줄즈", 2, 2]]],
      ["stroller-value", "가성비 좋은 유모차 추천", [["다이치", 5, 3], ["리안", 1, 4], ["잉글레시나", 2, 2]]],
      ["stroller-gift", "출산 선물로 좋은 유모차", [["부가부", 5, 3], ["스토케", 4, 2], ["사이벡스", 2, 1]]],
      ["stroller-twin", "쌍둥이 유모차 추천", [["줄즈", 2, 2], ["잉글레시나", 1, 2]]],
    ],
    extra: [],
  },
  "products-home-robot-vacuum": {
    name: "로봇청소기",
    brands: ["로보락", "삼성전자", "LG전자", "드리미", "에코백스", "샤오미"],
    aliases: { 로보락: ["roborock"] },
    prev: { 로보락: 1, 삼성전자: 2, LG전자: 3, 드리미: 5, 에코백스: 4, 샤오미: 6 },
    questions: [
      ["robot-vacuum-pet", "반려동물 털 잘 빨아들이는 로봇청소기", [["로보락", 6, 4], ["드리미", 4, 3], ["삼성전자", 3, 2]]],
      ["robot-vacuum-value", "가성비 로봇청소기 추천", [["샤오미", 2, 3], ["드리미", 3, 2], ["에코백스", 2, 2]]],
      ["robot-vacuum-parents", "부모님 댁에 드리기 좋은 쉬운 로봇청소기", [["삼성전자", 5, 3], ["LG전자", 5, 3], ["로보락", 2, 1]]],
    ],
    extra: [],
  },
  "products-health-massage-chair": { name: "안마의자", brands: ["바디프랜드", "세라젬", "코지마", "휴테크"], aliases: {}, prev: { 바디프랜드: 1, 세라젬: 2, 코지마: 4, 휴테크: 3 },
    questions: [["massage-chair-parents", "부모님 선물용 안마의자 추천", [["바디프랜드", 6, 4], ["세라젬", 4, 2], ["코지마", 2, 2]]], ["massage-chair-small", "좁은 집에 맞는 소형 안마의자", [["코지마", 3, 3], ["휴테크", 1, 2]]]], extra: [] },
  "products-baby-carseat": { name: "카시트", brands: [], aliases: {}, prev: {}, questions: [], extra: [] },
  "products-home-air-purifier": { name: "공기청정기", brands: ["코웨이", "삼성전자", "LG전자"], aliases: {}, prev: { 코웨이: 1, 삼성전자: 2, LG전자: 3 },
    questions: [["air-purifier-baby", "아기 방 공기청정기 추천", [["코웨이", 5, 3], ["LG전자", 4, 2]]]], extra: [] },
  "products-electronics-laptop": { name: "노트북", brands: ["애플", "LG전자", "삼성전자", "레노버"], aliases: {}, prev: { 애플: 1, LG전자: 2, 삼성전자: 3, 레노버: 4 },
    questions: [["laptop-student", "대학생 노트북 추천", [["LG전자", 5, 3], ["애플", 4, 3], ["삼성전자", 4, 2]]]], extra: [] },
};

// 질문 × 브랜드 × AI → 4주 언급 수
function cellsOf(key) {
  const cat = CATS[key];
  const out = {}; // q -> brand -> model -> mentions
  seed = 11 + key.length;
  for (const [slug, , picks] of cat.questions) {
    out[slug] = {};
    for (const [brand, nModels, strength] of picks) {
      const start = Math.floor(rnd() * MODELS.length);
      out[slug][brand] = {};
      for (let i = 0; i < nModels; i++) out[slug][brand][MODELS[(start + i) % MODELS.length][0]] = Math.max(1, Math.min(4, strength - (i > 2 && rnd() > 0.6 ? 1 : 0)));
    }
  }
  for (const [brand, picks] of cat.extra) for (const [slug, n, s] of picks) {
    out[slug][brand] = {};
    for (let i = 0; i < n; i++) out[slug][brand][MODELS[(i + 2) % MODELS.length][0]] = s;
  }
  return out;
}
const TRIALS_PER_Q = 4; // 4주 × 주 1번
const ent = (key, name) => ({ id: uuid(`${key}:${name}`), slug: name, name });

function ranked(key) {
  const cat = CATS[key];
  const cells = cellsOf(key);
  const score = (b) => Object.values(cells).reduce((t, q) => t + Object.values(q[b] ?? {}).reduce((x, y) => x + y, 0), 0);
  return cat.brands.map((b) => ({ ...ent(key, b), score: score(b) })).sort((a, b) => b.score - a.score).map((r, i) => ({ ...r, rank: i + 1, previous_rank: cat.prev[r.name] ?? null }));
}

function route(path, q) {
  const meta = { week_start: WEEK, generated_at: new Date().toISOString(), methodology_version: "4.2.0", note: "MOCK" };
  if (path === "/runs") return { meta, runs: [{ id: "r1", week_start: WEEK, scope: "national", language: "ko", status: "completed", completed_at: "2026-12-21T03:00:00.000Z" }, { id: "r0", week_start: PREV, scope: "national", language: "ko", status: "completed", completed_at: "2026-12-14T03:00:00.000Z" }] };
  if (path === "/categories")
    return { meta, total: 9, categories: [
      { key: "products", name_ko: "제품", level: 0, parent_key: null, questions: 0, brands: 0 },
      ...Object.entries(CATS).map(([key, c]) => ({ key, name_ko: c.name, level: 2, parent_key: key.split("-").slice(0, 2).join("-"), questions: c.questions.length, brands: c.brands.length || 3 })),
      { key: "services-health-dental", name_ko: "치과", level: 2, parent_key: "services-health", questions: 4, brands: 30 },
    ] };
  let m = path.match(/^\/categories\/([^/]+)\/(rankings|matrix|questions)$/);
  if (m) {
    const [, key, what] = m;
    const cat = CATS[key];
    if (!cat) return { status: 404, body: { error: "Unknown category", code: "NOT_FOUND" } };
    const category = { key, name_ko: cat.name, name_en: key, name_ja: null, level: 2, geo_mode: "country" };
    if (what === "rankings") {
      const rows = ranked(key);
      return { delay: key.endsWith("laptop") ? 12000 : 0, body: { meta, category, week_start: WEEK, previous_week: PREV, methodology_version: "4.2.0", total: rows.length, offset: 0, rankings: rows.slice(0, Number(q.get("limit") || 50)).map(({ id, slug, name, rank, score, previous_rank }) => ({ id, slug, name, rank, score, previous_rank })) } };
    }
    if (what === "matrix") {
      if (key.endsWith("air-purifier")) return { status: 503, body: { error: "The index did not answer in time", code: "UNAVAILABLE" }, headers: { "Retry-After": "30" } };
      const cells = cellsOf(key);
      const trials = cat.questions.length * TRIALS_PER_Q;
      const rows = ranked(key).slice(0, Number(q.get("limit") || 15)).map((r) => {
        const cs = MODELS.map(([id]) => ({ model_id: id, trials, mentions: Object.values(cells).reduce((t, qq) => t + (qq[r.name]?.[id] ?? 0), 0) }));
        return { id: r.id, slug: r.slug, name: r.name, rank: r.rank, pinned: false, cells: cs, total: { trials: trials * MODELS.length, mentions: cs.reduce((t, c) => t + c.mentions, 0) } };
      });
      return { meta, category, window: { from_week: FROM, to_week: WEEK }, surfaces: MODELS.map(([id, name]) => ({ model_id: id, name, role: "scored", weight: 1 / 6 })), rows };
    }
    return { meta, category: { ...category, priority: "normal", t: "product" }, total: cat.questions.length, questions: cat.questions.map(([slug, text], i) => ({ id: `q-${slug}`, slug, text, intent: "best", topic: slug.split("-").slice(-1)[0], region_id: null, status: "active", retired_at: null, replaced_by: null, rank: { score: 100 - i, search_component: 1, estimate_component: 1, basis: "combined", computed_at: WEEK }, signals: null, estimates: [], first_measured_week: "2026-09-06", weeks_measured: 16, gate: { published: true, entities: 5, models_agreeing: 3, weeks: 4 } })) };
  }
  m = path.match(/^\/questions\/([^/]+)\/results$/);
  if (m) {
    const slug = decodeURIComponent(m[1]);
    for (const [key, cat] of Object.entries(CATS)) {
      const qq = cat.questions.find(([s]) => s === slug);
      if (!qq) continue;
      const cells = cellsOf(key)[slug];
      const list = [];
      for (const [brand, byModel] of Object.entries(cells)) for (const [model_id, mentions] of Object.entries(byModel)) list.push({ entity_id: uuid(`${key}:${brand}`), model_id, trials: TRIALS_PER_Q, mentions, mean_rank: 1 + Math.round(rnd() * 30) / 10, cited: null });
      return { meta, question: { id: `q-${slug}`, slug, text: qq[1], status: "active", replaced_by: null, region_id: null, intent: "best", topic: "x", categories: [key] }, week_start: WEEK, methodology_version: "4.2.0",
        models: MODELS.map(([model_id, name]) => ({ model_id, name, provider: "mock", weight: 1 / 6, web_search: true, collection: "api" })),
        responses: MODELS.map(([model_id]) => ({ model_id, measured_at: "2026-12-20T05:00:00Z", week_start: WEEK, route: "direct", search_location: null, response_text: "모의 답변 ".repeat(200), entities: [], citations: [], status: "ok" })),
        cells_4w: { from_week: FROM, to_week: WEEK, cells: list }, entities: Object.keys(cells).map((b) => ent(key, b)) };
    }
    return { status: 404, body: { error: "Unknown question", code: "NOT_FOUND" } };
  }
  if (path === "/entities/search") {
    const term = (q.get("q") || "").replace(/\s+/g, "").toLowerCase();
    const out = [];
    for (const [key, cat] of Object.entries(CATS)) for (const b of [...cat.brands, ...cat.extra.map((x) => x[0])]) {
      const names = [b, ...(cat.aliases[b] ?? [])].map((x) => x.replace(/\s+/g, "").toLowerCase());
      const kind = names[0] === term ? "exact" : names.includes(term) ? "alias" : names.some((n) => n.includes(term) && term.length >= 2) ? "name" : null;
      if (kind && !out.some((o) => o.name === b && o.categories[0].key === key)) out.push({ ...ent(key, b), type: "brand", aliases: cat.aliases[b] ?? [], categories: [{ key, name_ko: cat.name }], match: { kind, score: kind === "exact" ? 1 : 0.8 } });
    }
    return { meta, entities: out.slice(0, Number(q.get("limit") || 5)) };
  }
  m = path.match(/^\/entities\/([^/]+)$/);
  if (m) {
    const id = decodeURIComponent(m[1]);
    for (const [key, cat] of Object.entries(CATS)) for (const b of [...cat.brands, ...cat.extra.map((x) => x[0])]) {
      const e = ent(key, b);
      if (e.id !== id && e.slug !== id) continue;
      const cells = cellsOf(key);
      const questions = cat.questions.map(([slug, text]) => {
        const by = cells[slug][b] ?? {};
        const models = MODELS.map(([model_id]) => ({ model_id, trials: TRIALS_PER_Q, mentions: by[model_id] ?? 0, mean_rank: by[model_id] ? 1.5 + (b.length % 3) : null, cited: null }));
        const mentions = models.reduce((t, x) => t + x.mentions, 0);
        return { slug, text, status: "active", from_week: FROM, to_week: WEEK, inclusion_rate_4w: mentions / (TRIALS_PER_Q * MODELS.length), mean_rank: mentions ? 2.1 : null, models };
      }).filter((x) => x.models.some((y) => y.mentions > 0));
      return { meta, entity: { ...e, type: "brand", aliases: cat.aliases[b] ?? [], website: null, region_id: null, parent_entity_id: null, categories: [{ key, name_ko: cat.name, level: 2 }], description: null, region: null, parent: null, score_summary: null, site: null }, questions, peers: [] };
    }
    return { status: 404, body: { error: "Unknown entity", code: "NOT_FOUND" } };
  }
  return { status: 404, body: { error: "Unknown route", code: "NOT_FOUND" } };
}

let day = 0;
http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const send = (status, body, extra = {}) => {
      day += 1;
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "X-RateLimit-Limit": "30", "X-RateLimit-Remaining": "29", "X-Quota-Limit": "1000", "X-Quota-Remaining": String(1000 - day), "X-Quota-Month-Limit": "10000", "X-Quota-Month-Remaining": String(10000 - day), ...extra });
      res.end(JSON.stringify(body));
    };
    // 모의 상품 페이지: 첫 화면에 http://localhost:4010/shop/earbuds 를 넣어 본다(PRODUCT_LINK_DEV_HOST=localhost:4010).
    if (url.pathname === "/shop/earbuds") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      const ld = { "@type": "Product", name: "소니 WF-1000XM5 노이즈캔슬링 무선 이어폰", brand: { name: "SONY" }, offers: { price: "359000", priceCurrency: "KRW" } };
      return res.end(`<title>모의 상점</title><script type="application/ld+json">${JSON.stringify(ld)}</script>`);
    }
    // 서버가 열면 403, 브라우저로 열면 상품이 보이는 상점(북마크 버튼 확인용). JSON-LD 가 없고 가격은 화면에만 있다.
    if (url.pathname === "/shop/blocked") {
      if (/PurchaseRegretCheck/.test(req.headers["user-agent"] || "")) return void res.writeHead(403).end();
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(`<title>QCY T13 가성비 무선 이어폰 - 모의상점</title><h1>QCY T13</h1><del style="font-size:40px">99,000원</del><p><span style="font-size:30px">29,900</span>원</p><p style="font-size:14px">배송비 3,000원</p>`);
    }
    if (!/^Bearer \S+/.test(req.headers.authorization || "")) return send(401, { error: "Missing key", code: "UNAUTHORIZED" });
    if (!url.searchParams.get("language")) return send(400, { error: "language is required", code: "BAD_REQUEST" });
    const path = url.pathname.replace(/^\/api\/v2/, "");
    const r = route(path, url.searchParams);
    const out = r && "status" in r ? r : r && "body" in r ? { status: 200, ...r } : { status: 200, body: r };
    console.log(`${out.status} ${path}${url.search}`);
    setTimeout(() => send(out.status, out.body, out.headers), out.delay ?? 30);
  })
  .listen(PORT, () => console.log(`mock GenRank API on http://localhost:${PORT}/api/v2`));
