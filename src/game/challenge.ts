// 도전 주소: 경기 하나의 조건(두 팀의 선수와 자리, 난수)을 그대로 옮긴다. 능력치는 기기가 보낸 값을 쓰지 않고 서버의 자료에서 다시 찾는다.
import { PLAN_BONUS, type Pos } from "./config";
import { createMatch, FORMATIONS, type Formation, type Match, type Team } from "./engine";
import { youthCard } from "./save";
import { statsOf, type CardData } from "./stats";

/** 선수 하나: 실제 선수는 카드 id, 유소년은 번호와 포지션 */
type Ref = string | [no: number, pos: Pos];
export type TeamSpec = { id: string; name: string; formation: Formation; plan: boolean; field: { c: Ref; role: Pos }[]; bench: Ref[] };
export type Spec = { home: TeamSpec; away: TeamSpec; seed: number };
/** 결과 주소를 보관하는 날 수 */
export const CHALLENGE_DAYS = 90;
/** 늘 열리는 예시 주소 */
export const EXAMPLE_ID = "example";
export const challengePath = (id: string) => `/c/${id}`;
/** 보낸 사람의 기록 */
export type Goal = { id: string; us: number; them: number; rating: number };
export type Challenge = Goal & { kind: string; week: string; day: string | null; homeId: string; awayId: string; start: Match };

const ref = (c: CardData): Ref => (c.youth ? [c.youth.no, c.youth.pos] : c.id);
const side = (t: Team, id: string): TeamSpec => ({ id, name: t.name, formation: t.formation, plan: !!t.plan, field: t.field.map((p) => ({ c: ref(p.card), role: p.role })), bench: t.bench.map((p) => ref(p.card)) });
export const specOf = (start: Match, homeId: string, awayId: string): Spec => ({ home: side(start.home, homeId), away: side(start.away, awayId), seed: start.seed });

const ROLES: Pos[] = ["GK", "FW", "MF", "DF"];
function teamFrom(raw: unknown, cards: Map<string, CardData>, names: Map<string, string>): Team | null {
  const t = raw as TeamSpec | null, name = t && names.get(t.id);
  if (!t || !name || !Object.hasOwn(FORMATIONS, t.formation) || !Array.isArray(t.field) || t.field.length !== 5 || !Array.isArray(t.bench) || t.bench.length > 9) return null;
  const card = (r: Ref) => (typeof r === "string" ? (cards.get(r) ?? null) : Array.isArray(r) && Number.isInteger(r[0]) && r[0] > 30 && r[0] < 60 && ROLES.includes(r[1]) ? youthCard(t.id, name, r[1], r[0]) : null);
  const field = t.field.map((p) => ({ card: card(p?.c), role: p?.role })), bench = t.bench.map(card), all = [...field.map((p) => p.card), ...bench];
  if (all.some((c) => !c) || new Set(all.map((c) => c!.id)).size !== all.length) return null;
  // 자리는 포메이션과 맞아야 하고, 골키퍼는 한 명이 맨 앞이다.
  if (field[0].role !== "GK" || [...field.slice(1).map((p) => p.role)].sort().join() !== [...FORMATIONS[t.formation].roles].sort().join() || field.some((p) => (p.role === "GK") !== (statsOf(p.card!).pos === "GK"))) return null;
  const full = (c: CardData) => ({ card: c, sta: statsOf(c).sta });
  return { name, formation: t.formation, field: field.map((p) => ({ ...full(p.card!), role: p.role })), bench: bench.map((c) => full(c!)), subsLeft: 3, ...(t.plan ? { plan: PLAN_BONUS } : {}) };
}
/** 조건을 읽어 경기를 만든다. 없는 선수나 맞지 않는 자리가 있으면 null */
export function startFrom(raw: unknown, cards: Map<string, CardData>, names: Map<string, string>): Match | null {
  const s = raw as Spec | null;
  if (!s || typeof s !== "object" || !Number.isInteger(s.seed) || Math.abs(s.seed) > 2 ** 32 || s.home?.id === s.away?.id) return null;
  const home = teamFrom(s.home, cards, names), away = teamFrom(s.away, cards, names);
  return home && away ? createMatch(home, away, s.seed) : null;
}
