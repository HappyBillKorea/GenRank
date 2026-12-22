"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, X } from "lucide-react";
import { BUDGET_PRESETS, budgetParam, cleanCand, conditionsQuery, normName as nn, type Budget, type Conditions } from "@/lib/sim/conditions";
import { WHO, type WhoKey } from "@/lib/sim/purpose";

export type CatOption = { name: string; slug: string; brands: number; also?: string[] };

const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/** 첫 화면 입력: 제품군 · 예산 · 누가 · 목적 · 고민 중인 후보 */
export function CheckForm({ options, featured, initial }: { options: CatOption[]; featured: CatOption[]; initial?: Partial<Conditions> & { cat?: CatOption | null } }) {
  const router = useRouter();
  const [cat, setCat] = useState<CatOption | null>(initial?.cat ?? null);
  const [q, setQ] = useState("");
  const [budget, setBudget] = useState<Budget>(initial?.budget ?? { min: null, max: null });
  const [custom, setCustom] = useState(false);
  const [who, setWho] = useState<WhoKey | null>(initial?.who ?? null);
  const [gift, setGift] = useState(initial?.gift ?? false);
  const [note, setNote] = useState(initial?.note ?? "");
  const [cands, setCands] = useState<{ name: string; price: string }[]>(
    initial?.cands?.length ? initial.cands.map((n) => ({ name: n, price: String(initial.prices?.[nn(n)] ?? "") })) : [{ name: "", price: "" }],
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const matches = useMemo(() => {
    const n = norm(q);
    if (n.length < 1) return [];
    const hit = (o: CatOption) => norm(o.name).includes(n) || (o.also ?? []).some((w) => w.includes(n));
    const same = (o: CatOption) => Number(norm(o.name) === n || (o.also ?? []).includes(n));
    return options
      .filter(hit)
      .sort((a, b) => same(b) - same(a) || norm(a.name).length - norm(b.name).length || b.brands - a.brands)
      .slice(0, 8);
  }, [q, options]);

  const presetOn = (b: Budget) => !custom && budget.min === b.min && budget.max === b.max;
  const named = cands.map((c) => ({ name: cleanCand(c.name), price: Number(c.price) })).filter((c) => c.name.length >= 2);
  const prices: Record<string, number> = {};
  for (const c of named) if (Number.isFinite(c.price) && c.price > 0) prices[nn(c.name)] = Math.round(c.price);
  const priceNames = Object.fromEntries(named.map((c) => [nn(c.name), c.name]));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    let chosen = cat;
    if (!chosen && q.trim()) chosen = options.find((o) => norm(o.name) === norm(q) || (o.also ?? []).includes(norm(q))) ?? (options.length === 0 ? { name: q.trim(), slug: norm(q), brands: 0 } : null);
    if (!chosen) {
      setError(q.trim() ? "목록에서 제품군을 골라 주세요. 비슷한 이름이 없으면 더 넓은 이름(예: 이어폰)으로 찾아보세요." : "어떤 제품을 사려는지 먼저 골라 주세요.");
      return;
    }
    const cond: Conditions = { question: null, budget, prices, who, gift, note: note.trim(), cands: named.map((c) => c.name) };
    setBusy(true);
    router.push(`/category/${encodeURIComponent(chosen.slug)}${conditionsQuery(cond, {}, priceNames)}`);
  };

  return (
    <form action="/go" method="get" onSubmit={submit} className="grid gap-7" noValidate>
      {/* 1. 제품군 */}
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-[17px] font-bold">무엇을 사려고 하나요?</legend>
        {cat ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-ink bg-card px-4 py-3">
            <span className="text-[17px] font-bold">{cat.name}</span>
            <button type="button" className="inline-flex min-h-10 items-center gap-1 text-[14px] font-semibold text-sub" onClick={() => setCat(null)}>
              <X size={16} aria-hidden /> 바꾸기
            </button>
            <input type="hidden" name="cat" value={cat.slug} />
          </div>
        ) : (
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-faint" aria-hidden />
            <input
              className="field pl-11"
              name="cat"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="제품군 찾기 (예: 유모차, 무선 이어폰)"
              autoComplete="off"
              aria-label="제품군 찾기"
              aria-controls="cat-list"
            />
            {matches.length > 0 && (
              <ul id="cat-list" className="panel mt-2 max-h-72 overflow-auto p-1" role="listbox" aria-label="찾은 제품군">
                {matches.map((m) => (
                  <li key={m.slug}>
                    <button type="button" role="option" aria-selected={false} className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left hover:bg-paper" onClick={() => { setCat(m); setQ(""); }}>
                      <span className="font-semibold">{m.name}</span>
                      <span className="text-[13px] text-sub">브랜드 {m.brands}곳</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {q.trim().length >= 2 && matches.length === 0 && options.length > 0 && (
              <p className="note mt-2">‘{q}’ 제품군을 GenRank 목록에서 찾지 못했어요. 더 넓은 이름으로 찾아보세요.</p>
            )}
          </div>
        )}
        {!cat && featured.length > 0 && (
          <div className="flex flex-wrap gap-2" aria-label="자주 찾는 제품군">
            {featured.map((f) => (
              <button type="button" key={f.slug} className="chip" onClick={() => setCat(f)}>
                {f.name}
              </button>
            ))}
          </div>
        )}
      </fieldset>

      {/* 2. 예산 */}
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-[17px] font-bold">예산은 얼마인가요?</legend>
        <div className="flex flex-wrap gap-2">
          {BUDGET_PRESETS.map((p) => (
            <button type="button" key={p.label} className="chip" aria-pressed={presetOn(p.budget)} onClick={() => { setCustom(false); setBudget(presetOn(p.budget) ? { min: null, max: null } : p.budget); }}>
              {p.label}
            </button>
          ))}
          <button type="button" className="chip" aria-pressed={custom} onClick={() => setCustom((v) => !v)}>
            직접 입력
          </button>
        </div>
        {custom && (
          <div className="flex items-center gap-2">
            <input className="field max-w-[8.5rem]" inputMode="numeric" aria-label="최소 예산(만원)" placeholder="최소" value={budget.min ?? ""} onChange={(e) => setBudget((b) => ({ ...b, min: e.target.value === "" ? null : Math.max(0, Number(e.target.value.replace(/\D/g, ""))) }))} />
            <span className="text-sub">~</span>
            <input className="field max-w-[8.5rem]" inputMode="numeric" aria-label="최대 예산(만원)" placeholder="최대" value={budget.max ?? ""} onChange={(e) => setBudget((b) => ({ ...b, max: e.target.value === "" ? null : Math.max(0, Number(e.target.value.replace(/\D/g, ""))) }))} />
            <span className="text-sub">만원</span>
          </div>
        )}
        <input type="hidden" name="b" value={budgetParam(budget) ?? ""} />
      </fieldset>

      {/* 3. 누가, 어떤 상황 */}
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-[17px] font-bold">누가, 어떤 상황에서 쓰나요?</legend>
        <div className="flex flex-wrap gap-2" aria-label="누가 쓰나요">
          {WHO.map((w) => (
            <button type="button" key={w.key} className="chip" aria-pressed={who === w.key} onClick={() => setWho(who === w.key ? null : w.key)}>
              {w.label}
            </button>
          ))}
          <button type="button" className="chip" aria-pressed={gift} onClick={() => setGift((g) => !g)}>
            선물이에요
          </button>
        </div>
        <input className="field" name="note" maxLength={40} value={note} onChange={(e) => setNote(e.target.value)} placeholder="어떤 상황에서 쓰나요? (예: 지하철 출퇴근 통화)" aria-label="어떤 상황에서 쓰나요" />
        <p className="note">다음 화면에서 이 제품군의 실제 GenRank 질문 가운데 내 목적과 가장 가까운 질문을 골라요. 위험도는 그 질문으로 계산해요.</p>
        <input type="hidden" name="who" value={who ?? ""} />
        <input type="hidden" name="gift" value={gift ? "1" : ""} />
      </fieldset>

      {/* 4. 고민 중인 후보 */}
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-[17px] font-bold">
          고민 중인 후보가 있나요? <span className="text-[14px] font-medium text-sub">(선택, 3개까지)</span>
        </legend>
        {cands.map((c, i) => (
          <div key={i} className="flex gap-2">
            <input className="field min-w-0 flex-1" maxLength={30} value={c.name} onChange={(e) => setCands((a) => a.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder={i === 0 ? "브랜드 이름 (예: 사이벡스)" : "다른 후보"} aria-label={`후보 ${i + 1} 이름`} />
            <input className="field w-[6.5rem] shrink-0" inputMode="numeric" value={c.price} onChange={(e) => setCands((a) => a.map((x, j) => (j === i ? { ...x, price: e.target.value.replace(/\D/g, "").slice(0, 5) } : x)))} placeholder="가격(만원)" aria-label={`후보 ${i + 1} 가격(만원, 선택)`} />
            {cands.length > 1 && (
              <button type="button" className="btn btn-quiet min-w-12 shrink-0 px-0" aria-label={`후보 ${i + 1} 지우기`} onClick={() => setCands((a) => a.filter((_, j) => j !== i))}>
                <X size={18} aria-hidden />
              </button>
            )}
          </div>
        ))}
        {cands.length < 3 && (
          <button type="button" className="inline-flex min-h-10 w-fit items-center gap-1 text-[15px] font-semibold text-accent-strong" onClick={() => setCands((a) => [...a, { name: "", price: "" }])}>
            <Plus size={17} aria-hidden /> 후보 더 넣기
          </button>
        )}
        <input type="hidden" name="c" value={named.map((c) => c.name).join("|")} />
        <input type="hidden" name="pr" value={named.filter((c) => prices[nn(c.name)]).map((c) => `${c.name}~${prices[nn(c.name)]}`).join("|")} />
        <p className="note">후보를 넣지 않아도 이번 주 GenRank 순위 상위 5곳으로 비교해요. 가격은 GenRank에 없는 정보라 직접 넣은 경우에만 예산과 견줘 체크리스트에 반영해요.</p>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-xl border border-accent bg-accent-soft px-4 py-3 text-[15px] font-semibold text-accent-strong">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={busy}>
        {busy ? "후회 위험도 계산 중…" : "후회 위험도 보기"}
      </button>
    </form>
  );
}
