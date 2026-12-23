// 동작 그림(-m.webp)의 칸 번호. scripts/poses.py 가 만드는 순서와 같다.
import { paceOf, type Actor, type Scene } from "../motion";

export const FRAMES = 24;
export const F = { run: 0, idle: 8, wind: 10, strike: 11, follow: 12, lunge: 13, slide: 14, stumble: 15, cheer: 16, land: 17, tired: 18, trap: 22, regret: 23 };

/** 지금 이 선수가 보여 줄 동작 */
export function moveOf(s: Pick<Scene, "play" | "clock">, a: Actor): number {
  const v = Math.hypot(a.vx, a.vy);
  if (a.jump > 0) return Math.abs(Math.sin((1.3 - a.jump) * 7.2)) > 0.35 ? F.cheer : F.land;
  // 골키퍼의 13~15칸은 도약 · 다이빙 · 착지다.
  if (a.role === "GK" && a.dive > 0) return a.dive > 0.64 ? F.lunge : a.dive > 0.16 ? F.slide : F.stumble;
  if (a.role !== "GK") {
    if (a.kick > 0) return a.kick > 0.27 ? F.strike : F.follow;
    if (s.play && !s.play.shot && s.play.e.id === a.id && s.play.t > s.play.build - 0.2) return F.wind;
    if (a.slide > 0) return a.slide > 0.32 ? F.lunge : F.slide;
    if (a.stun > 0) return F.stumble;
  }
  if (a.regret > 0) return F.regret;
  if (a.pass > 0) return a.pass > 0.16 ? F.wind : F.trap;
  if (a.trap > 0) return F.trap;
  if (v < 6) return F.idle + (Math.floor(s.clock * 2.4 + a.phase) % 2);
  // 지친 선수는 상체를 숙이고 무릎을 덜 올린다.
  return paceOf(a.sta, a.all) < 0.6 ? F.tired + (Math.floor(a.step * 0.7) % 4) : F.run + (Math.floor(a.step) % 8);
}
