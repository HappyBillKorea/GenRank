import "server-only";
import { z } from "zod";
import type { CatalogEntry } from "@/lib/catalog";
import { cachedGet, latestRun, type Cached, type LatestRun } from "@/lib/genrank/cache";
import type { Bucket } from "@/lib/genrank/budget";
import {
  CategoryQuestionsResponse,
  EntityDetailResponse,
  EntitySearchResponse,
  MatrixResponse,
  QuestionResultsResponse,
  RankingsResponse,
} from "@/lib/genrank/schemas";
import { normName } from "@/lib/sim/conditions";
import { countsFromEntity, entityQuestions, keepQuestionResult, rowCounts, surfacesOf, toQuestionResult } from "@/lib/sim/normalize";
import type { Bundle, Candidate, QuestionResult, Surface } from "@/lib/sim/types";

// 제품군 하나의 시뮬레이션 자료를 GenRank 응답으로 만든다.
// 제품군 단위 응답(주 1회 저장해 두고 쓴다. 후보 수와 상관없이 제품군마다 3건):
//   GET /categories/{key}/rankings?limit=50   후보, rank, previous_rank, 측정 주(week_start), total
//   GET /categories/{key}/matrix?limit=50     AI 서비스(surfaces)와 후보별 AI 언급 수(cells.mentions / cells.trials, total)
//   GET /categories/{key}/questions?limit=200 이 제품군의 실제 질문 문장(사용자가 목적에 가까운 질문을 고른다)
// 사용자가 고른 질문 하나(질문마다 주 1회 1건, 그 질문의 모든 브랜드 기록이 한 번에 온다):
//   GET /questions/{slug}/results             cells_4w.cells (entity_id, model_id, mentions, trials, mean_rank)
// 후보를 특정했을 때만(사용자가 이름을 넣은 후보, 후회 장면을 보려고 고른 후보):
//   GET /entities/search?q=                   입력한 이름을 GenRank 브랜드로 찾기(순위 목록에 없는 이름일 때만)
//   GET /entities/{id}                        그 후보의 질문별 inclusion_rate_4w, mean_rank, models
// 응답에 없는 값은 만들지 않는다. 받지 못한 부분은 null 로 두고 problems 에 이유를 적는다.

export const POOL_SIZE = 5;
const MATCH_OK = new Set(["exact", "name", "alias", "sound"]);

type Opts = { allowFetch: boolean; bucket: Bucket; run: LatestRun | null };
type Rankings = z.infer<typeof RankingsResponse>;
type Matrix = z.infer<typeof MatrixResponse>;
export type BundleInput = { cands: string[]; question: string | null; pick: string | null };

export type BundleResult =
  | { kind: "ok"; bundle: Bundle }
  | { kind: "empty"; reason: string; weekStart: string | null }
  | { kind: "missing"; reason: string };

const parse = <T,>(schema: z.ZodType<T>, r: Cached): T | null => (r.kind === "ok" ? (schema.safeParse(r.body).data ?? null) : null);

export async function categoryParts(key: string, o: Opts) {
  const rk = await cachedGet(`/categories/${key}/rankings`, { limit: "50" }, { ...o, purpose: "rankings" });
  if (rk.kind !== "ok") return { rk, mx: null, qs: null } as const;
  const mx = await cachedGet(`/categories/${key}/matrix`, { limit: "50" }, { ...o, purpose: "matrix" });
  const qs = await cachedGet(`/categories/${key}/questions`, { limit: "200" }, { ...o, purpose: "questions" });
  return { rk, mx, qs } as const;
}

export const activeQuestions = (r: Cached | null) =>
  (r ? (parse(CategoryQuestionsResponse, r)?.questions ?? null) : null)?.filter((q) => (q.status ?? "active") === "active").map((q) => ({ slug: q.slug, text: q.text })) ?? null;

/** 고른 질문의 결과(그 질문의 모든 브랜드 기록) */
export async function questionResult(slug: string, o: Opts): Promise<{ r: Cached; result: QuestionResult | null }> {
  const r = await cachedGet(`/questions/${encodeURIComponent(slug)}/results`, {}, { ...o, purpose: "question", keep: keepQuestionResult });
  const p = parse(QuestionResultsResponse, r);
  return { r, result: p ? toQuestionResult(p) : null };
}

/** 후보 하나의 질문별 기록 */
export async function entityDetail(id: string, o: Opts): Promise<{ r: Cached; d: z.infer<typeof EntityDetailResponse> | null }> {
  const r = await cachedGet(`/entities/${encodeURIComponent(id)}`, {}, { ...o, purpose: "entity" });
  return { r, d: parse(EntityDetailResponse, r) };
}

function fromRow(row: Rankings["rankings"][number], matrix: Matrix | null, surfaces: Surface[]): Candidate {
  const counts = rowCounts(matrix, row.id, surfaces);
  return {
    key: row.id,
    id: row.id,
    slug: row.slug ?? null,
    name: row.name,
    origin: "ranking",
    query: null,
    measured: true,
    rank: row.rank,
    previousRank: row.previous_rank ?? null,
    inRanking: true,
    ai: counts?.ai ?? null,
    total: counts?.total ?? null,
    aiSource: counts ? "matrix" : null,
    detail: null,
  };
}

/** 한 번의 조립. allowFetch 가 false 면 저장본만 쓴다. */
async function assemble(entry: CatalogEntry, input: BundleInput, o: Opts): Promise<BundleResult> {
  const { rk, mx, qs } = await categoryParts(entry.key, o);
  if (rk.kind === "missing") return { kind: "missing", reason: rk.error };
  if (rk.kind === "not_found") return { kind: "empty", reason: "아직 측정 데이터가 없어요. GenRank에 이 제품군 순위가 없어요.", weekStart: null };
  const rankings = parse(RankingsResponse, rk);
  if (!rankings || rankings.rankings.length === 0)
    return { kind: "empty", reason: "아직 측정 데이터가 없어요. 이 제품군은 이번 주 순위가 비어 있어요.", weekStart: rankings?.week_start ?? null };

  const matrix = mx ? parse(MatrixResponse, mx) : null;
  const questions = activeQuestions(qs);
  const catSlugs = new Set((questions ?? []).map((q) => q.slug));
  const surfaces = surfacesOf(matrix);
  const problems: string[] = [];
  const stale = [rk, mx, qs].some((r) => r?.kind === "ok" && r.stale);
  if (!matrix) problems.push(`AI별 추천 수를 받지 못했어요(${mx?.kind === "missing" ? mx.error : "응답 없음"}).`);
  if (!questions) problems.push(`이 제품군의 질문 목록을 받지 못했어요(${qs?.kind === "missing" ? qs.error : "응답 없음"}).`);

  // 1) 이번 주 순위 상위 후보 (제품군 단위 응답만 쓴다)
  const ranked = rankings.rankings.slice().sort((a, b) => a.rank - b.rank);
  const candidates: Candidate[] = ranked.slice(0, POOL_SIZE).map((row) => fromRow(row, matrix, surfaces));

  // 2) 사용자가 넣은 후보: 순위 목록 → 브랜드 검색 순으로 찾는다
  const specified = new Set<string>();
  for (const name of input.cands) {
    const n = normName(name);
    const known = candidates.find((c) => normName(c.name) === n);
    if (known) {
      known.origin = "user";
      known.query = name;
      specified.add(known.key);
      continue;
    }
    const row = ranked.find((r) => normName(r.name) === n) ?? ranked.find((r) => n.length >= 2 && (normName(r.name).includes(n) || n.includes(normName(r.name))));
    if (row) {
      if (!candidates.some((c) => c.id === row.id)) candidates.push({ ...fromRow(row, matrix, surfaces), origin: "user", query: name });
      specified.add(row.id);
      continue;
    }
    const sr = await cachedGet("/entities/search", { q: name, limit: "5" }, { ...o, purpose: "search" });
    const found = parse(EntitySearchResponse, sr)?.entities.filter((e) => MATCH_OK.has(e.match?.kind ?? "")) ?? [];
    const related = (k: string) => k === entry.key || k.startsWith(entry.key + "-") || entry.key.startsWith(k + "-");
    const ent = found.find((e) => e.categories?.some((c) => related(c.key))) ?? found[0];
    if (!ent) {
      if (sr.kind === "missing") problems.push(`‘${name}’ 후보를 GenRank에서 찾아보지 못했어요(${sr.error}).`);
      candidates.push({
        key: `name:${name}`, id: null, slug: null, name, origin: "user", query: name, measured: false,
        rank: null, previousRank: null, inRanking: false, ai: null, total: null, aiSource: null, detail: null,
      });
      continue;
    }
    if (!candidates.some((c) => c.id === ent.id)) {
      const counts = rowCounts(matrix, ent.id, surfaces);
      candidates.push({
        key: ent.id, id: ent.id, slug: ent.slug ?? null, name: ent.name, origin: "user", query: name, measured: true,
        rank: null, previousRank: null, inRanking: false, ai: counts?.ai ?? null, total: counts?.total ?? null,
        aiSource: counts ? "matrix" : null, detail: null,
      });
    }
    specified.add(ent.id);
  }
  // 3) 후회 장면을 보려고 고른 후보
  if (input.pick && candidates.some((c) => c.key === input.pick && c.id)) specified.add(input.pick);

  // 4) 특정한 후보만 /entities/{id} (질문별 inclusion_rate_4w, mean_rank, models)
  for (const c of candidates) {
    if (!c.id || !specified.has(c.key)) continue;
    const { r, d } = await entityDetail(c.id, o);
    if (r.kind === "missing") {
      problems.push(`${c.name}의 질문별 기록을 받지 못했어요(${r.error}).`);
      continue;
    }
    c.detail = questions ? (entityQuestions(d, catSlugs) ?? []) : null;
    if (d?.entity.slug && !c.slug) c.slug = d.entity.slug;
    if (!c.ai) {
      const counts = countsFromEntity(c.detail, surfaces);
      if (counts) Object.assign(c, { ai: counts.ai, total: counts.total, aiSource: "entity" as const });
    }
  }

  // 5) 고른 질문의 결과
  const results: Record<string, QuestionResult> = {};
  if (input.question && catSlugs.has(input.question)) {
    const { r, result } = await questionResult(input.question, o);
    if (result) results[input.question] = result;
    else if (r.kind === "missing") problems.push(`고른 질문의 결과를 받지 못했어요(${r.error}).`);
  }

  return {
    kind: "ok",
    bundle: {
      category: { key: entry.key, name: entry.name, slug: entry.slug },
      weekStart: rankings.week_start ?? null,
      previousWeek: rankings.previous_week ?? null,
      total: rankings.total ?? null,
      window: { from: matrix?.window?.from_week ?? null, to: matrix?.window?.to_week ?? null },
      surfaces,
      questions: questions ?? [],
      candidates,
      results,
      fetchedAt: (rk.kind === "ok" ? rk.fetchedAt : new Date()).toISOString(),
      stale,
      problems,
    },
  };
}

/** 저장본에 빠진 부분이 있는지(받아 와야 하는지) */
function incomplete(r: BundleResult, input: BundleInput): boolean {
  if (r.kind === "missing") return true;
  if (r.kind !== "ok") return false;
  const b = r.bundle;
  if (b.problems.length > 0) return true;
  if (input.question && b.questions.some((q) => q.slug === input.question) && !b.results[input.question]) return true;
  return b.candidates.some((c) => c.origin === "user" && c.measured && c.detail == null);
}

/**
 * 제품군 자료.
 * 1) 저장본만으로 먼저 만들어 보고, 2) 빠진 것이 있으면 mayFetch() 가 허락할 때만 GenRank에서 받아 다시 만든다.
 * 지난 주 저장본만 있으면 그것을 돌려주고(stale=true), 새로 받는 일은 needsRefresh 로 알려 나중에 한다.
 */
export async function getBundle(
  entry: CatalogEntry,
  input: BundleInput,
  opts: { bucket: Bucket; mayFetch: () => Promise<boolean> | boolean; runFetch?: boolean },
): Promise<BundleResult & { needsRefresh: boolean }> {
  const run = await latestRun({ allowFetch: !!opts.runFetch, bucket: opts.bucket });
  const first = await assemble(entry, input, { allowFetch: false, bucket: opts.bucket, run });
  const stale = first.kind === "ok" && first.bundle.stale;
  if (!incomplete(first, input)) return { ...first, needsRefresh: stale };
  if (!(await opts.mayFetch())) return { ...first, needsRefresh: false };
  const second = await assemble(entry, input, { allowFetch: true, bucket: opts.bucket, run });
  return { ...second, needsRefresh: false };
}

/** 지난 주 저장본이면 새로 받는다. 주간 갱신과 "새 주 갱신"에서 쓴다. 제품군 단위 응답만 받는다(후보별 호출 없음). */
export async function refreshBundle(entry: CatalogEntry, bucket: Bucket): Promise<BundleResult> {
  const run = await latestRun({ allowFetch: false });
  return assemble(entry, { cands: [], question: null, pick: null }, { allowFetch: true, bucket, run });
}

/** 저장본만 읽는 옵션(브라우저 요청 처리용) */
export async function readOpts(allowFetch: boolean, bucket: Bucket = "visit"): Promise<Opts> {
  return { allowFetch, bucket, run: await latestRun({ allowFetch: false }) };
}
