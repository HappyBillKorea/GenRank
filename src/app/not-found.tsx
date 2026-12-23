import Link from "next/link";
import { GAME_NAME } from "@/game/config";

export default function NotFound() {
  return (
    <main className="splash">
      <h1 className="title-s">없는 화면이에요</h1>
      <Link className="btn" href="/">{GAME_NAME} 시작하기</Link>
    </main>
  );
}
