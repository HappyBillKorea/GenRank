import { ExternalLink } from "lucide-react";
import { brandPage, categoryPage, weekLabel } from "@/lib/sim/links";
import type { Conditions } from "@/lib/sim/conditions";
import type { Bundle, Candidate, RiskResult } from "@/lib/sim/types";

const riskWord = (r: number) => (r >= 0.67 ? "위험 큼" : r >= 0.34 ? "위험 보통" : "위험 작음");
const pct = (m: number, t: number) => (t > 0 ? `${Math.round((m / t) * 100)}%` : "–");

/** 후보 하나의 계산 근거: 요소별 점수 기여, AI별 언급 수·언급률, 고른 질문의 기록, 질문별 기록, GenRank 링크 */
export function Evidence({ c, r, bundle, cond }: { c: Candidate; r: RiskResult; bundle: Bundle; cond: Conditions }) {
  const totalW = r.factors.reduce((t, f) => t + f.weight, 0);
  const page = c.slug || c.id;
  const chosen = cond.question ? bundle.results[cond.question] : null;
  const chosenCells = chosen && c.id ? chosen.cells.filter((x) => x.entityId === c.id) : [];
  const detail = (c.detail ?? []).filter((q) => q.models.some((m) => m.mentions > 0)).sort((a, b) => (b.inclusionRate ?? 0) - (a.inclusionRate ?? 0));

  return (
    <div className="grid gap-6 border-t border-line pt-5 text-[15px]">
      {r.factors.length > 0 && (
        <section>
          <h4 className="mb-2 font-bold">점수는 이렇게 나왔어요</h4>
          <ul className="grid gap-2.5">
            {r.factors.map((f) => (
              <li key={f.key} className="grid gap-0.5">
                <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-semibold">{f.label}</span>
                  <span className="text-[13px] text-sub">
                    {riskWord(f.risk)} · 점수에 {Math.round((f.weight * f.risk * 100) / totalW)}점 (비중 {f.weight})
                  </span>
                </p>
                <p className="text-sub">{f.sentence}</p>
              </li>
            ))}
          </ul>
          {r.skipped.length > 0 && (
            <ul className="mt-3 grid gap-1 text-[13px] text-sub">
              {r.skipped.map((s) => (
                <li key={s.key}>
                  계산에서 뺀 요소 · {s.label}: {s.reason}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {c.ai && (
        <section>
          <h4 className="mb-1 font-bold">AI 서비스별 언급 (최근 4주)</h4>
          <p className="note mb-2">
            {bundle.window.from && bundle.window.to ? `${bundle.window.from}~${bundle.window.to} 주 · ` : ""}
            {c.aiSource === "entity" ? "/entities/{id} 질문별 models 합계" : "/categories/{key}/matrix cells"} · 언급률 = mentions ÷ trials
          </p>
          <ul className="grid gap-1">
            {bundle.surfaces.map((s) => {
              const a = c.ai!.find((x) => x.id === s.id);
              const m = a?.mentions ?? 0;
              return (
                <li key={s.id} className="flex items-baseline justify-between gap-3 border-b border-line/70 py-1.5 last:border-0">
                  <span className={m > 0 ? "font-semibold" : "text-sub"}>{s.name}</span>
                  <span className={m > 0 ? "" : "text-sub"}>
                    {m > 0 ? `${m}번 언급` : "언급 없음"}
                    <span className="text-[13px] text-sub">
                      {" "}
                      · {a?.trials ?? 0}번 중 {pct(m, a?.trials ?? 0)}
                    </span>
                  </span>
                </li>
              );
            })}
            {c.total && (
              <li className="flex items-baseline justify-between gap-3 pt-1.5 font-semibold">
                <span>합계(total)</span>
                <span>
                  {c.total.mentions}번 언급 <span className="text-[13px] font-normal text-sub">· {c.total.trials}번 중 {pct(c.total.mentions, c.total.trials)}</span>
                </span>
              </li>
            )}
          </ul>
        </section>
      )}

      {chosen && c.id && (
        <section>
          <h4 className="mb-1 font-bold">고른 질문에서의 기록</h4>
          <p className="mb-2 font-semibold">“{chosen.text}”</p>
          <ul className="grid gap-1 text-[14px]">
            {bundle.surfaces.map((s) => {
              const x = chosenCells.find((y) => y.modelId === s.id);
              return (
                <li key={s.id} className="flex justify-between gap-3">
                  <span className={x && x.mentions > 0 ? "font-semibold" : "text-sub"}>{s.name}</span>
                  <span className="text-sub">
                    {x ? `${x.trials}번 중 ${x.mentions}번 언급${x.mentions > 0 && x.meanRank != null ? ` · 평균 ${x.meanRank.toFixed(1)}번째` : ""}` : "언급 없음"}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="note mt-2">
            /questions/{"{slug}"}/results 의 cells_4w{chosen.window.from && chosen.window.to ? ` · ${chosen.window.from}~${chosen.window.to} 주` : ""}
          </p>
        </section>
      )}

      {c.detail && (
        <section>
          <h4 className="mb-1 font-bold">이 후보가 언급된 질문 (최근 4주)</h4>
          {detail.length === 0 ? (
            <p className="text-sub">이 제품군 질문에서 언급된 기록이 없어요.</p>
          ) : (
            <ul className="grid gap-3">
              {detail.slice(0, 6).map((q) => {
                const by = bundle.surfaces.filter((s) => q.models.some((m) => m.id === s.id && m.mentions > 0));
                return (
                  <li key={q.slug} className="grid gap-0.5">
                    <p className="font-semibold">
                      “{q.text}”{q.slug === cond.question ? <span className="ml-1 text-[13px] font-bold text-accent-strong">내가 고른 질문</span> : null}
                    </p>
                    <p className="text-[13px] text-sub">
                      {q.inclusionRate != null ? `4주 언급률 ${Math.round(q.inclusionRate * 100)}%` : "언급률 없음"}
                      {q.meanRank != null ? ` · 답변 속 평균 ${q.meanRank.toFixed(1)}번째` : ""}
                      {by.length ? ` · ${by.map((s) => s.name).join("·")}` : ""}
                      {q.toWeek ? ` · ${q.fromWeek ?? ""}~${q.toWeek} 주` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          {detail.length > 6 && <p className="note mt-2">그 밖에 {detail.length - 6}개 질문에서도 언급됐어요.</p>}
          <p className="note mt-2">/entities/{"{id}"} 의 questions[] (inclusion_rate_4w, mean_rank, models)</p>
        </section>
      )}

      <section className="grid gap-1.5 text-[14px]">
        <p className="text-sub">
          {c.rank != null ? `이번 주 ${bundle.category.name} 순위 ${c.rank}위${bundle.total ? ` (${bundle.total}곳 중)` : ""}${c.previousRank != null ? ` · 지난주 ${c.previousRank}위` : ""} · ` : ""}
          {weekLabel(bundle.weekStart)} · 출처: GenRank.com
        </p>
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          {page && (
            <a className="link inline-flex items-center gap-1" href={brandPage(page)} target="_blank" rel="noopener">
              GenRank {c.name} 페이지(질문별 결과) <ExternalLink size={14} aria-hidden />
            </a>
          )}
          <a className="link inline-flex items-center gap-1" href={categoryPage(bundle.category.key)} target="_blank" rel="noopener">
            GenRank {bundle.category.name} 순위 <ExternalLink size={14} aria-hidden />
          </a>
        </p>
      </section>
    </div>
  );
}
