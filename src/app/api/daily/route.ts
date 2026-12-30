import type { NextRequest } from "next/server";
import { current, handle, json, tooMany } from "@/lib/account/http";
import { boardOf, deviceOf, enter, rename } from "@/lib/daily";

const who = async () => ({ device: await deviceOf(), account: (await current())?.id ?? null });

/** 오늘의 경기 전국 순위. 로그인하지 않아도 볼 수 있다. */
export async function GET() {
  try {
    return json(await boardOf(await who()));
  } catch (e) {
    console.error(`[daily] 순위를 읽지 못함: ${(e as Error).name}`);
    return json({ error: "server" }, 503);
  }
}
/** 끝난 경기 올리기. 점수는 받지 않고, 감독의 지시로 서버가 다시 계산한다. */
export async function POST(req: NextRequest) {
  return handle(req, async (body) => {
    if (tooMany(req)) return json({ error: "many" }, 429);
    const r = await enter({ device: (await deviceOf(true))!, account: (await current())?.id ?? null }, body);
    return "refused" in r ? json({ error: r.refused }, 409) : json(r);
  });
}
/** 순위에 보일 이름 정하기 */
export async function PATCH(req: NextRequest) {
  return handle(req, async (body) => {
    if (tooMany(req)) return json({ error: "many" }, 429);
    const r = await rename(await who(), body);
    return "error" in r ? json({ error: "nickname", text: r.error }, 400) : json(r);
  });
}
