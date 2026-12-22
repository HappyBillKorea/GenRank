import type { Metadata } from "next";
import Link from "next/link";
import { DIFFERENCE } from "@/config/site";
import { genrankHome, methodologyPage } from "@/lib/sim/links";
import { WEIGHTS } from "@/lib/sim/risk";

export const metadata: Metadata = {
  title: "후회 위험도 계산 방식",
  description: "구매 후회 방지 시뮬레이터가 GenRank.com API의 어떤 엔드포인트와 필드로 후회 위험도를 계산하는지, 요소별 비중과 식, 쓰지 않는 데이터까지 모두 적었어요.",
};

const ROWS: { factor: string; weight: number | null; endpoint: string; fields: string; rule: string }[] = [
  {
    factor: "추천한 AI 수",
    weight: WEIGHTS.coverage,
    endpoint: "GET /categories/{key}/matrix",
    fields: "surfaces[] (model_id, name, role=scored), rows[].cells[].mentions",
    rule: "mentions > 0 인 AI 수 k (한국 지수 n=6곳). k ≤ 1 이면 위험 1, 아니면 (n − k) ÷ (n − 1)",
  },
  {
    factor: "내 목적 질문에서 언급됐는지",
    weight: WEIGHTS.purpose,
    endpoint: "GET /categories/{key}/questions → GET /questions/{slug}/results",
    fields: "questions[].slug, text (사용자가 고름) → cells_4w.cells[] (entity_id, model_id, mentions, trials, mean_rank)",
    rule: "고른 질문에서 이 후보를 언급한 AI 수 kq. kq = 0 이면 1, 아니면 0.8 × (n − kq) ÷ (n − 1). 질문을 고르지 않으면 이 요소는 빼고 계산",
  },
  {
    factor: "순위 변동",
    weight: WEIGHTS.trend,
    endpoint: "GET /categories/{key}/rankings",
    fields: "rankings[].rank, rankings[].previous_rank, week_start",
    rule: "오름 0 · 그대로 0.15 · 1~2계단 내림 0.55 · 3계단 이상 0.7 + 0.05 × (계단 − 3) · 새로 들어옴 0.5 · 상위 50곳 밖 0.8",
  },
  {
    factor: "AI마다 갈리는 정도",
    weight: WEIGHTS.split,
    endpoint: "GET /categories/{key}/matrix",
    fields: "rows[].cells[].mentions ÷ cells[].trials (AI별 언급률), rows[].total.mentions ÷ total.trials (전체 언급률)",
    rule: "AI별 언급률이 전체 언급률에서 벗어난 정도의 평균 ÷ 전체 언급률 (최대 1)",
  },
];

export default function HowPage() {
  return (
    <main className="wrap grid grid-cols-1 gap-10 py-8 sm:py-12">
      <header className="grid gap-3">
        <h1 className="text-[30px] leading-[1.2] font-extrabold tracking-[-0.03em] sm:text-[40px]">후회 위험도 계산 방식</h1>
        <p className="max-w-[42rem] text-[17px] leading-relaxed text-sub">
          {DIFFERENCE.first} {DIFFERENCE.second} 그래서 점수는 “이 제품이 좋은가”가 아니라 “AI가 추천했다는 근거가 얼마나 단단한가”를 뜻해요.
        </p>
      </header>

      <section className="grid gap-4">
        <h2 className="h-section">쓰는 GenRank API 필드</h2>
        <p className="text-sub">요소마다 0(위험 없음)~1(위험 큼)을 계산하고 비중으로 평균해 0~100점으로 바꿔요. 0~34 낮음 · 35~59 보통 · 60~100 높음.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b-2 border-ink">
                <th className="py-2 pr-3">요소</th>
                <th className="py-2 pr-3">비중</th>
                <th className="py-2 pr-3">엔드포인트</th>
                <th className="py-2 pr-3">필드</th>
                <th className="py-2">위험(0~1) 계산</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.factor} className="border-b border-line align-top">
                  <td className="py-2.5 pr-3 font-semibold">{r.factor}</td>
                  <td className="py-2.5 pr-3 tabular-nums">{r.weight}</td>
                  <td className="py-2.5 pr-3 font-mono text-[12.5px]">{r.endpoint}</td>
                  <td className="py-2.5 pr-3 font-mono text-[12.5px]">{r.fields}</td>
                  <td className="py-2.5">{r.rule}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="grid list-disc gap-1.5 pl-5 text-[15px] leading-relaxed">
          <li>
            매트릭스 상위 50곳 밖의 후보는 사용자가 이름을 넣거나 골랐을 때만 <code>GET /entities/{"{id}"}</code>를 불러, 이 제품군 질문의 questions[].models[] (mentions, trials)를 더해 cells·total 대신 써요. 같은 응답의 inclusion_rate_4w, mean_rank는 근거 화면과 후회 장면에 보여 줘요.
          </li>
          <li>입력한 후보 이름은 순위 목록에 없을 때만 <code>GET /entities/search</code>로 GenRank 브랜드를 찾아요. 찾지 못하면 점수를 매기지 않고 “아직 측정 데이터가 없어요”라고 보여 줘요.</li>
          <li>필요한 응답을 받지 못한 요소는 지어내지 않고 빼고 계산해요. 뺀 요소와 이유는 후보마다 ‘계산 근거’에 적혀 있어요.</li>
        </ul>
      </section>

      <section className="grid gap-3">
        <h2 className="h-section">점수에 넣지 않는 것</h2>
        <ul className="grid list-disc gap-1.5 pl-5 text-[15px] leading-relaxed">
          <li>가격과 예산: GenRank API에는 가격 데이터가 없어요. 후보를 예산으로 거르지 않고, 사용자가 후보 가격을 직접 넣었을 때만 “예산 대비 가격”으로 체크리스트와 후회 장면에 반영해요.</li>
          <li>누가 쓰는지, 선물인지, 직접 적은 상황: 질문과 견줘 점수를 내지 않아요. 목적 일치는 GenRank 질문 목록에서 고른 질문 하나로만 계산해요. 제품 링크를 넣으면 제품 이름·가격대와 낱말이 겹치는 질문을 자동으로 골라 두고, 결과에서 바꿀 수 있어요. 겹치는 질문이 없으면 목적 일치는 빼고 계산해요. 적은 내용은 후회 장면과 체크리스트 문장에 써요.</li>
          <li>후기·별점·판매량: GenRank 데이터가 아니라 쓰지 않아요. 후회 장면은 지어낸 후기가 아니라 위 데이터에서 약한 지점을 풀어 쓴 경고예요.</li>
        </ul>
      </section>

      <section className="grid gap-3">
        <h2 className="h-section">자료를 받아 두는 방법</h2>
        <ul className="grid list-disc gap-1.5 pl-5 text-[15px] leading-relaxed">
          <li>GenRank 순위는 일주일에 한 번 바뀌어요. 제품군마다 rankings·matrix·questions 세 응답을 저장해 두고 그 주 동안 다시 부르지 않아요. 후보 수만큼 부르지 않아요.</li>
          <li>3시간마다 <code>GET /runs</code>로 측정 상태를 보고, 새 주 측정이 끝나면 저장본을 새로 읽어요.</li>
          <li>GenRank API 키는 서버 환경변수로만 쓰고 화면·브라우저로 보내지 않아요. 모든 GenRank 호출은 서버에서만 해요.</li>
        </ul>
      </section>

      <section className="grid gap-2 text-[15px]">
        <p>
          점수는 이 서비스가 GenRank 측정 자료로 계산한 값이에요. GenRank.com이 발표한 평가가 아니에요. 원 자료와 측정 방법은{" "}
          <a className="link" href={genrankHome} target="_blank" rel="noopener">
            GenRank.com
          </a>
          과{" "}
          <a className="link" href={methodologyPage} target="_blank" rel="noopener">
            GenRank 측정 방법
          </a>
          에서 볼 수 있어요. 출처: GenRank.com
        </p>
        <p>
          <Link href="/" className="link">
            검증하러 가기
          </Link>
        </p>
      </section>
    </main>
  );
}
