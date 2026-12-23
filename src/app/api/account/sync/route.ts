import type { NextRequest } from "next/server";
import { current, handle, json } from "@/lib/account/http";
import { sync } from "@/lib/account/sync";

export async function POST(req: NextRequest) {
  return handle(req, async (body) => {
    const me = await current();
    // 다른 계정으로 로그인한 탭이 남의 기록을 섞지 않게, 기기가 아는 계정과 같은지 확인한다.
    if (!me || (typeof body.account === "string" && body.account !== me.id)) return json({ error: "session" }, 401);
    const r = await sync(me.id, body);
    return r ? json(r) : json({ error: "save" }, 400);
  });
}
