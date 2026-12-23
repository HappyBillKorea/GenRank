import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { Prisma } from "@prisma/client";
import { checkSignup, LOGIN_LOCK_MINUTES, LOGIN_MAX_FAILS, nicknameKey, POLICY_DATE, RETENTION_DAYS, SESSION_DAYS, tidyEmail, tidyNickname, type FieldErrors, type SignupForm } from "@/config/account";
import { prisma } from "@/lib/db";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const DAY = 86_400_000;
// argon2id, OWASP 권장값(메모리 19MiB · 2회 · 1줄)
const COST = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
/** 없는 이메일도 같은 시간이 걸리게 견주는 가짜 해시 */
let dummy: Promise<string> | null = null;

export type Me = { id: string; nickname: string };
const text = (v: unknown) => (typeof v === "string" ? v : "");

async function openSession(accountId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await prisma.accountSession.create({ data: { tokenHash: sha(token), accountId, expiresAt: new Date(Date.now() + SESSION_DAYS * DAY) } });
  return token;
}
export async function sessionAccount(token: string | null): Promise<Me | null> {
  if (!token) return null;
  const s = await prisma.accountSession.findUnique({ where: { tokenHash: sha(token) }, select: { expiresAt: true, account: { select: { id: true, nickname: true } } } });
  return s && s.expiresAt.getTime() > Date.now() ? s.account : null;
}
export async function closeSession(token: string | null) {
  if (token) await prisma.accountSession.deleteMany({ where: { tokenHash: sha(token) } });
}

export async function signup(body: Record<string, unknown>): Promise<{ errors: FieldErrors } | { me: Me; token: string }> {
  const f: SignupForm = { nickname: text(body.nickname), email: text(body.email), password: text(body.password), confirm: text(body.confirm), agree: body.agree === true };
  const errors = checkSignup(f);
  const nickname = tidyNickname(f.nickname), key = nicknameKey(f.nickname), email = tidyEmail(f.email);
  const taken = await prisma.account.findMany({ where: { OR: [{ nicknameKey: key }, { email }] }, select: { nicknameKey: true, email: true } });
  if (!errors.nickname && taken.some((x) => x.nicknameKey === key)) errors.nickname = "이미 쓰고 있는 닉네임이에요.";
  if (!errors.email && taken.some((x) => x.email === email)) errors.email = "이미 가입된 이메일이에요.";
  if (Object.keys(errors).length) return { errors };
  try {
    const me = await prisma.account.create({ data: { nickname, nicknameKey: key, email, passwordHash: await hash(f.password, COST), agreedAt: new Date(), policyDate: POLICY_DATE }, select: { id: true, nickname: true } });
    return { me, token: await openSession(me.id) };
  } catch (e) {
    // 같은 순간에 두 사람이 같은 값으로 가입한 경우
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return { errors: JSON.stringify(e.meta ?? "").includes("nickname") ? { nickname: "이미 쓰고 있는 닉네임이에요." } : { email: "이미 가입된 이메일이에요." } };
    throw e;
  }
}

export type Denied = { denied: "wrong" | "locked" };
/** 비밀번호 확인. 틀린 이유는 가르쳐 주지 않는다. 시도를 먼저 세고 맞으면 지워서, 한꺼번에 여러 번 보내도 횟수를 넘지 못한다. */
async function check(email: string, password: string): Promise<Me | Denied> {
  const key = sha(email), since = new Date(Date.now() - LOGIN_LOCK_MINUTES * 60_000);
  const rows = await prisma.$queryRaw<{ fails: number }[]>`
    INSERT INTO login_attempts (email_hash, fails, updated_at) VALUES (${key}, 1, ${new Date()})
    ON CONFLICT (email_hash) DO UPDATE SET
      fails = CASE WHEN login_attempts.updated_at < ${since} THEN 1 ELSE login_attempts.fails + 1 END,
      updated_at = CASE WHEN login_attempts.fails >= ${LOGIN_MAX_FAILS} AND login_attempts.updated_at >= ${since} THEN login_attempts.updated_at ELSE EXCLUDED.updated_at END
    RETURNING fails`;
  if (rows[0].fails > LOGIN_MAX_FAILS) return { denied: "locked" };
  const a = await prisma.account.findUnique({ where: { email }, select: { id: true, nickname: true, passwordHash: true } });
  const ok = await verify(a?.passwordHash ?? (await (dummy ??= hash(randomBytes(16).toString("hex"), COST))), password.slice(0, 1024));
  if (!a || !ok) return { denied: rows[0].fails >= LOGIN_MAX_FAILS ? "locked" : "wrong" };
  await prisma.loginAttempt.deleteMany({ where: { emailHash: key } });
  return { id: a.id, nickname: a.nickname };
}
export async function login(body: Record<string, unknown>): Promise<Denied | { me: Me; token: string }> {
  const me = await check(tidyEmail(text(body.email)), text(body.password));
  if ("denied" in me) return me;
  await prisma.account.update({ where: { id: me.id }, data: { lastSeenAt: new Date() } });
  return { me, token: await openSession(me.id) };
}

/** 회원 탈퇴. 비밀번호를 다시 확인한 뒤 계정을 지운다. 경기 기록과 세션은 함께 지워진다(외래 키 CASCADE). */
export async function withdraw(id: string, password: string): Promise<Denied | null> {
  const a = await prisma.account.findUnique({ where: { id }, select: { email: true } });
  if (!a) return null;
  const me = await check(a.email, password);
  if ("denied" in me) return me;
  await prisma.account.delete({ where: { id } });
  return null;
}

/** 보관 기간이 지난 계정, 끝난 세션, 오래된 실패 기록을 지운다. 서버의 3시간 작업이 부른다. */
export async function purgeAccounts(now = Date.now()): Promise<number> {
  const { count } = await prisma.account.deleteMany({ where: { lastSeenAt: { lt: new Date(now - RETENTION_DAYS * DAY) } } });
  await prisma.accountSession.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
  await prisma.loginAttempt.deleteMany({ where: { updatedAt: { lt: new Date(now - DAY) } } });
  return count;
}
