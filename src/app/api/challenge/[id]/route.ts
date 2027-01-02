import { json } from "@/lib/account/http";
import { readChallenge } from "@/lib/challenge";

/** 도전 주소의 경기 조건과 보낸 사람의 점수 */
export async function GET(_: Request, { params }: RouteContext<"/api/challenge/[id]">) {
  try {
    const c = await readChallenge((await params).id);
    return c ? json(c) : json({ error: "gone" }, 404);
  } catch (e) {
    console.error(`[challenge] 읽지 못함: ${(e as Error).name}`);
    return json({ error: "server" }, 503);
  }
}
