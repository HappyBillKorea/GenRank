import { connection } from "next/server";
import { readSnapshot } from "@/game/server";
import { Game } from "@/game/ui/Game";

// 저장해 둔 이번 주 선수 자료만 읽는다. 이 화면은 GenRank 를 부르지 않는다.
export default async function Page() {
  await connection();
  const snapshot = await readSnapshot().catch((e: Error) => {
    console.error(`[game] 선수 자료를 읽지 못함: ${e.message}`);
    return null;
  });
  return <Game snapshot={snapshot} />;
}
