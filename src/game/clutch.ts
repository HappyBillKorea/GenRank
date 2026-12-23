// 승부처 선택과 상대 약점. 고르지 않거나 공략하지 않으면 경기 계산은 그대로다.
import { PLAN_BONUS } from "./config";
import { chanceAvg, effective, FORMATIONS, goalParts, passAvg, type Formation, type Match, type Player, type Team } from "./engine";
import { ieyo } from "./ko";
import { clamp, statsOf, type CardData } from "./stats";

export type Choice = { name: string; /** 고르면 우리 공격의 득점 확률 */ p: number; /** 이유와 대가 */ why: string; cost: string; add: number; risk: number; sta: number; only?: string };
export type Clutch = { title: string; now: number; choices: [Choice, Choice] };

const pct = (v: number) => `${Math.round(v * 100)}%p`;
/** 우리 공격 직전의 갈림길. no 는 이번 경기의 몇 번째 승부처인지(0부터), seen 은 이번 경기에 이미 나온 상황(다시 나오지 않는다) */
export function clutchOf(m: Match, no: number, seen: string[] = []): Clutch {
  const field = m.home.field.filter((p) => p.role !== "GK");
  const star = [...field].sort((a, b) => effective(b).atk - effective(a).atk)[0], s = statsOf(star.card), name = star.card.label;
  const pass = passAvg(m.home), chance = chanceAvg(m.home), now = goalParts(m.home, m.away).total;
  const make = (c: Omit<Choice, "p"> & { shooter?: Player }): Choice => {
    const { shooter, ...rest } = c;
    return { ...rest, only: shooter?.card.id, p: goalParts(m.home, m.away, shooter, c.add).total };
  };
  const solo = make({ name: `${name} 단독 돌파`, why: `공격력 ${s.atk}`, cost: `${name} 체력 -15`, add: clamp((effective(star).atk - 45) * 0.007, 0.03, 0.2), risk: 0, sta: -15, shooter: star });
  const link = pass == null ? null : make({ name: "패스로 풀어 가기", why: `팀 패스 평균 ${Math.round(pass)}`, cost: "모두 체력 -5", add: clamp((pass - 70) * 0.0075, 0.03, 0.2), risk: 0, sta: -5 });
  const set = chance == null ? null : make({ name: "약속된 세트피스", why: `찬스 메이킹 평균 ${Math.round(chance)}`, cost: "모두 체력 -3", add: clamp((chance - 58) * 0.009, 0.03, 0.2), risk: 0, sta: -3 });
  const direct = make({ name: `${name} 직접 슛`, why: s.special ? "스페셜리스트" : `공격력 ${s.atk}`, cost: "대가 없음", add: s.special ? 0.14 : 0.08, risk: 0, sta: 0, shooter: star });
  const allIn = make({ name: "모두 올려 몰아붙이기", why: "수비까지 공격에 가담", cost: `다음 실점 확률 +${pct(0.12)}`, add: 0.2, risk: 0.12, sta: 0 });
  const rest = make({ name: "숨 고르기", why: "공을 돌리며 회복", cost: "모두 체력 +12", add: 0, risk: 0, sta: 12 });
  const kinds: Clutch[] = [];
  // 패스 기록이 없는 팀에도 상황이 둘 이상 있게, 역습은 늘 넣는다.
  kinds.push({ title: "역습 기회!", now, choices: [solo, link ?? rest] });
  if (set) kinds.push({ title: "좋은 위치에서 프리킥!", now, choices: [direct, set] });
  kinds.push({ title: "승부를 걸 시간!", now, choices: [allIn, rest] });
  const left = kinds.filter((k) => !seen.includes(k.title)), pool = left.length ? left : kinds;
  return pool[((Math.imul(m.home.field.length + m.goals.length * 7 + (m.seed | 1), 0x9e3779b1) >>> 16) + no) % pool.length];
}
export function choose(prev: Match, c: Choice): Match {
  const m = structuredClone(prev);
  for (const p of m.home.field) if (p.role !== "GK" && (!c.only || p.card.id === c.only)) p.sta = clamp(p.sta + c.sta, 0, 100);
  if (c.add > 0 || c.only) m.boost = { add: c.add, shooter: c.only };
  if (c.risk > 0) m.risk = c.risk;
  m.gain += c.add - c.risk;
  return m;
}

/** 상대 약점 하나와 공략법. 모두 그 팀 선발의 실제 능력치에서 고른다. */
export type Weakness = { text: string; plan: string; met: (xi: CardData[], f: Formation) => boolean };
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b) / xs.length : null);
/** 게임에 나오는 팀들의 선발 평균과 퍼진 정도(2026-12-20 주 69팀). 약점은 다른 팀보다 얼마나 처지는지로 고른다. */
const USUAL = { def: [66, 11], atk: [63, 8], sta: [60, 6.5], pass: [90, 9], chance: [76, 9.5] } as const;
const z = (k: keyof typeof USUAL, v: number) => (v - USUAL[k][0]) / USUAL[k][1];
/** 공략에 필요한 선수의 능력치 */
const NEED = { sta: 65, pass: 95 };
export function weaknessOf(rival: Team, squad: CardData[]): Weakness {
  const cards = rival.field.map((p) => p.card);
  const many = (key: "sta" | "pass", n: number) => (xi: CardData[]) => xi.filter((c) => !c.youth && (statsOf(c)[key] ?? 0) >= NEED[key]).length >= n;
  const shape = (f: Formation) => ({ plan: `${FORMATIONS[f].name}(${FORMATIONS[f].shape})으로 나가기`, met: (_: CardData[], x: Formation) => x === f });
  const seen = cards.filter((c) => !c.youth).map(statsOf);
  const def = avg(rival.field.filter((p) => p.role === "GK" || p.role === "DF").map((p) => statsOf(p.card).def))!, atk = avg(rival.field.filter((p) => p.role !== "GK").map((p) => statsOf(p.card).atk))!;
  // 점수가 낮을수록 두드러진 약점. 카드에 보이는 실제 능력치만 견준다.
  const list: { at: number; w: Weakness }[] = [
    { at: z("def", def), w: { text: `골문 앞이 약해요. 수비 평균이 ${ieyo(String(Math.round(def)))}.`, ...shape("attack") } },
    { at: -z("atk", atk), w: { text: `공격에 치우친 팀이에요. 공격 평균은 ${Math.round(atk)}, 막고 나서 역습하기 좋아요.`, ...shape("defense") } },
  ];
  const sta = avg(seen.map((x) => x.sta)), pass = avg(seen.flatMap((x) => x.pass ?? [])), chance = avg(seen.flatMap((x) => x.chance ?? []));
  if (sta != null) list.push({ at: z("sta", sta), w: { text: `후반에 빨리 지쳐요. 체력 평균이 ${ieyo(String(Math.round(sta)))}.`, plan: `체력 ${NEED.sta} 이상 선수 2명 선발`, met: many("sta", 2) } });
  if (pass != null) list.push({ at: z("pass", pass), w: { text: `패스가 잘 끊겨요. 패스 평균이 ${ieyo(String(Math.round(pass)))}.`, plan: `패스 ${NEED.pass} 이상 선수 3명 선발`, met: many("pass", 3) } });
  if (chance != null) list.push({ at: z("chance", chance), w: { text: `기회를 잘 못 만들어요. 찬스 메이킹 평균이 ${ieyo(String(Math.round(chance)))}.`, ...shape("balanced") } });
  // 내 선수단으로 할 수 없는 공략은 내놓지 않는다.
  const can = (w: Weakness) => (Object.keys(FORMATIONS) as Formation[]).some((f) => w.met(squad, f));
  return list.filter((x) => can(x.w)).sort((a, b) => a.at - b.at)[0].w;
}
/** 공략에 맞는 선발이면 우리 팀에 효과를 붙인다. */
export const withPlan = (mine: Team, w: Weakness): Team => (w.met(mine.field.map((p) => p.card), mine.formation) ? { ...mine, plan: PLAN_BONUS } : mine);
