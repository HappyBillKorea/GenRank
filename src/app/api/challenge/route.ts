import type { NextRequest } from "next/server";
import { handle, json, tooMany } from "@/lib/account/http";
import { addChallenge } from "@/lib/challenge";

/** 경기 결과의 고유 주소 만들기 */
export async function POST(req: NextRequest) {
  return handle(req, async (body) => {
    if (tooMany(req, "challenge")) return json({ error: "many" }, 429);
    const r = await addChallenge(body);
    return "refused" in r ? json({ error: r.refused }, 409) : json(r);
  });
}
