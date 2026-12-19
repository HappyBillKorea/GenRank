import "server-only";
import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { sign } from "@/lib/ratelimit";
import { BURST_MAX, BURST_WINDOW_MINUTES, REPEAT_WINDOW_HOURS } from "@/config/dangol";

// 단골집 조회의 중복·연속 등록 방지.
//
// 기기마다 임의의 값(쿠키 gr_dev)을 하나 심어 두고, 서버에는 그 값을 "가게 id" 또는 "시간대"와 함께
// 비밀값으로 해시한 결과만 기한과 함께 적는다(dangol_guards). 접속 주소·브라우저 정보·기기 값 자체는 저장하지 않는다.
// 해시는 줄마다 재료가 달라서, 저장된 줄들만 봐서는 어느 기기인지도, 어느 가게인지도, 같은 기기의 줄인지도 알 수 없다.

const COOKIE = "gr_dev";

/**
 * 이 기기에 심어 둔 임의의 값. 없으면 새로 만들어 심는다. (쿠키를 쓰므로 서버 액션 안에서만 부른다)
 * fresh: 이번 요청에 값이 없어서 방금 만든 경우
 */
export async function deviceToken(): Promise<{ token: string; fresh: boolean }> {
  const jar = await cookies();
  const cur = jar.get(COOKIE)?.value;
  if (cur && /^[A-Za-z0-9_-]{20,64}$/.test(cur)) return { token: cur, fresh: false };
  const token = randomBytes(18).toString("base64url");
  jar.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365, path: "/" });
  return { token, fresh: true };
}

const guardKey = (kind: "v" | "r", token: string, what: string) => `${kind}:${sign(`dangol:${kind}:${token}:${what}`)}`;

/**
 * 이번 조회를 횟수에 넣어도 되는지. 같은 기기가 같은 가게를 24시간 안에 이미 조회했으면 false.
 * 넣어도 되면 표시를 남긴다(24시간 뒤 만료).
 */
export async function countsAsNewVisit(token: string, shopId: string): Promise<boolean> {
  const key = guardKey("v", token, shopId);
  const now = new Date();
  const row = await prisma.dangolGuard.findUnique({ where: { key } });
  if (row && row.expiresAt > now) return false;
  const expiresAt = new Date(now.getTime() + REPEAT_WINDOW_HOURS * 60 * 60 * 1000);
  await prisma.dangolGuard.upsert({ where: { key }, create: { key, expiresAt }, update: { expiresAt, count: 1 } });
  return true;
}

const burstKey = (token: string) => {
  const windowMs = BURST_WINDOW_MINUTES * 60 * 1000;
  const slot = Math.floor(Date.now() / windowMs);
  return { key: guardKey("r", token, String(slot)), expiresAt: new Date((slot + 1) * windowMs) };
};

/** 같은 기기의 연속 등록 제한(10분에 5곳). 한 번 부를 때마다 1곳으로 세고, 넘으면 false. */
export async function allowBurst(token: string): Promise<boolean> {
  const { key, expiresAt } = burstKey(token);
  const row = await prisma.dangolGuard.upsert({ where: { key }, create: { key, expiresAt }, update: { count: { increment: 1 } } });
  return row.count <= BURST_MAX;
}

/** 저장으로 이어지지 않은 요청(후보를 보여 줬거나 받지 못한 이름)은 센 것을 되돌린다. */
export async function refundBurst(token: string): Promise<void> {
  const { key } = burstKey(token);
  await prisma.dangolGuard.updateMany({ where: { key, count: { gt: 0 } }, data: { count: { decrement: 1 } } });
}

/** 기한이 지난 표시를 지운다 */
export async function sweepGuards(): Promise<void> {
  await prisma.dangolGuard.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}
