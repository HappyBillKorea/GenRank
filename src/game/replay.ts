// 감독의 지시 기록으로 경기를 다시 계산한다. 난수가 경기 안에 있어, 같은 지시를 같은 시각에 넣으면 결과가 늘 같다.
// 오늘의 경기 순위는 서버가 이 계산으로 점수를 매긴다. 기기가 보낸 점수는 쓰지 않는다.
import { choose, clutchOf, type Clutch } from "./clutch";
import { CLUTCH_AT, MATCH_SECONDS } from "./config";
import { attack, attackOn, changeFormation, FORMATIONS, substitute, type Formation, type Match } from "./engine";
import { isShot } from "./motion";
import { playOut, type Act } from "./runner";

/** 한 경기에 남을 수 있는 지시 수. 교체 3번, 포메이션 변경, 승부처 2번을 넉넉히 담는다. */
export const MAX_ACTS = 60;

/** 기기가 보낸 지시 기록을 읽는다. 모양이나 순서가 틀리면 null */
export function readActs(raw: unknown): Act[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_ACTS) return null;
  let last = 0;
  for (const a of raw as Act[]) {
    if (!a || typeof a !== "object" || typeof a.t !== "number" || !(a.t >= last && a.t <= MATCH_SECONDS)) return null;
    last = a.t;
    const ok = a.k === "sub" ? typeof a.out === "string" && typeof a.inn === "string" : a.k === "formation" ? Object.hasOwn(FORMATIONS, a.f) : a.k === "pick" ? a.i === 0 || a.i === 1 : a.k === "offer";
    if (!ok) return null;
  }
  return raw as Act[];
}
/** 규칙에 맞지 않는 지시(없는 선수, 때가 아닌 승부처)가 있으면 null */
export function replay(start: Match, acts: Act[]): Match | null {
  let m = structuredClone(start), clutch: Clutch | null = null;
  const seen: string[] = [];
  for (const a of acts) {
    while (m.schedule.length && m.schedule[0] <= a.t) m = attackOn(m, m.schedule[0]);
    if (a.k === "offer") {
      const at = m.schedule[0], left = at - a.t;
      if (at == null || seen.length >= CLUTCH_AT.length || a.t < CLUTCH_AT[seen.length] || left > 0.91 || left < 0.69) return null;
      if (attack(m, at).events.find((e) => e.t === at && isShot(e))?.side !== "home") return null;
      clutch = clutchOf(m, seen.length, seen);
      seen.push(clutch.title);
    } else if (a.k === "pick") {
      if (!clutch) return null;
      m = choose(m, clutch.choices[a.i]);
      clutch = null;
    } else m = (a.k === "sub" ? substitute(m, a.out, a.inn, a.t) : changeFormation(m, a.f as Formation, a.t))?.match ?? m;
  }
  return playOut(m);
}
