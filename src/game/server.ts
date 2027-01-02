import "server-only";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { cachedGet, readLatestRun, type Cached, type LatestRun } from "@/lib/genrank/cache";
import { waitForMinuteWindow } from "@/lib/genrank/budget";
import { blockedUntil } from "@/lib/genrank/client";
import { AnswersResponse, CategoriesResponse, CategoryGraphResponse, CategoryHistoryResponse, MatrixResponse, OverviewResponse, QuestionsResponse, RankingsResponse } from "@/lib/genrank/schemas";
import { CATEGORIES, GROWTH_WEEKS, MIN_TEAM_CARDS, positionOf, TRACK_PER_CATEGORY, type Pos } from "./config";
import type { Snapshot, SnapRow } from "./stats";
import { buildTable, type Extra, type Table } from "./table";
import { collectable } from "./save";
import { rivalsOf, warm } from "./versus";
import { answerOf, type Answers, type Asks } from "./asks";
import { pinDays, type Pins } from "./daily";
import { addWeek, powerWeek, rankCats, type PowerWeek, type RankCat } from "./power";
import type { Votes } from "./votes";

// 게임 화면은 app_state 의 team_snapshot 한 줄만 읽는다. GenRank 를 부르는 것은 refreshGame(주간 갱신)뿐이다.
const KEY = "team_snapshot_v3";
type Rankings = z.infer<typeof RankingsResponse>;
type Matrix = z.infer<typeof MatrixResponse>;
type Graph = z.infer<typeof CategoryGraphResponse>;
type History = z.infer<typeof CategoryHistoryResponse>;
type Overview = z.infer<typeof OverviewResponse>;
export type RawCat = { key: string; name: string; aiTotal: number; trials: number; questions: number; rows: { id: string; slug?: string | null; name: string; rank: number; prev: number | null; ai: number; mentions: number; sources: number | null; old: number | null }[] };

/** 카테고리 하나의 순위 · 언급 · 출처 · 4주 전 순위를 합친다. 못 받은 변수는 null 로 두고 지어내지 않는다. */
export function buildCategory(key: string, r: Rankings, m: Matrix, g: Graph | null, h: History | null, questions: number): RawCat | null {
  const scored = new Set(m.surfaces.filter((s) => (s.role ?? "scored") === "scored").map((s) => s.model_id));
  if (scored.size === 0 || !r.category?.name_ko) return null;
  const talk = new Map(m.rows.map((x) => {
    const cells = x.cells.filter((c) => scored.has(c.model_id));
    const sum = (k: "mentions" | "trials") => cells.reduce((t, c) => t + (c[k] ?? 0), 0);
    return [x.id, { ai: cells.filter((c) => (c.mentions ?? 0) > 0).length, mentions: sum("mentions"), trials: sum("trials") }];
  }));
  const sites = new Map<string, Set<string>>(g?.sources.entities.map((e) => [e.id, new Set<string>()]));
  for (const l of g?.sources.links ?? []) sites.get(l.entity_id)?.add(l.domain);
  const old = comparable(h, r.week_start);
  // 언급 수를 받지 못한 브랜드는 체력을 지어낼 수 없으므로 선수로 쓰지 않는다.
  const rows = r.rankings.filter((x) => talk.has(x.id)).map((x) => {
    const t = talk.get(x.id)!;
    return { id: x.id, slug: x.slug ?? null, name: x.name, rank: x.rank, prev: x.previous_rank ?? null, ai: t.ai, mentions: t.mentions, sources: sites.get(x.id)?.size ?? null, old: old?.get(x.id) ?? null };
  });
  return rows.length ? { key, name: r.category.name_ko, aiTotal: scored.size, trials: Math.max(...[...talk.values()].map((t) => t.trials)), questions, rows: rows.sort((a, b) => a.rank - b.rank) } : null;
}

const major = (v: string) => v.split(".")[0];
/** 4주 전 순위. GenRank 문서: 측정 방식의 큰 버전이 다르면(4.x 와 7.x) 비교할 수 없다. 그때는 null */
export function comparable(h: History | null, week: string | null | undefined): Map<string, number> | null {
  if (!h || !week) return null;
  const then = new Date(Date.parse(week) - GROWTH_WEEKS * 7 * 86_400_000).toISOString().slice(0, 10);
  const a = h.weeks.find((w) => w.week_start === then), b = h.weeks.find((w) => w.week_start === week);
  if (!a || !b || major(a.methodology_version) !== major(b.methodology_version)) return null;
  return new Map(h.points.filter((p) => p.week_start === then).map((p) => [p.entity_id, p.rank]));
}

const countBrands = (raw: RawCat[]) => {
  const n = new Map<string, number>();
  for (const c of raw) for (const x of c.rows) n.set(x.id, (n.get(x.id) ?? 0) + 1);
  return n;
};
/** 카테고리별 순위를 브랜드별로 집계한다. 한 카테고리에만 나오는 브랜드는 팀이 될 수 없어 뺀다. */
export function buildSnapshot(raw: RawCat[], over: Map<string, Overview>, week: string, fetchedAt: string): Snapshot {
  const n = countBrands(raw), name = new Map(raw.flatMap((c) => c.rows.map((x) => [x.id, x.name] as const))), slug = new Map(raw.flatMap((c) => c.rows.map((x) => [x.id, x.slug ?? null] as const)));
  const ids = [...n].filter(([, k]) => k >= 2).map(([id]) => id), no = new Map(ids.map((id, i) => [id, i]));
  return {
    week, fetchedAt, stale: false,
    brands: ids.map((id) => [id, name.get(id)!, (over.get(id)?.co_mentions ?? []).flatMap((c) => no.get(c.id) ?? []), slug.get(id) ?? null]),
    cats: raw.map((c) => ({
      key: c.key, name: c.name, aiTotal: c.aiTotal, trials: c.trials, questions: c.questions,
      rows: c.rows.flatMap((x): SnapRow[] => (no.has(x.id) ? [[no.get(x.id)!, x.rank, x.prev, x.ai, x.mentions, x.sources, x.old, over.get(x.id)?.categories.find((k) => k.key === c.key)?.questions ?? null]] : [])),
    })),
  };
}

const ASKS = "category_questions_v1";
export const readAsks = async (): Promise<Asks> => (await saved<Asks>(ASKS)) ?? {};

/** 매트릭스 한 부문을 AI별 언급 수로 옮긴다. 순위에 쓰는 AI(scored)만 센다. 선수의 체력을 만든 것과 같은 칸이다. */
export function addVotes(v: Votes, ids: string[], key: string, m: Matrix, keep: Set<string>) {
  const scored = m.surfaces.filter((s) => (s.role ?? "scored") === "scored");
  for (const s of scored) if (!ids.includes(s.model_id)) {
    ids.push(s.model_id);
    v.models.push(s.name || s.model_id);
  }
  const has = new Set(scored.map((s) => s.model_id)), pick = (row: Matrix["rows"][number], k: "mentions" | "trials") => ids.map((id) => (has.has(id) ? (row.cells.find((c) => c.model_id === id)?.[k] ?? 0) : 0));
  const rows = m.rows.filter((x) => keep.has(x.id));
  if (rows.length) v.cats[key] = { trials: pick(rows[0], "trials"), rows: Object.fromEntries(rows.map((x) => [x.id, pick(x, "mentions")])) };
}
/** 뒤 부문에서 새 AI가 나오면 앞 부문의 빈자리를 0(자료 없음)으로 채운다. */
export function squareVotes(v: Votes): Votes {
  const pad = (xs: number[]) => v.models.map((_, i) => xs[i] ?? 0);
  return { ...v, cats: Object.fromEntries(Object.entries(v.cats).map(([k, c]) => [k, { trials: pad(c.trials), rows: Object.fromEntries(Object.entries(c.rows).map(([id, r]) => [id, pad(r)])) }])) };
}

const EXTRA = "week_extra_v2", VOTES = "ai_votes_v1", POWER = "power_weeks_v1", ANSWERS = "question_answers_v2", PINS = "daily_pins_v1";
const saved = async <T,>(key: string) => ((await prisma.appState.findUnique({ where: { key } }))?.value ?? null) as unknown as T | null;
export const readVotes = () => saved<Votes>(VOTES);
export const readPower = async () => (await saved<PowerWeek[]>(POWER)) ?? [];
/** 날짜마다 정해 둔 오늘의 경기. 오늘이나 내일이 비어 있으면 정해서 저장한다. */
export async function readPins(s: Snapshot, now = Date.now()): Promise<Pins> {
  const old = (await saved<Pins>(PINS)) ?? {}, next = pinDays(s, old, now);
  if (JSON.stringify(next) !== JSON.stringify(old)) await store(PINS, next);
  return next;
}
export const readAnswers = () => saved<Answers>(ANSWERS);
export async function readExtra(): Promise<Extra> {
  const [old, votes, asks, answers] = await Promise.all([saved<{ table: Table | null }>(EXTRA), readVotes(), readAsks(), readAnswers()]);
  return { table: old?.table ?? null, votes, asks, answers };
}
const store = (key: string, v: object) => { const value = v as Prisma.InputJsonValue; return prisma.appState.upsert({ where: { key }, create: { key, value }, update: { value } }); };
/** 발견에 쓰는 셈. 모두 붙여 보는 표는 오래 걸려서 주가 바뀐 때만 만든다. */
async function refreshExtra(s: Snapshot, votes: Votes) {
  await store(VOTES, votes);
  const old = await readExtra(), rest = () => new Promise<void>((ok) => setTimeout(ok, 30)); // 계산보다 쉬는 시간을 길게 두어 그동안에도 화면이 바로 열리게 한다
  if (old.table?.v !== 2 || old.table.week !== s.week) await store(EXTRA, { table: await buildTable(s, rest) });
  // 브랜드 화면이 보여 주는 맞대결을 미리 계산해 둔다. 처음 연 사람이 기다리지 않게 한다.
  for (const t of collectable(s)) for (const r of rivalsOf(s, t)) await warm(s, t, r, rest);
}

/**
 * 주별 전력을 쌓는다. 이번 주는 저장본에서, 비어 있는 지난 주는 그 주의 순위를 한 번만 받아 계산한다.
 * 측정 방식의 큰 판이 다른 주는 견줄 수 없어 받지 않는다. 한 부문이라도 받지 못한 주는 그리지 않고 다음 회차에 다시 받는다.
 */
async function fillPower(s: Snapshot, h: History | null, past: (key: string, week: string) => Promise<RankCat | null | undefined>): Promise<string> {
  let all = addWeek(await readPower(), powerWeek(s.week, rankCats(s)));
  const now = h?.weeks.find((w) => w.week_start === s.week);
  const weeks = now ? h!.weeks.filter((w) => w.week_start < s.week && major(w.methodology_version) === major(now.methodology_version)).map((w) => w.week_start).sort().reverse() : [];
  await store(POWER, all);
  weeks: for (const w of weeks) {
    if (all.some((x) => x.week === w)) continue;
    const cats: RankCat[] = [];
    for (const { key } of CATEGORIES) {
      const c = await past(key, w);
      if (c === undefined) break weeks;
      if (c) cats.push(c);
    }
    if (cats.length < CATEGORIES.length * 0.9) continue;
    all = addWeek(all, powerWeek(w, cats));
    await store(POWER, all); // 분당 제한 때문에 한 주에 몇 분씩 걸린다. 끝난 주부터 바로 보여 준다
  }
  return ` · 전력 ${all.length}주(${all.map((x) => x.week.slice(5)).join(", ")})`;
}

type Stored = Snapshot & { missing: number };
async function load(): Promise<Stored | null> {
  const row = await prisma.appState.findUnique({ where: { key: KEY } });
  return (row?.value ?? null) as Stored | null;
}

/** 화면용: 저장해 둔 자료만 읽는다. 없으면 null(가짜 브랜드를 만들지 않는다). */
export async function readSnapshot(): Promise<Snapshot | null> {
  const [s, run] = await Promise.all([load(), readLatestRun()]);
  if (!s) return null;
  const { week, fetchedAt, brands, cats } = s;
  return { week, fetchedAt, brands, cats, stale: !!run?.week && run.week > week };
}

/**
 * 주간 갱신. 이번 주 저장본이 있는 응답은 부르지 않는다.
 *   카테고리마다: 순위 · AI 언급 · 인용 출처 (+ 비교할 수 있을 때만 4주 전 순위)
 *   게임에 나오는 브랜드마다: overview 1건 (질문 등장 · 함께 언급된 브랜드). 선수마다 부르지 않는다.
 */
export async function refreshGame(run: LatestRun | null): Promise<string> {
  const limit = String(TRACK_PER_CATEGORY);
  let missing = 0; // 이번 주 것을 아직 못 받은 응답 수
  let failed = 0; // 연속 실패. 3번이면 API 가 멈춘 것으로 보고 이번 회차에는 더 부르지 않는다(3시간 뒤 다시 확인).
  async function get<T>(schema: z.ZodType<T>, path: string, params: Record<string, string>, purpose: string): Promise<T | null> {
    const o = { bucket: "batch" as const, purpose: `game-${purpose}`, run, keep: (b: unknown) => schema.safeParse(b).data ?? b };
    let got: Cached = await cachedGet(path, params, { ...o, allowFetch: false });
    const lacking = () => got.kind === "missing" || (got.kind === "ok" && got.stale);
    // 분당 제한(429)에 걸렸으면 풀릴 때까지 기다렸다가 한 번 더 받는다. 하루 한도처럼 오래 걸리는 제한은 다음 회차로 미룬다.
    for (let i = 0; i < 2 && lacking() && failed < 3; i++) {
      const wait = (await blockedUntil()) - Date.now();
      if (wait > 90_000) break;
      if (wait > 0) await new Promise((r) => setTimeout(r, wait + 1_000));
      if (!(await waitForMinuteWindow(1))) break;
      got = await cachedGet(path, params, { ...o, allowFetch: true });
      if (!lacking()) failed = 0;
      else if ((await blockedUntil()) <= Date.now()) {
        failed += 1;
        break;
      }
    }
    if (got.kind === "not_found") return null; // GenRank 에서 없어진 항목
    if (got.kind === "missing" || got.stale) {
      missing += 1;
      return null;
    }
    return schema.safeParse(got.body).data ?? null;
  }

  const list = await get(CategoriesResponse, "/categories", { limit: "1000" }, "categories");
  const asked = new Map(list?.categories.map((c) => [c.key, c.questions ?? 0]));
  const cats: RawCat[] = [];
  const weeks: string[] = [];
  const votes: Votes = { v: 1, week: "", models: [], cats: {} }, models: string[] = [];
  let kept: History | null = null; // 지난 주들의 측정 방식 판. 첫 카테고리에서 한 번만 읽는다
  let trend: boolean | null = null; // 4주 전과 비교할 수 있는지. 첫 카테고리로 한 번만 확인한다.
  for (const { key } of CATEGORIES) {
    const r = await get(RankingsResponse, `/categories/${key}/rankings`, { limit }, "rankings");
    const m = await get(MatrixResponse, `/categories/${key}/matrix`, { limit }, "matrix");
    const g = await get(CategoryGraphResponse, `/categories/${key}/graph`, { nodes: limit, domains: "30" }, "graph");
    if (!r?.week_start || !m) continue;
    const h: History | null = trend === false ? null : await get(CategoryHistoryResponse, `/categories/${key}/history`, { weeks: String(GROWTH_WEEKS + 1), top: limit }, "history");
    kept ??= h;
    if (trend === null && h) trend = comparable(h, r.week_start) != null;
    const cat = buildCategory(key, r, m, g, h, asked.get(key) ?? 0);
    if (!cat) continue;
    cats.push(cat);
    addVotes(votes, models, key, m, new Set(cat.rows.map((x) => x.id)));
    weeks.push(r.week_start);
  }
  // 부문마다 AI에게 실제로 물은 질문. 게임 계산에는 쓰지 않고 부문 화면에서 근거로 보여 준다. 못 받아도 게임 자료는 그대로 쓴다.
  const asks: Asks = {};
  const keep = missing;
  for (const c of cats) {
    const q = await get(QuestionsResponse, `/categories/${c.key}/questions`, { limit: "20" }, "questions");
    const list = q?.questions.filter((x) => (x.status ?? "active") === "active" && !x.region_id).slice(0, 8).map((x): [string, string] => [x.slug, x.text]);
    if (list?.length) asks[c.key] = list;
  }
  missing = keep;
  if (Object.keys(asks).length) await prisma.appState.upsert({ where: { key: ASKS }, create: { key: ASKS, value: asks }, update: { value: asks } });
  // 질문마다 AI가 어떤 브랜드를 꺼냈는지. 질문 화면의 근거다. 스물다섯 개씩 묶어 한 번에 받는다.
  const slugs = [...new Set(Object.values(asks).flatMap((l) => l.map(([x]) => x)))].sort(), answers: Answers["q"] = {};
  for (let i = 0; i < slugs.length; i += 25) {
    const r = await get(AnswersResponse, "/questions/results", { slugs: slugs.slice(i, i + 25).join(",") }, "answers");
    for (const x of r?.results ?? []) {
      const a = answerOf(x.cells_4w?.cells ?? [], new Map(x.entities?.map((e) => [e.id, e.name])));
      if (a) answers[x.question.slug] = a;
    }
  }
  missing = keep;
  const over = new Map<string, Overview>();
  for (const [id, n] of countBrands(cats)) {
    if (n < MIN_TEAM_CARDS) continue;
    const o = await get(OverviewResponse, `/entities/${encodeURIComponent(id)}/overview`, {}, "overview");
    if (o) over.set(id, o);
  }

  const old = await load();
  const week = weeks.sort().at(-1);
  const all = (["FW", "MF", "DF", "GK"] as Pos[]).every((p) => cats.some((c) => positionOf(c.key) === p));
  // 한 주의 자료가 모두 모였을 때만 바꾼다. 갱신 도중에 바꾸면 선수가 사라졌다 나타난다.
  // 저장본이 아예 없거나 같은 주라면, 카테고리 순위가 모두 모인 뒤 변수가 늘어날 때마다 바꾼다.
  const complete = cats.length >= CATEGORIES.length * 0.9;
  const better = !!week && all && (missing === 0 || (complete && (!old || (old.week === week && missing < old.missing))));
  if (better) {
    const value: Stored = { ...buildSnapshot(cats, over, week, new Date().toISOString()), missing };
    const json = value as unknown as Prisma.InputJsonValue; // slug 가 빈 자리일 수 있어 타입만 맞춘다
    await prisma.appState.upsert({ where: { key: KEY }, create: { key: KEY, value: json }, update: { value: json } });
  }
  let past = "";
  if (better || (old && old.week === week)) {
    if (week && Object.keys(answers).length) await store(ANSWERS, { week, q: answers } satisfies Answers);
    past = await fillPower((await load())!, kept, async (key, w) => {
      const before = missing, r = await get(RankingsResponse, `/categories/${key}/rankings`, { limit, week: w }, "past-rankings"), lost = missing > before;
      missing = before;
      return lost ? undefined : r?.week_start === w && r.category?.name_ko ? { key, name: r.category.name_ko, rows: r.rankings.map((x) => ({ id: x.id, name: x.name, rank: x.rank })) } : null;
    }).catch((e: Error) => { console.error(`[game] 지난 전력을 계산하지 못함: ${e.message}`); return ""; });
  }
  // 붙여 보기 계산은 몇 분 걸려서 맨 뒤에 한다.
  if (better) await refreshExtra((await load())!, squareVotes({ ...votes, week: week! })).catch((e: Error) => console.error(`[game] 발견 자료를 만들지 못함: ${e.message}`));
  return `질문 ${Object.keys(answers).length}/${slugs.length}${past} · 카테고리 ${cats.length}/${CATEGORIES.length} · 브랜드 ${over.size} · ${week ?? "?"} 주 · 4주 전 비교 ${trend ? "가능" : "불가"}${missing ? ` · 못 받음 ${missing}` : ""}${better ? " · 저장" : ""}`;
}
