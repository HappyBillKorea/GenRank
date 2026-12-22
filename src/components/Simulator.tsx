"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronDown, LoaderCircle, RotateCcw, Search } from "lucide-react";
import { DIFFERENCE } from "@/config/site";
import { BUDGET_PRESETS, budgetLabel, conditionsQuery, normName, priceOf, purposeLabel, describeChange, type Budget, type Conditions } from "@/lib/sim/conditions";
import { eul } from "@/lib/sim/ko";
import { categoryPage, weekLabel } from "@/lib/sim/links";
import { hasHint, hintWords, WHO, type WhoKey } from "@/lib/sim/purpose";
import { computeRisk, GRADE_LABEL, rankByRisk } from "@/lib/sim/risk";
import { buildChecklist } from "@/lib/sim/checklist";
import { buildScenes } from "@/lib/sim/scenes";
import type { Bundle, Candidate, EntityQuestion, QuestionResult, RiskResult } from "@/lib/sim/types";
import { Evidence } from "./Evidence";
import { GradeChip, Meter } from "./Risk";
import { Scenes } from "./Scenes";
import { Checklist } from "./Checklist";
import { ShareBox } from "./ShareBox";

type Row = { c: Candidate; r: RiskResult };
const QUESTIONS_SHOWN = 6;

/**
 * 후회 위험도 시뮬레이터.
 * 조건(내 목적과 가장 가까운 질문, 예산, 쓰는 사람, 가격)을 바꾸면 브라우저에서 computeRisk 로 바로 다시 계산한다.
 * 고른 질문의 결과(cells_4w)와 고른 후보의 질문별 기록이 아직 없으면 서버(/api/sim/…)에 한 번 요청한다.
 */
export function Simulator({ bundle, initial, initialPick }: { bundle: Bundle; initial: Conditions; initialPick: string | null }) {
  const [cond, setCond] = useState<Conditions>(initial);
  const [prev, setPrev] = useState<Conditions | null>(null);
  const [results, setResults] = useState<Record<string, QuestionResult>>(bundle.results);
  const [qState, setQState] = useState<{ slug: string; loading: boolean; error: string | null } | null>(null);
  const [details, setDetails] = useState<Record<string, EntityQuestion[]>>(() =>
    Object.fromEntries(bundle.candidates.filter((c) => c.detail).map((c) => [c.key, c.detail!])),
  );
  const [pick, setPick] = useState<string | null>(bundle.candidates.some((c) => c.key === initialPick) ? initialPick : null);
  const [pickState, setPickState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  const [open, setOpen] = useState<string[]>([]);
  const [allQ, setAllQ] = useState(false);
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState(false);
  const pickRef = useRef<HTMLElement>(null);

  const ctx = useMemo(() => ({ surfaces: bundle.surfaces, questions: bundle.questions, category: bundle.category, results }), [bundle, results]);
  const candidates = useMemo(() => bundle.candidates.map((c) => (details[c.key] ? { ...c, detail: details[c.key] } : c)), [bundle.candidates, details]);
  const rows: Row[] = useMemo(() => rankByRisk(candidates.map((c) => ({ c, r: computeRisk(c, ctx, cond) }))), [candidates, ctx, cond]);
  const before = useMemo(() => (prev ? rankByRisk(candidates.map((c) => ({ c, r: computeRisk(c, ctx, prev) }))) : null), [prev, candidates, ctx]);
  const qText = (slug: string | null) => bundle.questions.find((q) => q.slug === slug)?.text ?? null;
  const change = prev ? describeChange(prev, cond, qText) : null;
  const names = useMemo(() => Object.fromEntries(bundle.candidates.flatMap((c) => [[normName(c.name), c.name], ...(c.query ? [[normName(c.query), c.query]] : [])])), [bundle.candidates]);

  // 주소에 조건을 남긴다(새로 고침·공유해도 같은 결과).
  useEffect(() => {
    const url = `${window.location.pathname}${conditionsQuery(cond, { pick }, names)}`;
    window.history.replaceState(window.history.state, "", url);
  }, [cond, pick, names]);

  const update = (next: Conditions) => {
    setPrev(cond);
    setCond(next);
  };

  const chooseQuestion = async (slug: string | null) => {
    if (slug === cond.question) return;
    update({ ...cond, question: slug });
    if (!slug || results[slug]) {
      setQState(null);
      return;
    }
    setQState({ slug, loading: true, error: null });
    try {
      const res = await fetch(`/api/sim/question?cat=${encodeURIComponent(bundle.category.key)}&q=${encodeURIComponent(slug)}`);
      const j = (await res.json()) as { ok: boolean; result?: QuestionResult; error?: string };
      if (j.ok && j.result) {
        setResults((r) => ({ ...r, [slug]: j.result! }));
        setQState(null);
      } else setQState({ slug, loading: false, error: j.error ?? "이 질문 결과를 받지 못했어요." });
    } catch {
      setQState({ slug, loading: false, error: "연결이 끊겨 이 질문 결과를 받지 못했어요. 잠시 뒤 다시 골라 보세요." });
    }
  };

  const choosePick = async (c: Candidate) => {
    setPick(c.key);
    setTimeout(() => pickRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    if (!c.id || details[c.key]) return;
    setPickState({ loading: true, error: null });
    try {
      const res = await fetch(`/api/sim/entity?cat=${encodeURIComponent(bundle.category.key)}&id=${encodeURIComponent(c.id)}`);
      const j = (await res.json()) as { ok: boolean; detail?: EntityQuestion[]; error?: string };
      if (j.ok && j.detail) {
        setDetails((d) => ({ ...d, [c.key]: j.detail! }));
        setPickState({ loading: false, error: null });
      } else setPickState({ loading: false, error: j.error ?? "질문별 기록을 받지 못했어요." });
    } catch {
      setPickState({ loading: false, error: "연결이 끊겨 질문별 기록을 받지 못했어요." });
    }
  };

  const words = hintWords(cond);
  const qList = bundle.questions.filter((q) => !filter.trim() || normName(q.text).includes(normName(filter)));
  const chosenFirst = [...qList].sort((a, b) => Number(b.slug === cond.question) - Number(a.slug === cond.question));
  const shownQ = allQ || filter.trim() ? chosenFirst : chosenFirst.slice(0, QUESTIONS_SHOWN);
  const picked = rows.find((x) => x.c.key === pick) ?? null;
  const beforeOf = (key: string) => before?.find((x) => x.c.key === key) ?? null;
  const orderOf = (list: Row[] | null, key: string) => (list ? list.findIndex((x) => x.c.key === key) + 1 : 0);
  const pLabel = purposeLabel(cond);
  const bLabel = budgetLabel(cond.budget);

  return (
    <div className="grid grid-cols-1 gap-10">
      {/* 지금 조건 */}
      <section className="grid gap-3" aria-labelledby="cond-h">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="cond-h" className="text-[15px] font-bold text-sub">
            지금 조건
          </h2>
          <button type="button" className="text-[14px] font-semibold text-accent-strong underline-offset-4 hover:underline" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
            {editing ? "조건 접기" : "예산·쓰는 사람 바꾸기"}
          </button>
        </div>
        <p className="text-[16px] leading-relaxed">
          <b>{bundle.category.name}</b>
          {bLabel ? ` · 예산 ${bLabel}` : " · 예산 정하지 않음"}
          {pLabel ? ` · ${pLabel}` : ""}
        </p>
        {editing && (
          <div className="panel grid gap-4 p-4">
            <BudgetPicker value={cond.budget} onChange={(budget) => update({ ...cond, budget })} />
            <div className="grid gap-2">
              <p className="text-[14px] font-bold">누가 쓰나요</p>
              <div className="flex flex-wrap gap-2">
                {WHO.map((w) => (
                  <button type="button" key={w.key} className="chip" aria-pressed={cond.who === w.key} onClick={() => update({ ...cond, who: cond.who === w.key ? null : (w.key as WhoKey) })}>
                    {w.label}
                  </button>
                ))}
                <button type="button" className="chip" aria-pressed={cond.gift} onClick={() => update({ ...cond, gift: !cond.gift })}>
                  선물이에요
                </button>
              </div>
            </div>
            <p className="note">예산·쓰는 사람·가격은 GenRank 데이터가 아니라서 위험도 점수에 넣지 않아요. 후회 장면과 체크리스트 문장만 바뀌어요.</p>
          </div>
        )}
      </section>

      {/* 1. 목적 질문 고르기: 시뮬레이션의 중심 */}
      <section className="grid gap-4" aria-labelledby="q-h">
        <div>
          <p className="eyebrow">1단계</p>
          <h2 id="q-h" className="h-section">
            {initial.item && initial.question ? "제품에 가까운 질문을 골라 두었어요" : "내 목적과 가장 가까운 질문을 고르세요"}
          </h2>
          <p className="mt-1.5 text-[15px] leading-relaxed text-sub">
            {initial.item && initial.question ? "제품 이름·가격대와 낱말이 겹치는 질문이에요. 내 목적과 다르면 바꾸세요. " : ""}GenRank가 매주 AI 서비스 {bundle.surfaces.length || "여러"}곳에 실제로 묻는 {bundle.category.name} 질문이에요. 고른 질문에서 각 후보를 몇 곳의 AI가 언급했는지로 ‘목적 일치’를 계산해요. 질문을 바꾸면 위험도와 후보 순서가 바로 다시 계산돼요.
          </p>
        </div>
        {bundle.questions.length === 0 ? (
          <p className="panel p-4 text-sub">이 제품군의 질문 목록을 아직 받지 못했어요. 목적 일치는 빼고 나머지 근거로만 계산했어요.</p>
        ) : (
          <>
            {bundle.questions.length > QUESTIONS_SHOWN + 2 && (
              <div className="relative">
                <Search size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-faint" aria-hidden />
                <input className="field pl-11" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`질문 ${bundle.questions.length}개에서 찾기 (예: 선물, 가성비)`} aria-label="질문 찾기" />
              </div>
            )}
            <ul className="grid gap-2" role="radiogroup" aria-label="목적 질문">
              {shownQ.map((q) => {
                const on = cond.question === q.slug;
                const st = qState?.slug === q.slug ? qState : null;
                return (
                  <li key={q.slug}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={on}
                      data-question={q.slug}
                      onClick={() => chooseQuestion(on ? null : q.slug)}
                      className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${on ? "border-ink bg-card" : "border-line bg-card/60 hover:border-faint"}`}
                    >
                      <span className={`mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-accent" : "border-faint"}`} aria-hidden>
                        {on && <span className="size-2.5 rounded-full bg-accent" />}
                      </span>
                      <span className="grid gap-1">
                        <span className={`text-[15px] leading-snug ${on ? "font-bold" : "font-medium"}`}>{q.text}</span>
                        {(words.length > 0 && hasHint(q.text, words)) || st ? (
                          <span className="flex flex-wrap gap-2 text-[12.5px] text-sub">
                            {words.length > 0 && hasHint(q.text, words) && <span>입력한 낱말이 들어 있는 질문</span>}
                            {st?.loading && (
                              <span className="inline-flex items-center gap-1">
                                <LoaderCircle size={13} className="animate-spin" aria-hidden /> GenRank 결과 불러오는 중
                              </span>
                            )}
                            {st?.error && <span className="font-semibold text-accent-strong">{st.error}</span>}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {!filter.trim() && bundle.questions.length > QUESTIONS_SHOWN && (
              <button type="button" className="inline-flex w-fit items-center gap-1 text-[14px] font-semibold text-accent-strong" onClick={() => setAllQ((v) => !v)} aria-expanded={allQ}>
                <ChevronDown size={16} className={allQ ? "rotate-180" : ""} aria-hidden />
                {allQ ? "질문 접기" : `질문 ${bundle.questions.length}개 모두 보기`}
              </button>
            )}
            {filter.trim() && qList.length === 0 && <p className="note">‘{filter}’가 들어 있는 질문이 없어요. 다른 낱말로 찾아보세요.</p>}
          </>
        )}
      </section>

      {/* 차별점 */}
      <section className="border-y border-ink py-5" aria-label="이 서비스가 하는 일">
        <p className="text-[19px] leading-snug font-extrabold tracking-[-0.01em] sm:text-[21px]">{DIFFERENCE.first}</p>
        <p className="mt-1 text-[16px] leading-relaxed sm:text-[17px]">{DIFFERENCE.second}</p>
      </section>

      {/* 바뀐 결과 */}
      {change && before && (
        <section className="grid gap-3 rounded-2xl border-2 border-ink bg-card p-4 sm:p-5" aria-live="polite" data-change>
          <div className="flex items-start justify-between gap-3">
            <p className="text-[15px] leading-relaxed font-semibold">{change.sentence}</p>
            <button type="button" className="inline-flex min-h-10 shrink-0 items-center gap-1 text-[14px] font-semibold text-sub hover:text-ink" onClick={() => { setCond(prev!); setPrev(null); }}>
              <RotateCcw size={15} aria-hidden /> 되돌리기
            </button>
          </div>
          {change.affectsScore ? (
            qState?.loading ? (
              <p className="text-[14px] text-sub">새 질문의 GenRank 결과를 불러오면 바로 다시 계산해요.</p>
            ) : (
              <ul className="grid gap-1.5 text-[14px]">
                {rows.map(({ c, r }) => {
                  const b = beforeOf(c.key)?.r;
                  if (!b) return null;
                  const d = r.score != null && b.score != null ? r.score - b.score : null;
                  return (
                    <li key={c.key} className="grid gap-x-3 gap-y-0.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline">
                      <span className="font-semibold [overflow-wrap:anywhere]">{c.name}</span>
                      <span className="flex flex-wrap items-center gap-x-1.5">
                        <span className="text-sub">{b.score ?? "–"}점 {GRADE_LABEL[b.grade]}</span>
                        <ArrowRight size={14} aria-hidden className="text-faint" />
                        <b className={r.grade === "high" ? "text-accent-strong" : ""}>{r.score ?? "–"}점 {GRADE_LABEL[r.grade]}</b>
                        {d ? <span className="text-[12.5px] text-sub">({d > 0 ? `+${d}` : d})</span> : null}
                        <span className="text-[12.5px] text-sub">
                          · {orderOf(before, c.key)}→{orderOf(rows, c.key)}번째
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )
          ) : (
            <p className="text-[14px] text-sub">예산·쓰는 사람·가격은 GenRank 데이터가 아니라 위험도 점수와 순서는 그대로예요. 아래 후회 장면과 체크리스트만 바뀌었어요.</p>
          )}
        </section>
      )}

      {/* 2. 후보별 후회 위험도 */}
      <section className="grid gap-4" aria-labelledby="cand-h">
        <div>
          <p className="eyebrow">2단계</p>
          <h2 id="cand-h" className="h-section">
            후보별 후회 위험도
          </h2>
          <p className="mt-1.5 text-[14px] text-sub">
            위험이 낮은 후보부터 · 이번 주 {bundle.category.name} 순위 상위 {Math.min(5, bundle.total ?? 5)}곳{cond.cands.length ? "과 입력한 후보" : ""} · {weekLabel(bundle.weekStart)} · 출처:{" "}
            <a className="link" href={categoryPage(bundle.category.key)} target="_blank" rel="noopener">
              GenRank.com
            </a>
          </p>
        </div>
        <ol className="border-y border-line">
          {rows.map(({ c, r }, i) => {
            const b = beforeOf(c.key)?.r;
            const moved = change?.affectsScore && b && b.score !== r.score;
            const isOpen = open.includes(c.key);
            return (
              <li key={c.key} className={`border-b border-line px-1 py-5 last:border-b-0 sm:px-3 ${pick === c.key ? "bg-card" : ""}`} data-candidate={c.key} data-score={r.score ?? ""}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] text-sub">
                      {i + 1}번째로 덜 위험
                      {c.origin === "user" ? " · 입력한 후보" : ""}
                      {c.rank != null ? ` · 순위 ${c.rank}위` : c.measured ? " · 순위 상위 50곳 밖" : ""}
                    </p>
                    <h3 className="text-[19px] leading-snug font-extrabold tracking-[-0.01em] [overflow-wrap:anywhere]">{c.name}</h3>
                    {c.origin === "user" && c.query && normName(c.query) !== normName(c.name) && <p className="text-[13px] text-sub">‘{c.query}’로 찾은 GenRank 브랜드</p>}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[28px] leading-none font-extrabold tabular-nums">{r.score ?? "–"}</p>
                    <p className="text-[12px] text-sub">/ 100</p>
                  </div>
                </div>
                <div className="mt-3 grid gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <GradeChip grade={r.grade} />
                    {moved && b && (
                      <span className="text-[13px] font-semibold text-sub">
                        조금 전 {b.score}점 {GRADE_LABEL[b.grade]}에서 바뀜
                      </span>
                    )}
                  </div>
                  <Meter score={r.score} grade={r.grade} />
                  <p className="text-[15px] leading-relaxed">{r.summary}</p>
                  {priceOf(cond, c.name, c.query) != null && <p className="text-[13px] text-sub">입력한 가격 {priceOf(cond, c.name, c.query)}만원 (점수에는 넣지 않음)</p>}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className="btn btn-primary min-h-11 px-4 text-[15px]" onClick={() => choosePick(c)} data-pick={c.key}>
                    {eul(c.name)} 고르면? 후회 장면 보기
                  </button>
                  {r.factors.length > 0 && (
                    <button type="button" className="btn btn-quiet min-h-11 px-4 text-[15px]" aria-expanded={isOpen} onClick={() => setOpen((o) => (o.includes(c.key) ? o.filter((x) => x !== c.key) : [...o, c.key]))}>
                      계산 근거 {isOpen ? "접기" : "보기"}
                      <ChevronDown size={16} className={isOpen ? "rotate-180" : ""} aria-hidden />
                    </button>
                  )}
                </div>
                {isOpen && (
                  <div className="mt-4">
                    <Evidence c={c} r={r} bundle={{ ...bundle, results }} cond={cond} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <p className="note">
          점수는 이 서비스가 GenRank 측정 자료로 계산한 값이에요. GenRank.com이 발표한 평가가 아니며, 제품 품질을 뜻하지 않아요.{" "}
          <a className="link" href="/how">
            계산 방식 보기
          </a>
        </p>
      </section>

      {/* 3. 고른 후보: 후회 장면 · 체크리스트 · 공유 */}
      <section ref={pickRef} className="grid scroll-mt-4 gap-6" aria-labelledby="pick-h">
        <div>
          <p className="eyebrow">3단계</p>
          <h2 id="pick-h" className="h-section">
            {picked ? `${eul(picked.c.name)} 산 뒤 후회할 수 있는 장면` : "후보를 고르면 후회할 수 있는 장면이 나와요"}
          </h2>
          {!picked && <p className="mt-1.5 text-[15px] text-sub">위 후보 중 하나에서 ‘후회 장면 보기’를 누르세요.</p>}
        </div>
        {picked && (
          <Picked
            key={picked.c.key}
            row={picked}
            bundle={{ ...bundle, results }}
            cond={cond}
            loading={pickState.loading}
            error={pickState.error}
            onPrice={(v) => {
              const prices = { ...cond.prices };
              if (v == null) delete prices[normName(picked.c.name)];
              else prices[normName(picked.c.name)] = v;
              update({ ...cond, prices });
            }}
            onBudget={(budget) => update({ ...cond, budget })}
            query={conditionsQuery(cond, {}, names).slice(1)}
          />
        )}
      </section>
    </div>
  );
}

function BudgetPicker({ value, onChange }: { value: Budget; onChange: (b: Budget) => void }) {
  const on = (b: Budget) => value.min === b.min && value.max === b.max;
  return (
    <div className="grid gap-2">
      <p className="text-[14px] font-bold">예산</p>
      <div className="flex flex-wrap gap-2">
        {BUDGET_PRESETS.map((p) => (
          <button type="button" key={p.label} className="chip" aria-pressed={on(p.budget)} onClick={() => onChange(on(p.budget) ? { min: null, max: null } : p.budget)}>
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Picked({
  row,
  bundle,
  cond,
  loading,
  error,
  onPrice,
  onBudget,
  query,
}: {
  row: Row;
  bundle: Bundle;
  cond: Conditions;
  loading: boolean;
  error: string | null;
  onPrice: (v: number | null) => void;
  onBudget: (b: Budget) => void;
  query: string;
}) {
  const { c, r } = row;
  const scenes = buildScenes(c, r, bundle, cond);
  const items = buildChecklist(c, r, bundle, cond);
  const price = priceOf(cond, c.name, c.query);
  const [draft, setDraft] = useState(price != null ? String(price) : "");

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center gap-2">
        <GradeChip grade={r.grade} />
        <span className="text-[15px] font-semibold">{r.score != null ? `${r.score}점` : ""}</span>
        {loading && (
          <span className="inline-flex items-center gap-1 text-[13px] text-sub">
            <LoaderCircle size={14} className="animate-spin" aria-hidden /> GenRank에서 질문별 기록을 불러오는 중
          </span>
        )}
        {error && <span className="text-[13px] font-semibold text-accent-strong">{error}</span>}
      </div>

      <Scenes scenes={scenes} brand={c.name} />

      <div className="panel grid gap-3 p-4">
        <p className="font-bold">예산 대비 가격 (선택)</p>
        <p className="text-[14px] text-sub">GenRank에는 가격 데이터가 없어요. 알고 있는 {c.name} 가격을 넣으면 예산과 견줘 후회 장면과 체크리스트에 반영해요. 위험도 점수는 바뀌지 않아요.</p>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(draft);
            onPrice(draft.trim() && Number.isFinite(n) && n > 0 ? Math.round(n) : null);
          }}
        >
          <input className="field w-32" inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 5))} placeholder="가격" aria-label={`${c.name} 가격(만원)`} data-price />
          <span className="text-sub">만원</span>
          <button type="submit" className="btn btn-quiet min-h-11 px-4 text-[15px]">
            반영하기
          </button>
        </form>
        {!budgetLabel(cond.budget) && <BudgetPicker value={cond.budget} onChange={onBudget} />}
      </div>

      <div className="grid gap-3">
        <h3 className="text-[19px] font-extrabold">사기 전에 확인할 것</h3>
        <Checklist items={items} storageKey={`check:${bundle.category.key}:${c.key}`} brand={c.name}>
          <p className="text-[14px] text-sub">아래에서 저장하고 투표 링크를 보내 보세요.</p>
        </Checklist>
      </div>

      <div className="grid gap-3 border-t border-line pt-6">
        <h3 className="text-[19px] font-extrabold">이 제품, 사도 될까? 물어보기</h3>
        <ShareBox categoryKey={bundle.category.key} categoryName={bundle.category.name} query={query} pickedId={c.key} pickedName={c.name} />
      </div>
    </div>
  );
}
