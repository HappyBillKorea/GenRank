// 후회 장면: 고른 후보의 데이터 근거가 약한 지점을, 산 뒤에 겪을 수 있는 장면으로 풀어 쓴다.
// 장면마다 어떤 데이터가 약했는지(근거 문장)를 함께 보여 준다. 후기나 사용자 경험을 지어내지 않는다.
// 예산 장면은 사용자가 그 후보 가격을 직접 넣었을 때만 만든다(GenRank 에는 가격 데이터가 없다).
import { budgetLabel, priceOf, priceVsBudget, type Conditions } from "./conditions";
import { eul, ga } from "./ko";
import { whoLabel } from "./purpose";
import { quote } from "./risk";
import type { Bundle, Candidate, RiskResult } from "./types";

export type Scene = {
  key: string;
  title: string;
  body: string;
  /** 이 장면을 고른 근거 (GenRank 응답에서 계산한 문장, 또는 사용자가 넣은 값) */
  basis: string;
  /** 피하는 법 */
  avoid: string;
};

export function buildScenes(c: Candidate, r: RiskResult, b: Pick<Bundle, "surfaces" | "questions" | "results">, cond: Conditions): Scene[] {
  const brand = c.name;
  const scenes: Scene[] = [];
  const user = whoLabel(cond.who);
  const giftTail = cond.gift ? ` 선물 받은 ${user ?? "분"}의 반응이 기대와 달라 교환이나 반품을 알아보게 될 수 있어요.` : "";

  if (!c.measured) {
    scenes.push({
      key: "unmeasured",
      title: "근거를 확인할 수 없는 채로 사는 장면",
      body: `GenRank에서 ${eul(`‘${c.query ?? brand}’`)} 찾지 못했어요. "AI가 추천했다"는 말을 들었더라도, 어느 AI가 어떤 질문에서 추천했는지 확인할 길이 없는 채로 결제하게 돼요.`,
      basis: "GenRank 브랜드 검색(/entities/search) 결과 없음",
      avoid: "후보 이름을 브랜드 이름으로 바꿔 다시 검증하거나, 후기와 가격을 직접 비교해 보세요.",
    });
  }

  const ordered = [...r.factors].filter((x) => x.risk >= 0.5).sort((a, b2) => b2.weight * b2.risk - a.weight * a.risk);
  for (const x of ordered) {
    if (x.key === "coverage") {
      const yes = b.surfaces.filter((s) => c.ai?.some((a) => a.id === s.id && a.mentions > 0));
      scenes.push(
        yes.length === 0
          ? {
              key: "coverage",
              title: "AI 추천을 받았다고 믿고 산 장면",
              body: `${eul(brand)} AI가 추천한 제품이라고 생각하고 샀는데, 최근 4주 동안 이 제품군 질문에서 어느 AI도 ${eul(brand)} 꺼내지 않았다는 걸 나중에 알게 돼요.${giftTail}`,
              basis: x.sentence,
              avoid: "AI가 실제로 추천한 다른 후보와 나란히 놓고 비교해 보세요.",
            }
          : {
              key: "coverage",
              title: "AI 한 곳의 추천만 믿고 산 장면",
              body: `${yes[0].name} 답변에서 본 ${eul(brand)} 골랐는데, 나머지 AI ${b.surfaces.length - yes.length}곳은 최근 4주 동안 이 제품군 질문에서 ${eul(brand)} 꺼내지 않았어요.${giftTail}`,
              basis: x.sentence,
              avoid: "추천하지 않은 AI들이 대신 꼽은 브랜드를 한 번 비교해 보세요.",
            },
      );
    } else if (x.key === "purpose") {
      const q = b.questions.find((y) => y.slug === cond.question);
      const res = cond.question ? b.results[cond.question] : null;
      const kq = res && c.id ? new Set(res.cells.filter((y) => y.entityId === c.id && y.mentions > 0).map((y) => y.modelId)).size : 0;
      const said = kq === 0 ? `어느 AI도 ${eul(brand)} 꺼내지 않았어요` : `AI ${b.surfaces.length}곳 중 ${kq}곳만 ${eul(brand)} 꺼냈어요`;
      scenes.push({
        key: "purpose",
        title: "내 목적과 다른 질문의 추천을 믿고 산 장면",
        body: `내가 고른 질문 ${q ? quote(q.text) : "‘내 목적’"}에서는 ${said}. 다른 상황을 물은 질문에서 추천된 제품을 ${user ? `${user}께 ` : "내게 "}맞는 제품이라 믿고 샀다가, 실제로 쓰는 상황과 맞지 않아 아쉬워할 수 있어요.${giftTail}`,
        basis: x.sentence,
        avoid: "고른 질문에서 여러 AI가 함께 추천한 후보와 비교하고, 같은 상황에서 쓴 사람의 후기를 찾아 읽어 보세요.",
      });
    } else if (x.key === "trend") {
      scenes.push({
        key: "trend",
        title: "내려가는 추천을 산 장면",
        body: `${brand}의 순위 흐름이 약해요. 산 뒤에도 순위가 계속 내려간다면, AI들이 다른 브랜드를 더 자주 꺼내기 시작했다는 뜻이에요.`,
        basis: x.sentence,
        avoid: "순위가 내려간 이유가 될 만한 최근 소식(모델 교체·가격 변경)을 찾아보세요.",
      });
    } else if (x.key === "split") {
      scenes.push({
        key: "split",
        title: "AI마다 말이 다르다는 걸 늦게 안 장면",
        body: `한 AI의 답변만 보고 ${eul(brand)} 골랐는데, 다른 AI에게 같은 걸 물으면 ${ga(brand)} 거의 나오지 않아요. 주변에서 다른 AI 이야기를 듣고 결정이 흔들리게 될 수 있어요.`,
        basis: x.sentence,
        avoid: "추천이 적은 AI에서는 어떤 브랜드를 꼽았는지 GenRank 카테고리 페이지에서 확인해 보세요.",
      });
    }
    if (scenes.length >= 3) break;
  }

  // 예산 대비 가격: 사용자가 이 후보 가격을 직접 넣었을 때만
  const price = priceOf(cond, c.name, c.query);
  const vs = priceVsBudget(price, cond.budget);
  if (vs && vs.over > 0) {
    scenes.unshift({
      key: "price",
      title: "예산을 넘겨 사고 나서 아까워하는 장면",
      body: `${eul(brand)} ${price}만원에 사면 예산(${budgetLabel(cond.budget)})보다 ${vs.over}만원을 더 쓰게 돼요. 다 쓰고 나서 “그 돈이면 다른 것도 됐는데” 하는 생각이 들 수 있어요.`,
      basis: `직접 넣은 가격 ${price}만원 · 예산 ${budgetLabel(cond.budget)} (GenRank 데이터가 아니에요)`,
      avoid: "예산 안의 다른 모델이나 같은 모델의 더 싼 판매처를 먼저 찾아보세요.",
    });
  }

  // GenRank 데이터에 없는 것(가격·재고·반품 조건)에서 생길 수 있는 장면. 데이터가 단단한 후보에도 보여 준다.
  if (scenes.length < 2) {
    scenes.push({
      key: "gap",
      title: "가격과 반품 조건을 안 보고 산 장면",
      body: "AI 추천 근거가 단단해도 GenRank 데이터에는 가격·재고·반품 조건이 없어요. 추천만 보고 바로 결제했다가, 같은 제품을 더 싸게 파는 곳이나 까다로운 반품 조건을 나중에 보게 될 수 있어요.",
      basis: "GenRank 응답에는 가격·판매처 정보가 없음",
      avoid: "체크리스트의 가격 비교와 반품·A/S 확인을 먼저 끝내세요.",
    });
  }
  return scenes.slice(0, 4);
}
