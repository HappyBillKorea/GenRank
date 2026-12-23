import type { NextRequest } from "next/server";
import { withdraw } from "@/lib/account/auth";
import { clearSession, current, handle, json } from "@/lib/account/http";

/** 지금 로그인한 감독. 이메일은 내보내지 않는다. */
export async function GET() {
  return json({ me: await current() });
}
/** 회원 탈퇴 */
export async function DELETE(req: NextRequest) {
  return handle(req, async (body) => {
    const me = await current();
    if (!me) return json({ error: "session" }, 401);
    const denied = await withdraw(me.id, typeof body.password === "string" ? body.password : "");
    if (denied) return json({ error: denied.denied }, denied.denied === "locked" ? 429 : 403);
    await clearSession();
    return json({ ok: true });
  });
}
