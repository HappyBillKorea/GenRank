import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { safeEqual, sign } from "@/lib/ratelimit";

const COOKIE = "admin_session";
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function checkAdminPassword(pw: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  return safeEqual(sign("pw:" + pw), sign("pw:" + expected));
}

export async function createAdminSession() {
  const exp = (Date.now() + TTL_MS).toString();
  (await cookies()).set(COOKIE, `${exp}.${sign("admin:" + exp)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL_MS / 1000,
  });
}
export async function destroyAdminSession() {
  (await cookies()).delete(COOKIE);
}
export async function isAdmin(): Promise<boolean> {
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const [exp, sig] = v.split(".");
  if (!exp || !sig) return false;
  return safeEqual(sig, sign("admin:" + exp)) && Number(exp) > Date.now();
}
/** 관리자 페이지·액션 진입 시 반드시 호출한다. */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}
