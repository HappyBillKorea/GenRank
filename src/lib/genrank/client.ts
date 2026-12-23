import "server-only";
import { prisma } from "@/lib/db";
import { Bucket, canSpend, getBudget, QUOTA_KEY } from "./budget";

// GENRANK_BASE_URL 은 로컬 개발·테스트용 모의 서버(scripts/mock-genrank.mjs)를 가리킬 때만 쓴다.
const BASE_URL = process.env.GENRANK_BASE_URL || "https://www.genrank.com/api/v2";
const BLOCK_KEY = "genrank_block_until";

/** 한도 소진·429·키 미설정·오류로 GenRank를 부를 수 없을 때. 부른 쪽은 저장해 둔 응답으로 대신하거나 화면에 알린다. */
export class GenRankUnavailable extends Error {
  constructor(public reason: "budget" | "rate_limited" | "no_key" | "error" | "timeout", message?: string) {
    super(message ?? reason);
  }
}
/** GenRank에 그 카테고리·브랜드가 없을 때(404·410) */
export class GenRankNotFound extends Error {}

/** 응답 헤더가 알려 주는 한도와 남은 양을 저장한다. 예산 계산이 이 값을 쓴다. */
async function rememberQuota(h: Headers) {
  const n = (name: string) => {
    const v = h.get(name);
    return v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null;
  };
  const value = {
    minuteLimit: n("x-ratelimit-limit"),
    dayLimit: n("x-quota-limit"),
    dayRemaining: n("x-quota-remaining"),
    monthLimit: n("x-quota-month-limit"),
    monthRemaining: n("x-quota-month-remaining"),
    at: new Date().toISOString(),
  };
  if (value.dayLimit == null && value.minuteLimit == null && value.monthLimit == null) return;
  await prisma.appState.upsert({ where: { key: QUOTA_KEY }, create: { key: QUOTA_KEY, value }, update: { value } }).catch(() => {});
}

/** 429 를 받으면 Retry-After 동안은 부르지 않는다(재시도하지 않는다). */
export async function blockedUntil(): Promise<number> {
  const row = await prisma.appState.findUnique({ where: { key: BLOCK_KEY } });
  const until = Number((row?.value as { until?: number } | null)?.until ?? 0);
  return Number.isFinite(until) ? until : 0;
}
async function blockFor(seconds: number) {
  const value = { until: Date.now() + Math.min(Math.max(seconds, 30), 36 * 3600) * 1000 };
  await prisma.appState.upsert({ where: { key: BLOCK_KEY }, create: { key: BLOCK_KEY, value }, update: { value } }).catch(() => {});
}

/**
 * GenRank GET 호출. 서버에서만 쓴다(키는 환경변수 GENRANK_API_KEY 로만 읽는다).
 * - 부르기 전에 하루·월·분 한도 몫을 확인하고, 모든 호출을 api_call_log 에 남긴다.
 * - 429 를 포함해 어떤 실패에도 다시 시도하지 않는다.
 */
export async function genrankGet(
  path: string,
  params: Record<string, string | undefined>,
  opts: { bucket: Bucket; purpose: string },
): Promise<unknown> {
  const key = process.env.GENRANK_API_KEY;
  if (!key) throw new GenRankUnavailable("no_key", "GENRANK_API_KEY 가 설정되지 않았습니다.");
  if ((await blockedUntil()) > Date.now()) throw new GenRankUnavailable("rate_limited");
  if (!canSpend(await getBudget(), opts.bucket)) throw new GenRankUnavailable("budget");

  const url = new URL(BASE_URL + path);
  url.searchParams.set("language", "ko");
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);

  // 호출 직전에 기록해 동시에 여러 요청이 와도 한도가 덜 세어지지 않게 한다.
  const log = await prisma.apiCallLog.create({ data: { provider: "genrank", endpoint: path, purpose: `${opts.bucket}:${opts.purpose}` } });

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      cache: "no-store",
      // 방문자가 기다리는 호출은 짧게 끊는다.
      signal: AbortSignal.timeout(opts.bucket === "visit" ? 9_000 : 20_000),
    });
  } catch (e) {
    await prisma.apiCallLog.update({ where: { id: log.id }, data: { status: 0 } });
    const timeout = (e as Error)?.name === "TimeoutError";
    throw new GenRankUnavailable(timeout ? "timeout" : "error", (e as Error).message);
  }
  await prisma.apiCallLog.update({ where: { id: log.id }, data: { status: res.status } });
  await rememberQuota(res.headers);

  if (res.status === 429) {
    await blockFor(Number(res.headers.get("retry-after")) || 60);
    throw new GenRankUnavailable("rate_limited");
  }
  if (res.status === 404 || res.status === 410) throw new GenRankNotFound(path);
  if (!res.ok) throw new GenRankUnavailable("error", `GenRank ${res.status}`);
  return res.json();
}
