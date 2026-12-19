import "server-only";
import { prisma } from "@/lib/db";
import { Bucket, canSpend, getBudget } from "./budget";

// GENRANK_BASE_URL 은 로컬 개발용 모의 서버(scripts/mock-genrank.mjs)를 가리킬 때만 쓴다.
const BASE_URL = process.env.GENRANK_BASE_URL || "https://www.genrank.com/api/v2";

/** 예산 소진·429·키 미설정 등으로 GenRank 를 호출할 수 없을 때. 호출부는 캐시로 대체한다. */
export class GenRankUnavailable extends Error {
  constructor(public reason: "budget" | "rate_limited" | "no_key" | "error", message?: string) {
    super(message ?? reason);
  }
}

export class GenRankNotFound extends Error {}

/** GenRank 가 응답 헤더로 알려주는 오늘·이번 달 남은 할당량을 저장한다(관리자 화면 표시용). */
async function rememberQuota(h: Headers) {
  const n = (name: string) => {
    const v = h.get(name);
    return v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null;
  };
  const value = {
    dayLimit: n("x-quota-limit"), dayRemaining: n("x-quota-remaining"),
    monthLimit: n("x-quota-month-limit"), monthRemaining: n("x-quota-month-remaining"),
    at: new Date().toISOString(),
  };
  if (value.dayRemaining == null && value.monthRemaining == null) return;
  await prisma.appState.upsert({ where: { key: "genrank_quota" }, create: { key: "genrank_quota", value }, update: { value } }).catch(() => {});
}

/**
 * GenRank GET 호출. 서버 전용.
 * - 호출 전 예산(일/월/분) 확인, 모든 호출을 api_call_log 에 기록
 * - 429 포함 어떤 실패에도 재시도하지 않는다
 */
export async function genrankGet(
  path: string,
  params: Record<string, string | undefined>,
  opts: { bucket: Bucket; purpose: string },
): Promise<unknown> {
  const key = process.env.GENRANK_API_KEY;
  if (!key) throw new GenRankUnavailable("no_key", "GENRANK_API_KEY 가 설정되지 않았습니다.");

  const budget = await getBudget();
  if (!canSpend(budget, opts.bucket)) throw new GenRankUnavailable("budget");

  const url = new URL(BASE_URL + path);
  url.searchParams.set("language", "ko");
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);

  // 호출 직전에 기록해 동시 요청에서도 예산이 과소 계산되지 않게 한다.
  const log = await prisma.apiCallLog.create({
    data: { provider: "genrank", endpoint: path, purpose: `${opts.bucket}:${opts.purpose}` },
  });

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      cache: "no-store",
      // 방문자 요청 중의 호출은 화면이 오래 멈추지 않게 더 짧게 끊는다.
      signal: AbortSignal.timeout(opts.bucket === "user" || opts.bucket === "fav" ? 8_000 : 15_000),
    });
  } catch (e) {
    await prisma.apiCallLog.update({ where: { id: log.id }, data: { status: 0 } });
    throw new GenRankUnavailable("error", (e as Error).message);
  }
  await prisma.apiCallLog.update({ where: { id: log.id }, data: { status: res.status } });
  await rememberQuota(res.headers);

  if (res.status === 429) throw new GenRankUnavailable("rate_limited");
  if (res.status === 404 || res.status === 410) throw new GenRankNotFound(path);
  if (!res.ok) throw new GenRankUnavailable("error", `GenRank ${res.status}`);
  return res.json();
}
