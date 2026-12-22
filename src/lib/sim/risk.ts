// 후회 위험도 계산. 서버(처음 화면)와 브라우저(조건을 바꿀 때마다)가 이 함수 하나로 같은 값을 낸다.
//
// 계산에 쓰는 GenRank API 필드 (문서: https://www.genrank.com/api/v2/docs.md · API 2.13.1)
// ┌──────────────────────┬────────────────────────────────────────┬──────────────────────────────────────────────┐
// │ 요소 (비중)          │ 엔드포인트                              │ 필드                                          │
// ├──────────────────────┼────────────────────────────────────────┼──────────────────────────────────────────────┤
// │ 추천한 AI 수 (30)    │ GET /categories/{key}/matrix           │ surfaces[] (role=scored), rows[].cells[].mentions │
// │ 목적 일치 (30)       │ GET /categories/{key}/questions        │ questions[].slug, questions[].text (사용자가 고름) │
// │                      │ GET /questions/{slug}/results          │ cells_4w.cells[] (entity_id, model_id, mentions, │
// │                      │                                        │   trials, mean_rank)                           │
// │ 순위 변동 (20)       │ GET /categories/{key}/rankings         │ rankings[].rank, rankings[].previous_rank      │
// │ AI마다 갈림 (20)     │ GET /categories/{key}/matrix           │ rows[].cells[].mentions / trials,              │
// │                      │                                        │ rows[].total.mentions / total.trials           │
// └──────────────────────┴────────────────────────────────────────┴──────────────────────────────────────────────┘
// (순위 상위 50곳 밖의 후보는 matrix 에 행이 없어, 그 후보를 특정했을 때만 GET /entities/{id} 의
//  questions[].models[] (mentions, trials) 를 이 제품군 질문에 한해 더해 cells 와 total 대신 쓴다.)
//
// 요소마다 0(위험 없음)~1(위험 큼)을 내고 비중으로 평균해 0~100점으로 바꾼다.
//   추천한 AI 수   k = mentions > 0 인 AI 수, n = AI 수(한국 지수 6곳)  →  k ≤ 1 이면 1, 아니면 (n − k) / (n − 1)
//   목적 일치      고른 질문에서 이 후보를 언급한 AI 수 kq               →  kq = 0 이면 1, 아니면 0.8 × (n − kq) / (n − 1)
//   순위 변동      d = rank − previous_rank                               →  오름 0 · 그대로 0.15 · 1~2계단 내림 0.55 ·
//                                                                            3계단 이상 내림 0.7 + 0.05 × (d − 3) (최대 1) ·
//                                                                            지난주 순위 없음 0.5 · 상위 50곳 밖 0.8
//   AI마다 갈림    r_i = mentions_i / trials_i,  R = total.mentions / total.trials
//                  평균 |r_i − R| ÷ R (최대 1)  — AI별 언급률이 전체 언급률에서 평균 몇 배 벗어나는지
// 목적 질문을 고르지 않았으면 목적 일치는 빼고 남은 비중으로 평균한다(빠진 이유를 함께 보여 준다).
// 예산·사용자가 넣은 가격은 GenRank 데이터가 아니므로 점수에 넣지 않는다(체크리스트와 후회 장면에만 쓴다).
// 등급: 0~34 낮음 · 35~59 보통 · 60~100 높음. GenRank에서 찾지 못한 후보는 점수를 매기지 않는다.

import type { Conditions } from "./conditions";
import { eul } from "./ko";
import type { Bundle, Candidate, Factor, FactorKey, Grade, RiskResult, Surface } from "./types";

export const WEIGHTS: Record<FactorKey, number> = { coverage: 30, purpose: 30, trend: 20, split: 20 };
export const LABELS: Record<FactorKey, string> = {
  coverage: "추천한 AI 수",
  purpose: "내 목적 질문에서 언급됐는지",
  trend: "순위 변동",
  split: "AI마다 갈리는 정도",
};
export const GRADE_LABEL: Record<Grade, string> = { low: "낮음", mid: "보통", high: "높음", none: "판단할 데이터 없음" };

export function gradeOf(score: number | null): Grade {
  if (score == null) return "none";
  if (score >= 60) return "high";
  if (score >= 35) return "mid";
  return "low";
}

type Ctx = Pick<Bundle, "surfaces" | "questions" | "category" | "results">;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const joinNames = (names: string[]) => (names.length <= 3 ? names.join("·") : `${names.slice(0, 2).join("·")} 등 ${names.length}곳`);
const clip = (s: string, n = 32) => (Array.from(s).length > n ? Array.from(s).slice(0, n - 1).join("") + "…" : s);
export const quote = (s: string) => `‘${clip(s)}’`;

/** 1. 추천한 AI 수 (matrix cells.mentions > 0 인 AI 수) */
function coverage(c: Candidate, ctx: Ctx): Factor | string {
  if (!c.ai) return "AI별 추천 기록을 받지 못했어요.";
  const n = ctx.surfaces.length;
  if (n === 0) return "이 제품군을 측정한 AI 서비스 목록이 없어요.";
  const yes = ctx.surfaces.filter((s) => c.ai!.some((a) => a.id === s.id && a.mentions > 0));
  const no = ctx.surfaces.filter((s) => !yes.includes(s));
  const k = yes.length;
  const risk = n === 1 ? (k ? 0 : 1) : k <= 1 ? 1 : (n - k) / (n - 1);
  const tot = c.total && c.total.trials > 0 ? ` ${n}곳 합계 ${c.total.trials}번 물어 ${c.total.mentions}번 언급(${pct(c.total.mentions / c.total.trials)}).` : "";
  let sentence: string;
  if (k === 0) sentence = `최근 4주 동안 AI ${n}곳 모두 이 제품군 질문에서 언급하지 않았어요.`;
  else if (k === 1) sentence = `AI ${n}곳 중 ${yes[0].name} 1곳만 추천했어요.${tot}`;
  else if (k === n) sentence = `AI ${n}곳이 모두 추천했어요.${tot}`;
  else sentence = `AI ${n}곳 중 ${k}곳이 추천했어요(${joinNames(no.map((s) => s.name))}는 언급 없음).${tot}`;
  return { key: "coverage", label: LABELS.coverage, weight: WEIGHTS.coverage, risk, sentence };
}

/** 4. AI마다 갈리는 정도: AI별 언급률이 전체 언급률(total)에서 벗어난 정도 */
function split(c: Candidate, ctx: Ctx): Factor | string {
  if (!c.ai || !c.total) return "AI별 추천 기록을 받지 못했어요.";
  if (ctx.surfaces.length < 2) return "비교할 AI 서비스가 두 곳 이상이어야 해요.";
  if (c.total.trials <= 0 || c.total.mentions <= 0) return "어느 AI도 언급하지 않아 갈림을 따질 수 없어요.";
  const R = c.total.mentions / c.total.trials;
  const rows = ctx.surfaces
    .map((s) => {
      const a = c.ai!.find((x) => x.id === s.id);
      return { s, rate: a && a.trials > 0 ? a.mentions / a.trials : null };
    })
    .filter((r): r is { s: Surface; rate: number } => r.rate != null);
  if (rows.length < 2) return "AI 두 곳 이상의 기록이 있어야 비교할 수 있어요.";
  const dev = rows.reduce((t, r) => t + Math.abs(r.rate - R), 0) / rows.length / R;
  const risk = Math.min(1, dev);
  const sorted = [...rows].sort((a, b) => b.rate - a.rate);
  const top = sorted[0], low = sorted[sorted.length - 1];
  const pair = `${top.s.name} ${pct(top.rate)} · ${low.s.name} ${pct(low.rate)}, 전체 ${pct(R)}`;
  const sentence =
    risk >= 0.6
      ? `AI마다 판단이 갈려요(언급률 ${pair}).`
      : risk >= 0.3
        ? `AI마다 언급률에 차이가 있어요(${pair}).`
        : `AI마다 언급률이 비슷해요(${pair}).`;
  return { key: "split", label: LABELS.split, weight: WEIGHTS.split, risk, sentence };
}

/** 3. 순위 변동 (rankings rank, previous_rank) */
function trend(c: Candidate, ctx: Ctx): Factor | string {
  const base = { key: "trend" as const, label: LABELS.trend, weight: WEIGHTS.trend };
  if (!c.inRanking || c.rank == null) return { ...base, risk: 0.8, sentence: `이번 주 ${ctx.category.name} 순위 상위 50곳 안에 없어요.` };
  if (c.previousRank == null) return { ...base, risk: 0.5, sentence: `이번 주 ${c.rank}위로 새로 들어와 지난주와 비교할 수 없어요.` };
  const d = c.rank - c.previousRank;
  if (d < 0) return { ...base, risk: 0, sentence: `지난주 ${c.previousRank}위에서 이번 주 ${c.rank}위로 ${-d}계단 올랐어요.` };
  if (d === 0) return { ...base, risk: 0.15, sentence: `지난주와 같은 ${c.rank}위예요.` };
  const risk = d <= 2 ? 0.55 : Math.min(1, 0.7 + 0.05 * (d - 3));
  return { ...base, risk, sentence: `지난주 ${c.previousRank}위에서 이번 주 ${c.rank}위로 ${d}계단 내려갔어요.` };
}

/** 2. 내 목적 질문에서 언급됐는지: 사용자가 고른 질문의 cells_4w */
function purpose(c: Candidate, ctx: Ctx, cond: Conditions): Factor | string {
  if (!cond.question) return "내 목적과 가장 가까운 질문을 고르면, 그 질문에서 언급됐는지로 계산해요.";
  const q = ctx.questions.find((x) => x.slug === cond.question);
  if (!q) return "고른 질문이 이 제품군 질문 목록에 없어요.";
  const res = ctx.results[q.slug];
  if (!res) return "고른 질문의 결과를 아직 받지 못했어요.";
  if (!c.id) return "GenRank에서 찾지 못한 후보예요.";
  const n = ctx.surfaces.length;
  const cells = res.cells.filter((x) => x.entityId === c.id);
  const by = ctx.surfaces.filter((s) => cells.some((x) => x.modelId === s.id && x.mentions > 0));
  const kq = by.length;
  const base = { key: "purpose" as const, label: LABELS.purpose, weight: WEIGHTS.purpose };
  if (kq === 0) {
    // 다른 질문에서 추천된 기록은 후보를 특정해 /entities/{id} 를 확인했을 때만 덧붙인다.
    const elsewhere = (c.detail ?? [])
      .filter((x) => x.slug !== q.slug && x.models.some((m) => m.mentions > 0))
      .sort((a, b) => (b.inclusionRate ?? 0) - (a.inclusionRate ?? 0))[0];
    const tail = elsewhere
      ? ` 대신 ${quote(elsewhere.text)} 질문에서 추천됐어요${elsewhere.inclusionRate != null ? `(4주 언급률 ${pct(elsewhere.inclusionRate)})` : ""}.`
      : "";
    return { ...base, risk: 1, sentence: `고른 질문 ${quote(q.text)}에서는 AI ${n}곳 모두 언급하지 않았어요.${tail}` };
  }
  const ranks = cells.filter((x) => x.mentions > 0 && x.meanRank != null).map((x) => x.meanRank!);
  const avg = ranks.length ? ` · 답변 속 평균 ${(ranks.reduce((t, r) => t + r, 0) / ranks.length).toFixed(1)}번째` : "";
  const risk = n <= 1 ? 0 : (0.8 * (n - kq)) / (n - 1);
  return { ...base, risk, sentence: `고른 질문 ${quote(q.text)}에서 AI ${n}곳 중 ${kq}곳이 언급했어요(${joinNames(by.map((s) => s.name))}${avg}).` };
}

export function computeRisk(c: Candidate, ctx: Ctx, cond: Conditions): RiskResult {
  if (!c.measured) {
    return { score: null, grade: "none", factors: [], skipped: [], summary: `아직 측정 데이터가 없어요. GenRank에서 ${eul(`‘${c.query ?? c.name}’`)} 찾지 못했어요.` };
  }
  if (!c.ai) {
    return { score: null, grade: "none", factors: [], skipped: [], summary: "아직 측정 데이터가 없어요. 이 후보의 AI별 기록을 받지 못했어요." };
  }
  const parts: [FactorKey, Factor | string][] = [
    ["coverage", coverage(c, ctx)],
    ["purpose", purpose(c, ctx, cond)],
    ["trend", trend(c, ctx)],
    ["split", split(c, ctx)],
  ];
  const factors = parts.map(([, f]) => f).filter((f): f is Factor => typeof f !== "string");
  const skipped = parts.filter(([, f]) => typeof f === "string").map(([key, f]) => ({ key, label: LABELS[key], reason: f as string }));
  const w = factors.reduce((t, f) => t + f.weight, 0);
  const score = w > 0 ? Math.round((100 * factors.reduce((t, f) => t + f.weight * f.risk, 0)) / w) : null;
  const grade = gradeOf(score);
  return { score, grade, factors, skipped, summary: summarize(factors, grade) };
}

/** 위험에 가장 크게 기여한(위험이 낮으면 가장 든든한) 이유 두 개를 잇는다. */
export function summarize(factors: Factor[], grade: Grade): string {
  const byImpact = [...factors].sort((a, b) => b.weight * b.risk - a.weight * a.risk);
  const picked =
    grade === "low" ? [...factors].sort((a, b) => a.risk - b.risk || b.weight - a.weight).slice(0, 2) : byImpact.filter((f) => f.risk >= 0.5).slice(0, 2);
  const body = (picked.length ? picked : byImpact.slice(0, 1)).map((f) => f.sentence).join(" ");
  return `${body} 후회 위험 ${GRADE_LABEL[grade]}.`.trim();
}

/** 후보 순서: 위험이 낮은 후보부터. 같으면 순위, 점수 없는 후보는 맨 뒤. */
export function rankByRisk<T extends { c: Candidate; r: RiskResult }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    if (a.r.score == null && b.r.score == null) return 0;
    if (a.r.score == null) return 1;
    if (b.r.score == null) return -1;
    return a.r.score - b.r.score || (a.c.rank ?? 999) - (b.c.rank ?? 999);
  });
}
