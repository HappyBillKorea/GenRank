import "server-only";
import { createHash } from "crypto";
import { headers } from "next/headers";
import { LIMITS } from "@/config/site";
import { startOfKstDay } from "@/lib/genrank/budget";

// 방문자 보호 장치. 접속 주소는 저장하지 않는다: 서버 메모리에서만 해시로 세고, 서버가 다시 뜨면 지워진다.

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview|headless|lighthouse|python-requests|curl|wget|httpclient/i;

export async function visitor(): Promise<{ key: string; bot: boolean }> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
  const ua = h.get("user-agent") ?? "";
  const key = createHash("sha256").update(`${process.env.SESSION_SECRET ?? "gr"}:${ip}`).digest("hex").slice(0, 24);
  return { key, bot: BOT.test(ua) };
}

type Slot = { until: number; n: number };
const store = globalThis as { __visitorLimit?: Map<string, Slot> };
const mem = (store.__visitorLimit ??= new Map());

/** key 로 window 동안 max 번까지 허용. 허용하면 1을 센다. */
export function take(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  if (mem.size > 20_000) for (const [k, v] of mem) if (v.until < now) mem.delete(k);
  const cur = mem.get(key);
  if (!cur || cur.until < now) {
    mem.set(key, { until: now + windowMs, n: 1 });
    return true;
  }
  if (cur.n >= max) return false;
  cur.n += 1;
  return true;
}

/** 방문자가 아직 저장되지 않은 자료를 GenRank에서 받아 오게 해도 되는지(자동 수집기는 안 됨, 하루 횟수 제한) */
export async function mayFetchForVisitor(): Promise<boolean> {
  const v = await visitor();
  if (v.bot) return false;
  const msLeft = startOfKstDay(new Date(Date.now() + 86_400_000)).getTime() - Date.now();
  return take(`fetch:${v.key}`, LIMITS.visitorFetchPerDay, Math.max(60_000, msLeft));
}
