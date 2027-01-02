import "server-only";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_DAYS } from "@/config/account";
import { sessionAccount } from "./auth";

const COOKIE = "rankmon_session";
const MAX_BODY = 6_000_000;

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function setSession(token: string) {
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86400 });
}
export const readToken = async () => (await cookies()).get(COOKIE)?.value ?? null;
export async function clearSession() {
  (await cookies()).delete(COOKIE);
}
export const current = async () => sessionAccount(await readToken());

// 한 주소에서 가입 · 로그인을 쏟아붓는 것을 막는다. 주소는 저장하지 않고 이 프로세스의 메모리에서 10분만 센다.
const WINDOW_MS = 600_000, PER_WINDOW = 60;
const hits = new Map<string, { n: number; until: number }>();
export function tooMany(req: NextRequest, what = ""): boolean {
  const ip = what + (req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local"), now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
  const h = hits.get(ip);
  if (!h || h.until < now) {
    hits.set(ip, { n: 1, until: now + WINDOW_MS });
    return false;
  }
  h.n += 1;
  return h.n > PER_WINDOW;
}

/** 값을 바꾸는 요청의 공통 처리: 같은 사이트에서 온 JSON 만 받고, 오류 내용에 입력값이 섞이지 않게 한다. */
export async function handle(req: NextRequest, run: (body: Record<string, unknown>) => Promise<Response>): Promise<Response> {
  try {
    const origin = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (origin && new URL(origin).host !== host) return json({ error: "origin" }, 403);
    if (!req.headers.get("content-type")?.startsWith("application/json")) return json({ error: "type" }, 415);
    const text = await req.text();
    if (text.length > MAX_BODY) return json({ error: "size" }, 413);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return json({ error: "json" }, 400);
    }
    return await run(body && typeof body === "object" ? (body as Record<string, unknown>) : {});
  } catch (e) {
    // 오류 메시지에는 입력값이 들어 있을 수 있어 종류만 남긴다.
    console.error(`[account] ${req.nextUrl.pathname} 실패: ${(e as Error).name} ${(e as { code?: string }).code ?? ""}`);
    return json({ error: "server" }, 500);
  }
}
