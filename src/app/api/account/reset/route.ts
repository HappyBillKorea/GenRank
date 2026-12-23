import type { NextRequest } from "next/server";
import { current, handle, json } from "@/lib/account/http";
import { resetRecords } from "@/lib/account/sync";

export async function POST(req: NextRequest) {
  return handle(req, async (body) => {
    const me = await current();
    if (!me) return json({ error: "session" }, 401);
    return json({ rev: await resetRecords(me.id, body.scope === "all") });
  });
}
