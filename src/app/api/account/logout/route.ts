import type { NextRequest } from "next/server";
import { closeSession } from "@/lib/account/auth";
import { clearSession, handle, json, readToken } from "@/lib/account/http";

export async function POST(req: NextRequest) {
  return handle(req, async () => {
    await closeSession(await readToken());
    await clearSession();
    return json({ ok: true });
  });
}
