// 로컬 개발·E2E 테스트용 모의 서버. 실제 GenRank/Claude 를 호출하지 않고 화면을 확인할 때 쓴다.
//   node scripts/mock-genrank.mjs            (기본 포트 4010)
//   GENRANK_BASE_URL=http://localhost:4010/api/v2  ANTHROPIC_BASE_URL=http://localhost:4010
// 응답 형태는 GenRank API v2 문서(https://www.genrank.com/api/v2/docs.md)의 필드 정의를 따른다. 수치와 상호는 모두 가짜다.
import http from "node:http";

const PORT = Number(process.env.MOCK_PORT || 4010);
const WEEK = "2026-12-13";
const meta = { methodology_version: "7.1", generated_at: new Date().toISOString() };

// 카테고리 이름·구성은 실제 GenRank 목록을 본떴다: "음식점"·"학원"이라는 통합 카테고리는 없고,
// "네일"·"카페"는 다른 분류(화장품 "네일 케어", "스터디카페 및 독서실")에도 걸린다.
const cats = [
  ["services", "서비스", 0, null],
  ["services-beauty", "뷰티 및 미용 서비스", 1, "services"],
  ["services-beauty-hair", "미용실", 2, "services-beauty"],
  ["services-beauty-nails", "네일샵", 2, "services-beauty"],
  ["services-health-dental", "치과", 2, "services"],
  ["services-fitness-gyms", "헬스장", 2, "services"],
  ["services-flower", "꽃집", 2, "services"],
  ["places-dining", "식당", 1, "services"],
  ["places-cafes", "카페 및 베이커리", 1, "services"],
  ["places-study-cafes", "스터디카페 및 독서실", 1, "services"],
  ["services-education", "교육 서비스", 1, "services"],
  ["services-education-english", "영어학원", 2, "services-education"],
  ["services-education-math", "수학학원", 2, "services-education"],
  ["services-education-music", "음악학원", 2, "services-education"],
  ["products-beauty", "뷰티 및 퍼스널케어", 0, null],
  ["products-beauty-nails", "네일 케어", 1, "products-beauty"],
];
const brandNames = {
  "services-beauty-hair": ["가상헤어 본점", "모의살롱", "테스트커트", "샘플헤어", "예시미용실"],
  "services-beauty-nails": ["가상네일", "모의네일바", "테스트네일"],
  "services-health-dental": ["가상치과의원", "모의치과", "테스트치과"],
  "services-fitness-gyms": ["가상짐", "모의피트니스", "테스트헬스"],
  "services-flower": ["가상플라워", "모의꽃집", "테스트화원"],
  "places-dining": ["가상식당", "모의한식", "테스트분식"],
  "places-cafes": ["가상커피", "모의카페", "테스트로스터스"],
  "places-study-cafes": ["가상스터디카페", "모의독서실", "테스트스터디", "샘플독서실", "예시스터디"],
  "services-education-english": ["가상영어", "모의어학원", "테스트영어"],
  "services-education-math": ["가상수학", "모의수학", "테스트수학"],
  "services-education-music": ["가상피아노", "모의음악", "테스트뮤직", "샘플피아노", "예시음악"],
  "products-beauty-nails": ["가상매니큐어", "모의네일팁", "테스트젤네일", "샘플네일", "예시네일", "보기네일"],
};
const leadersOf = (key) => (brandNames[key] || []).slice(0, 3).map((name, i) => ({ id: `ent_${key}_${i + 1}`, slug: `${key}-${i + 1}`, name, score: 100 - i * 12.5 }));
const catObj = ([key, name_ko, level, parent_key]) => ({
  key, name_ko, name_en: key, level, geo_mode: "city", parent_key,
  questions: 12, regional_questions: 4, brands: (brandNames[key] || []).length, leaders: leadersOf(key),
});
const catRef = (key) => {
  const c = cats.find((x) => x[0] === key);
  return { key, name_ko: c[1], name_en: key, level: c[2], geo_mode: "city" };
};

const stats = { total: 0, byPath: {} };
let mode = "ok"; // ok | 429

const shopHtml = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>별빛미용실 - 망원동 동네 미용실</title>
<meta name="description" content="망원동 골목의 1인 미용실 별빛미용실입니다."></head><body>
<nav><a href="/">홈</a></nav>
<main><h1>별빛미용실</h1>
<p>별빛미용실은 망원동 골목에서 10년째 운영 중인 1인 예약제 미용실입니다. 한 번에 한 분만 시술합니다.</p>
<h2>메뉴</h2><ul><li>여성 커트 25,000원</li><li>남성 커트 18,000원</li><li>뿌리 염색 50,000원</li><li>셋팅펌 (가격 상담)</li></ul>
<h2>영업시간</h2><p>화~토 10:00 - 19:00 / 일·월 휴무</p>
<h2>오시는 길</h2><p>서울 마포구 망원로 00길 12, 1층</p><p>전화 02-000-1234</p>
<p>주차는 불가하며 망원역 2번 출구에서 도보 5분입니다.</p></main>
<script>console.log("ignored")</script></body></html>`;

function json(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;

  // ── 테스트 제어 ──
  if (p === "/__stats") return json(res, 200, stats);
  if (p === "/__reset") { stats.total = 0; stats.byPath = {}; return json(res, 200, { ok: true }); }
  if (p === "/__mode") { mode = url.searchParams.get("m") || "ok"; return json(res, 200, { mode }); }

  // ── 모의 업체 홈페이지 (링크 추출 테스트용) ──
  if (p === "/robots.txt") { res.writeHead(200, { "content-type": "text/plain" }); return res.end("User-agent: *\nDisallow: /private/\n"); }
  if (p === "/shop") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(shopHtml); }
  if (p === "/private/page") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(shopHtml); }
  if (p === "/login-wall") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(`<html><body><form><input type="text" name="id"><input type="password" name="pw"></form></body></html>`); }
  if (p === "/file.pdf") { res.writeHead(200, { "content-type": "application/pdf" }); return res.end("%PDF-1.4"); }

  // ── 모의 Claude Messages API ──
  if (p === "/v1/messages" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const reqJson = JSON.parse(body);
    const userText = JSON.stringify(reqJson.messages);
    const firstId = /id=([^ |\\]+)/.exec(userText)?.[1] || "q1";
    // 일부러 원문에 없는 메뉴·가격·전화번호를 섞어, 서버의 2차 검증이 걸러내는지 확인한다.
    const out = {
      tagline: "망원동 골목의 1인 예약제 미용실",
      intro: "별빛미용실은 망원동 골목에서 10년째 운영 중인 1인 예약제 미용실입니다. 한 번에 한 분만 시술합니다.",
      services: [
        { name: "여성 커트", description: "", price: "25,000원" },
        { name: "남성 커트", description: "", price: "18,000원" },
        { name: "뿌리 염색", description: "", price: "50,000원" },
        { name: "셋팅펌", description: "가격 상담", price: "99,000원" },
        { name: "두피 스케일링", description: "원문에 없는 메뉴", price: "70,000원" },
      ],
      hours: "화~토 10:00 - 19:00 / 일·월 휴무",
      address: "서울 마포구 망원로 00길 12, 1층",
      phone: "02-999-9999",
      faqs: [
        { question_id: firstId, question: "아무 질문", answer: "화~토 10:00 - 19:00에 영업하며, 예약제로 운영합니다." },
        { question_id: "not-in-list", question: "목록에 없는 질문", answer: "버려져야 함" },
      ],
    };
    return json(res, 200, {
      id: "msg_mock", type: "message", role: "assistant", model: reqJson.model,
      content: [{ type: "text", text: JSON.stringify(out) }],
      stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 },
    });
  }

  // ── 모의 GenRank API v2 ──
  if (!p.startsWith("/api/v2/")) return json(res, 404, { error: "not found", code: "NOT_FOUND" });
  stats.total++;
  const route = p.slice("/api/v2".length);
  stats.byPath[route] = (stats.byPath[route] || 0) + 1;
  if (!/^Bearer grk_/.test(req.headers.authorization || "")) return json(res, 401, { error: "no key", code: "UNAUTHORIZED" });
  if (url.searchParams.get("language") !== "ko") return json(res, 400, { error: "language is required", code: "VALIDATION_ERROR" });
  if (mode === "429") return json(res, 429, { error: "quota", code: "QUOTA_EXCEEDED" }, { "retry-after": "3600" });

  if (route === "/categories") {
    const q = url.searchParams.get("q");
    let list = cats.map(catObj);
    if (q) list = list.filter((c) => c.name_ko.includes(q) || c.key.includes(q)).map((c) => ({ ...c, match: { kind: c.name_ko === q ? "exact" : "name", score: 1 } }));
    return json(res, 200, { meta, total: list.length, categories: list });
  }
  if (route === "/regions") {
    return json(res, 200, {
      meta,
      regions: [
        { id: "reg_seoul", slug: "seoul", level: "sido", parent_id: null, name_ko: "서울", name_en: "Seoul", aliases: [], leaves: [] },
        { id: "reg_seoul_mapo", slug: "seoul-mapo", level: "sigungu", parent_id: "reg_seoul", name_ko: "마포구", name_en: "Mapo", aliases: [], leaves: [{ key: "services-beauty-hair", published: true, weeks_measured: 5 }] },
        { id: "reg_busan", slug: "busan", level: "sido", parent_id: null, name_ko: "부산", name_en: "Busan", aliases: [], leaves: [] },
      ],
    });
  }
  let m;
  if ((m = /^\/categories\/([^/]+)\/(rankings|questions|citations)$/.exec(route))) {
    const key = decodeURIComponent(m[1]);
    if (!cats.some((c) => c[0] === key)) return json(res, 404, { error: "no such category", code: "NOT_FOUND" });
    const category = catRef(key);
    if (m[2] === "rankings") {
      const rankings = (brandNames[key] || []).map((name, i) => ({ id: `ent_${key}_${i + 1}`, slug: `${key}-${i + 1}`, name, rank: i + 1, score: 100 - i * 12.5, previous_rank: i === 1 ? null : i + 1 }));
      return json(res, 200, { meta, category, week_start: WEEK, previous_week: "2026-12-06", methodology_version: "7.1", total: rankings.length, offset: 0, rankings });
    }
    if (m[2] === "questions") {
      const texts = ["추천", "잘하는 곳 알려줘", "가격 괜찮은 곳", "예약 쉬운 곳", "주차 되는 곳", "처음 가기 좋은 곳", "후기 좋은 곳"];
      const questions = texts.map((t, i) => ({
        id: `q_${key}_${i + 1}`, slug: `${key}-q${i + 1}`, text: `${category.name_ko} ${t}`, intent: i === 2 ? "compare" : "best", topic: null, region_id: null,
        status: i === 6 ? "retired" : "active", retired_at: null, replaced_by: null,
        rank: { score: 50 + i * 5, search_component: 1, estimate_component: 1, basis: "combined", computed_at: meta.generated_at },
        signals: { naver_pc: 1, naver_mobile: 1, google: 1, fetched_at: meta.generated_at }, estimates: [],
        first_measured_week: WEEK, weeks_measured: 4, gate: { published: true, entities: 3, models_agreeing: 2, weeks: 4 },
      }));
      return json(res, 200, { meta, category: { ...category, priority: "a", t: "x" }, questions, total: questions.length });
    }
    const bm = (r1, r2) => [
      { model_id: "mock/model-a", responses: r1, questions: 5, answers: 40 },
      { model_id: "mock/model-b", responses: r2, questions: 5, answers: 40 },
    ];
    return json(res, 200, {
      meta, category, week_start: WEEK, weeks: [WEEK],
      answers: [{ model_id: "mock/model-a", asked: 48, answers: 40, cited_answers: 30 }, { model_id: "mock/model-b", asked: 48, answers: 40, cited_answers: 28 }],
      types: [
        { type: "directory", by_model: bm(22, 18) }, { type: "portal", by_model: bm(12, 9) }, { type: "social", by_model: bm(4, 6) },
        { type: "other", by_model: bm(8, 5) }, { type: "media", by_model: bm(0, 0) },
      ],
      domains: [
        { domain: "place.example-map.test", type: "directory", responses: 31, questions: 9, models: 2, by_model: bm(17, 14), urls: [] },
        { domain: "blog.example-portal.test", type: "portal", responses: 17, questions: 7, models: 2, by_model: bm(10, 7), urls: [] },
        { domain: "example-sns.test", type: "social", responses: 9, questions: 4, models: 2, by_model: bm(4, 5), urls: [] },
      ],
    });
  }
  if (route === "/entities/search") {
    const q = (url.searchParams.get("q") || "").replace(/\s+/g, "");
    if (q.length < 2) return json(res, 400, { error: "q or domain is required", code: "VALIDATION_ERROR" });
    const all = Object.entries(brandNames).flatMap(([key, names]) => names.map((name, i) => ({ key, name, id: `ent_${key}_${i + 1}`, slug: `${key}-${i + 1}` })));
    // 순위 목록에는 없지만 이름은 등록돼 있는 가게 (단골집 조회의 "이름은 아는 집" 확인용)
    all.push({ key: "services-beauty-hair", name: "골목미용실", id: "ent_extra_1", slug: "extra-1" });
    const hits = all.filter((e) => e.name.replace(/\s+/g, "").includes(q));
    const entities = hits.map((e) => ({
      id: e.id, slug: e.slug, name: e.name, type: "business", aliases: [], website: null, region_id: null, parent_entity_id: null,
      categories: [catRef(e.key)], score_summary: { inclusion_rate_4w: 0.25, trials_4w: 96, mentions_4w: 24, questions: 6 },
      match: { kind: e.name.replace(/\s+/g, "") === q ? "exact" : "name", score: 1 },
    }));
    // 이름이 전혀 다른 "의미 유사" 결과: 내 가게로 오인하면 안 된다.
    if (entities.length === 0) entities.push({
      id: "ent_semantic", slug: "semantic", name: "전혀다른가게", type: "business", aliases: [], website: null, region_id: null, parent_entity_id: null,
      categories: [catRef("services-beauty-hair")], score_summary: { inclusion_rate_4w: 0.5, trials_4w: 96, mentions_4w: 48, questions: 8 }, match: { kind: "semantic", score: 0.4 },
    });
    return json(res, 200, { meta, entities });
  }
  if ((m = /^\/entities\/([^/]+)\/overview$/.exec(route))) {
    const id = decodeURIComponent(m[1]);
    const mm = /^ent_(.+)_(\d+)$/.exec(id);
    if (!mm || !brandNames[mm[1]]) return json(res, 404, { error: "no such entity", code: "NOT_FOUND" });
    const key = mm[1], rank = Number(mm[2]);
    // 1위 가게만 홈페이지·참고 사이트가 알려져 있고, 나머지는 비어 있다("확인 안 됨"·"찾지 못함" 표시 확인용).
    const first = rank === 1;
    const summary = first ? { inclusion_rate_4w: 0.71, trials_4w: 96, mentions_4w: 68, questions: 9 } : { inclusion_rate_4w: 0.25, trials_4w: 96, mentions_4w: 24, questions: 6 };
    const sources = first
      ? ["place.example-map.test", "blog.example-portal.test", "example-sns.test", `www.example-${rank}.test`].map((domain, i) => ({ domain, type: ["directory", "portal", "social", "other"][i], answers: 20 - i * 4, questions: 6 - i, surfaces: 2 }))
      : [];
    return json(res, 200, {
      meta,
      entity: { id, slug: id, name: brandNames[key][rank - 1], type: "business", aliases: [], website: first ? `https://www.example-${key}.test` : null, region_id: null, parent_entity_id: null, categories: [catRef(key)], description: null, region: null, parent: null, score_summary: summary },
      categories: [{ ...catRef(key), rank, total: brandNames[key].length, score: 100 - (rank - 1) * 12.5, mentions_4w: summary.mentions_4w, questions: summary.questions }],
      questions: [{ slug: `${key}-q1`, text: `${catRef(key).name_ko} 추천`, status: "active", from_week: WEEK, to_week: WEEK, inclusion_rate_4w: 0.4, mean_rank: 2.1, models: [] }],
      co_mentions: [], sources,
      regions: key === "services-beauty-hair" ? [{ region_id: "reg_seoul_mapo", region_slug: "seoul-mapo", category_key: key, question_id: "rq1", rank: 2, score: 40, week_start: WEEK }] : [],
      trend: [], runs: [], partial: [],
    });
  }
  return json(res, 404, { error: "not found", code: "NOT_FOUND" });
});
server.listen(PORT, () => console.log(`mock GenRank/Claude server on :${PORT}`));
