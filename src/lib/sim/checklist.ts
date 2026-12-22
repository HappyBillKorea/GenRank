// 구매 전 체크리스트. 조건과 고른 후보의 위험 요소에서 항목을 만든다.
// 예산은 여기서만 쓴다: 가격을 넣었으면 "예산 대비 가격", 넣지 않았으면 "예산 안에서 가격 비교" 항목이 된다.
import { budgetLabel, priceOf, priceVsBudget, type Conditions } from "./conditions";
import { brandPage, categoryPage } from "./links";
import { quote } from "./risk";
import type { Bundle, Candidate, RiskResult } from "./types";

export type CheckItem = { id: string; text: string; detail?: string; link?: { href: string; label: string } };

export function buildChecklist(c: Candidate, r: RiskResult, b: Pick<Bundle, "category" | "surfaces" | "questions">, cond: Conditions): CheckItem[] {
  const brand = c.name;
  const items: CheckItem[] = [];
  const high = (k: string) => r.factors.some((f) => f.key === k && f.risk >= 0.5);
  const budget = budgetLabel(cond.budget);
  const price = priceOf(cond, c.name, c.query);
  const vs = priceVsBudget(price, cond.budget);
  const noPrice = "GenRank 데이터에는 가격 정보가 없어서 위험도 점수에는 넣지 않았어요.";

  items.push({ id: "review", text: `${brand} 실제 구매 후기 3개 이상 읽기`, detail: "별점보다 ‘아쉬운 점’을 적은 후기를 먼저 보세요." });
  if (vs) {
    items.push({
      id: "price",
      text:
        vs.over > 0
          ? `입력한 가격 ${price}만원이 예산(${budget})보다 ${vs.over}만원 많아요. 판매처 2곳 이상에서 더 싼 곳이 있는지 비교하기`
          : `입력한 가격 ${price}만원이 예산(${budget}) 안인지 판매처 2곳 이상에서 다시 확인하기`,
      detail: noPrice,
    });
  } else {
    items.push({
      id: "price",
      text: budget ? `예산 ${budget} 안에서 같은 모델 가격을 판매처 2곳 이상에서 비교하기` : "같은 모델 가격을 판매처 2곳 이상에서 비교하기",
      detail: noPrice,
    });
  }
  items.push({ id: "return", text: "반품 기간과 ‘개봉 후 반품’ 조건 확인하기" });
  items.push({ id: "as", text: "국내 공식 A/S 센터와 보증 기간 확인하기" });

  const env =
    cond.who === "kid"
      ? "아이 나이에 맞는지, KC 안전 인증 표시가 있는지"
      : cond.who === "parents"
        ? "버튼과 글씨가 크고 다루기 쉬운지"
        : "쓰는 곳의 크기·전원, 가진 기기와 연결되는지";
  items.push({ id: "env", text: cond.note ? `‘${cond.note}’ 환경에서 쓰기 맞는지 확인하기` : "내 사용 환경과 맞는지 확인하기", detail: env });

  if (high("coverage") || high("split")) {
    const no = b.surfaces.filter((s) => !c.ai?.some((a) => a.id === s.id && a.mentions > 0)).map((s) => s.name);
    items.push({
      id: "compare",
      text: no.length ? `추천하지 않은 AI(${no.slice(0, 3).join("·")})가 꼽은 다른 브랜드와 비교하기` : "추천이 적었던 AI가 꼽은 다른 브랜드와 비교하기",
      link: { href: categoryPage(b.category.key), label: `GenRank ${b.category.name} 순위` },
    });
  }
  if (high("purpose")) {
    const q = b.questions.find((x) => x.slug === cond.question);
    items.push({ id: "purpose", text: `${q ? quote(q.text) : "내 목적"} 상황에서 쓴 사람의 후기 따로 찾기` });
  }
  if (high("trend")) items.push({ id: "trend", text: "순위가 내려간 이유가 될 만한 최근 소식(모델 교체·가격 변경) 찾아보기" });
  if (cond.gift) items.push({ id: "gift", text: "선물 받는 분이 교환할 수 있게 교환 방법·영수증 챙기기" });
  if (c.measured && (c.slug || c.id))
    items.push({
      id: "source",
      text: "AI 답변이 근거로 든 출처를 GenRank 브랜드 페이지에서 확인하기",
      link: { href: brandPage((c.slug || c.id)!), label: `GenRank ${brand} 페이지` },
    });
  return items;
}
