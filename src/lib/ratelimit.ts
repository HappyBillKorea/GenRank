import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { LIMITS } from "@/config/site";
import { startOfKstDay } from "@/lib/genrank/budget";

export function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET 환경변수가 필요합니다.");
  return s;
}
export function sign(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("hex");
}
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function clientIpHash(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return sign("ip:" + ip).slice(0, 32);
}

type Action = "diagnosis" | "detail" | "generate" | "upload" | "login_fail";
const MAX: Record<Action, number> = {
  diagnosis: LIMITS.ipDiagnosisPerDay,
  detail: LIMITS.ipDetailPerDay,
  generate: LIMITS.ipGeneratePerDay,
  upload: 30,
  login_fail: 10,
};

/** 기록 없이 남은 횟수만 확인한다. */
export async function hasIpQuota(action: Action): Promise<boolean> {
  const ipHash = await clientIpHash();
  const used = await prisma.rateLimitLog.count({ where: { ipHash, action, createdAt: { gte: startOfKstDay() } } });
  return used < MAX[action];
}

/** 같은 IP의 하루 사용량을 확인하고, 허용되면 1회 기록한다. */
export async function consumeIpLimit(action: Action): Promise<boolean> {
  const ipHash = await clientIpHash();
  const used = await prisma.rateLimitLog.count({
    where: { ipHash, action, createdAt: { gte: startOfKstDay() } },
  });
  if (used >= MAX[action]) return false;
  await prisma.rateLimitLog.create({ data: { ipHash, action } });
  return true;
}

// ── 가벼운 봇 차단: 허니팟 필드 + 서명된 폼 발급 시각 ──
export function issueFormToken(): string {
  const ts = Date.now().toString();
  return `${ts}.${sign("form:" + ts)}`;
}
export function checkBot(token: unknown, honeypot: unknown): boolean {
  if (typeof honeypot === "string" && honeypot.trim() !== "") return false;
  if (typeof token !== "string") return false;
  const [ts, sig] = token.split(".");
  if (!ts || !sig || !safeEqual(sig, sign("form:" + ts))) return false;
  const age = Date.now() - Number(ts);
  return age >= 1500 && age <= 6 * 60 * 60 * 1000; // 1.5초 미만 제출은 봇으로 본다
}
