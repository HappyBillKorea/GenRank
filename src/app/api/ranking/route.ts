import { current, json } from "@/lib/account/http";
import { ranking } from "@/lib/account/sync";

/** 전체 감독 순위. 로그인하지 않아도 볼 수 있다. */
export async function GET() {
  const me = await current();
  return json(await ranking(me?.id ?? null));
}
