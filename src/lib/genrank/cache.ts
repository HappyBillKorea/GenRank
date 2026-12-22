import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { genrankGet, GenRankNotFound, GenRankUnavailable } from "./client";
import type { Bucket } from "./budget";
import { RunsResponse } from "./schemas";

// GenRank 순위는 주 1회 바뀐다(한국 지수: 일요일 00:00 KST 에 새 주 시작, 측정이 끝나면 /runs 가 completed 로 알려 준다).
// 응답은 gr_cache 에 저장해 두고 쓴다. 저장한 시각이 "가장 최근 측정이 끝난 시각"보다 뒤면 이번 주 자료이므로 그대로 쓰고,
// 앞이면 새 주 측정이 나온 것이므로 다시 읽는다. 측정 상태(/runs)는 3시간에 한 번만 확인한다.

const RUN_KEY = "latest_run";
const RUN_CHECK_MS = 3 * 60 * 60 * 1000;
const FALLBACK_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type LatestRun = { week: string | null; completedAt: string | null; checkedAt: string };

export async function readLatestRun(): Promise<LatestRun | null> {
  const row = await prisma.appState.findUnique({ where: { key: RUN_KEY } });
  return (row?.value ?? null) as LatestRun | null;
}

/** 가장 최근에 끝난 전국 측정 주. 3시간이 지났고 allowFetch 면 /runs 를 한 번 확인한다. */
export async function latestRun(opts: { allowFetch: boolean; bucket?: Bucket } = { allowFetch: false }): Promise<LatestRun | null> {
  const known = await readLatestRun();
  if (!opts.allowFetch || (known && Date.now() - new Date(known.checkedAt).getTime() < RUN_CHECK_MS)) return known;
  try {
    const raw = await genrankGet("/runs", { weeks: "2" }, { bucket: opts.bucket ?? "batch", purpose: "runs" });
    const p = RunsResponse.safeParse(raw);
    const done = p.success
      ? p.data.runs.filter((r) => r.status === "completed" && (r.scope ?? "national") === "national").sort((a, b) => b.week_start.localeCompare(a.week_start))[0]
      : undefined;
    const value: LatestRun = {
      week: done?.week_start ?? known?.week ?? null,
      completedAt: done?.completed_at ?? known?.completedAt ?? null,
      checkedAt: new Date().toISOString(),
    };
    await prisma.appState.upsert({ where: { key: RUN_KEY }, create: { key: RUN_KEY, value }, update: { value } });
    return value;
  } catch (e) {
    if (e instanceof GenRankUnavailable || e instanceof GenRankNotFound) return known;
    throw e;
  }
}

/** 저장본이 이번 주 자료인지 */
export function isFresh(fetchedAt: Date, run: LatestRun | null, now = Date.now()): boolean {
  if (run?.completedAt) return fetchedAt.getTime() >= new Date(run.completedAt).getTime();
  return now - fetchedAt.getTime() < FALLBACK_MAX_AGE_MS;
}

export function cacheKey(path: string, params: Record<string, string | undefined>): string {
  const q = Object.entries(params)
    .filter(([, v]) => v)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  return q ? `${path}?${q}` : path;
}

export type Cached =
  | { kind: "ok"; body: unknown; fetchedAt: Date; stale: boolean; error?: string }
  | { kind: "not_found"; fetchedAt: Date }
  | { kind: "missing"; error: string };

const unavailableText: Record<GenRankUnavailable["reason"], string> = {
  budget: "오늘 GenRank 조회 한도를 다 써서",
  rate_limited: "GenRank가 잠시 요청을 쉬어 달라고 해서",
  no_key: "GenRank API 키가 설정되지 않아",
  error: "GenRank 응답에 오류가 나서",
  timeout: "GenRank 응답이 늦어서",
};
export const reasonText = (e: unknown) => (e instanceof GenRankUnavailable ? unavailableText[e.reason] : "GenRank 응답을 받지 못해서");

/**
 * 저장본 우선 조회.
 * - 이번 주 저장본이 있으면 그대로 돌려준다(호출 0건).
 * - 없거나 지난 주 것이면 allowFetch 일 때만 GenRank 를 부른다. 부르지 못하면 지난 저장본을 stale 로 돌려준다.
 */
export async function cachedGet(
  path: string,
  params: Record<string, string | undefined>,
  opts: { allowFetch: boolean; bucket: Bucket; purpose: string; run: LatestRun | null; keep?: (body: unknown) => unknown },
): Promise<Cached> {
  const key = cacheKey(path, params);
  const row = await prisma.grCache.findUnique({ where: { key } });
  if (row && isFresh(row.fetchedAt, opts.run)) {
    return row.status === 404 ? { kind: "not_found", fetchedAt: row.fetchedAt } : { kind: "ok", body: row.body, fetchedAt: row.fetchedAt, stale: false };
  }
  const old = (error?: string): Cached =>
    row
      ? row.status === 404
        ? { kind: "not_found", fetchedAt: row.fetchedAt }
        : { kind: "ok", body: row.body, fetchedAt: row.fetchedAt, stale: true, error }
      : { kind: "missing", error: error ?? "아직 받아 오지 않았어요" };
  if (!opts.allowFetch) return old();
  // 같은 응답을 동시에 여러 방문자가 기다리면 한 번만 부른다.
  const running = inflight.get(key);
  if (running) return running;
  const job = fetchAndStore(path, params, key, opts, old).finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}

const inflightStore = globalThis as { __grInflight?: Map<string, Promise<Cached>> };
const inflight = (inflightStore.__grInflight ??= new Map());

async function fetchAndStore(
  path: string,
  params: Record<string, string | undefined>,
  key: string,
  opts: { bucket: Bucket; purpose: string; keep?: (body: unknown) => unknown },
  old: (error?: string) => Cached,
): Promise<Cached> {
  try {
    const raw = await genrankGet(path, params, { bucket: opts.bucket, purpose: opts.purpose });
    // 쓰지 않는 큰 필드(질문 결과의 AI 답변 원문 등)는 저장하지 않는다.
    const body = opts.keep ? opts.keep(raw) : raw;
    const fetchedAt = new Date();
    await prisma.grCache.upsert({ where: { key }, create: { key, body: body as object, status: 200, fetchedAt }, update: { body: body as object, status: 200, fetchedAt } });
    return { kind: "ok", body, fetchedAt, stale: false };
  } catch (e) {
    if (e instanceof GenRankNotFound) {
      const fetchedAt = new Date();
      await prisma.grCache.upsert({ where: { key }, create: { key, status: 404, fetchedAt }, update: { status: 404, body: Prisma.DbNull, fetchedAt } });
      return { kind: "not_found", fetchedAt };
    }
    if (e instanceof GenRankUnavailable) {
      console.warn(`[genrank] ${path} 받지 못함: ${e.reason}`);
      return old(reasonText(e));
    }
    throw e;
  }
}
