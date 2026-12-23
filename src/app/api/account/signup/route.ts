import type { NextRequest } from "next/server";
import { signup } from "@/lib/account/auth";
import { handle, json, setSession, tooMany } from "@/lib/account/http";

export async function POST(req: NextRequest) {
  return handle(req, async (body) => {
    if (tooMany(req)) return json({ error: "many" }, 429);
    const r = await signup(body);
    if ("errors" in r) return json(r, 400);
    await setSession(r.token);
    return json({ me: r.me });
  });
}
