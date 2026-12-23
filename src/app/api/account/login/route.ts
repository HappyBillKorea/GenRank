import type { NextRequest } from "next/server";
import { login } from "@/lib/account/auth";
import { handle, json, setSession, tooMany } from "@/lib/account/http";

export async function POST(req: NextRequest) {
  return handle(req, async (body) => {
    if (tooMany(req)) return json({ error: "many" }, 429);
    const r = await login(body);
    if ("denied" in r) return json({ error: r.denied }, r.denied === "locked" ? 429 : 401);
    await setSession(r.token);
    return json({ me: r.me });
  });
}
