// 능력치의 근거를 전문 용어 없이 풀어 쓴 문장. 값이 없는 변수는 문장도 없다.
import { TRAIT_NAME, type Trait } from "./config";
import { linked, statsOf, type CardData } from "./stats";

const moved = (now: number, then: number) => (then > now ? `${then - now}계단 상승` : then < now ? `${now - then}계단 하락` : "제자리");

/** 한 줄 요약: "AI 6곳 중 5곳이 언급 · 참고한 사이트 12곳 · 지난주보다 2계단 상승" */
export function summary(c: CardData): string {
  if (c.youth) return "아직 AI 답에 나온 기록이 없는 유소년이에요";
  return [
    `AI ${c.aiTotal}곳 중 ${c.ai}곳이 언급`,
    c.sources != null && `참고한 사이트 ${c.sources}곳`,
    c.prev != null ? `지난주보다 ${moved(c.rank, c.prev)}`.replace("지난주보다 제자리", "지난주와 같은 자리") : "지난주 기록 없음",
  ].filter(Boolean).join(" · ");
}
export type Reason = { stat: string; value: number | string; why: string };
export function reasons(c: CardData): Reason[] {
  if (c.youth) return [];
  const s = statsOf(c), out: Reason[] = [];
  const per = c.trials > 0 ? (c.mentions / c.trials) * 100 : null;
  out.push({ stat: "체력", value: s.sta, why: per != null ? `AI에게 이 부문을 100번 물으면 ${per < 1 ? "1번도 안 되게" : `${Math.round(per)}번쯤`} 이름이 나와요` : `AI ${c.aiTotal}곳 중 ${c.ai}곳이 이름을 꺼냈어요` });
  if (s.chance != null) out.push({ stat: "찬스 메이킹", value: s.chance, why: `이 부문 질문 ${c.questions}개 중 ${Math.min(c.asked!, c.questions)}개에서 이름이 나왔어요` });
  if (s.pass != null) out.push({ stat: "패스", value: s.pass, why: c.sources ? `AI가 이 이름을 말할 때 서로 다른 사이트 ${c.sources}곳을 참고했어요` : "AI가 이 이름을 말할 때 참고한 주요 사이트가 없어요" });
  if (s.growth != null) out.push({ stat: "성장성", value: s.growth, why: `4주 전과 견주면 ${moved(c.rank, c.old!)}이에요` });
  out.push({ stat: "컨디션", value: s.form > 0 ? `▲${s.form}` : s.form < 0 ? `▼${-s.form}` : "–", why: c.prev != null ? (c.prev === c.rank ? "지난주와 같은 자리예요" : `지난주보다 ${moved(c.rank, c.prev)}했어요`) : "지난주 기록이 없어 그대로 둬요" });
  return out;
}

/** 특성. mates 는 함께 뛰는 동료다(케미). */
export function traitsOf(c: CardData, mates: CardData[] = []): { trait: Trait; name: string; why: string }[] {
  const s = statsOf(c), out: { trait: Trait; name: string; why: string }[] = [];
  const add = (trait: Trait, why: string) => out.push({ trait, name: TRAIT_NAME[trait], why });
  if (s.all) add("all", `AI ${c.aiTotal}곳이 모두 언급했어요. 경기 중에 덜 지쳐요.`);
  if (s.special) add("special", "AI 한 곳만 알아본 선수예요. 슛할 때 득점 확률이 올라요.");
  const pals = [...new Set(mates.filter((m) => linked(c, m)).map((m) => m.team))];
  if (pals.length) add("chem", `AI 답에 ${pals.slice(0, 2).join(", ")}${pals.length > 2 ? " 등" : ""}과(와) 함께 자주 나와요. 같이 뛰면 공격과 수비가 좋아져요.`);
  return out;
}
