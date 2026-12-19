"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, ChevronDown, Heart, HelpCircle } from "lucide-react";
import { lookupMyDangol, type DangolFormState } from "@/app/dangol/actions";
import type { CategoryOption } from "@/lib/category-key";
import type { RegionChoice } from "@/lib/regions";
import { CategoryPicker } from "@/components/CategoryPicker";
import { StickyCta } from "@/components/StickyCta";

type Dong = { code: string; name: string };

function Select({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select {...props} className="input pr-9">
        {children}
      </select>
      <ChevronDown size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sub" aria-hidden />
    </div>
  );
}

/**
 * 내 단골집 조회 폼: 가게 이름, 업종, 지역(시/도 → 시/군/구 → 동).
 * 같은 이름의 다른 가게가 있으면 "혹시 이 가게인가요?" 후보를 보여 주고, 고르면 다시 보낸다.
 * initial: 지도에서 "이 동에 단골집 찍기"로 들어온 경우 지역을 미리 골라 둔다.
 * 조회 버튼은 화면 아래에 고정해, 메인 첫 화면에서 스크롤 없이 입력칸과 함께 보이게 한다.
 */
export function DangolForm({ presets, regions, token, initial }: {
  presets: CategoryOption[];
  regions: RegionChoice[];
  token: string;
  initial?: { sido: string; sgg: string; dong: string; dongs: Dong[] } | null;
}) {
  const [state, action, pending] = useActionState<DangolFormState, FormData>(lookupMyDangol, {});
  const [name, setName] = useState("");
  const [category, setCategory] = useState<CategoryOption | null>(null);
  const [sido, setSido] = useState(initial?.sido ?? "");
  const [sgg, setSgg] = useState(initial?.sgg ?? "");
  const [dong, setDong] = useState(initial?.dong ?? "");
  const [dongs, setDongs] = useState<Dong[]>(initial?.dongs ?? []);
  const [loadingDongs, setLoadingDongs] = useState(false);
  // 지도에서 "이 동에 단골집 찍기"를 누르면 같은 화면에서 주소(?dong=)만 바뀐다. 그때 지역 칸을 그 동으로 맞춘다.
  // (이미 입력한 가게 이름과 업종은 그대로 둔다)
  const [appliedDong, setAppliedDong] = useState(initial?.dong ?? null);
  if (initial && initial.dong !== appliedDong) {
    setAppliedDong(initial.dong);
    setSido(initial.sido);
    setSgg(initial.sgg);
    setDong(initial.dong);
    setDongs(initial.dongs);
  }
  // 폼 발급 표시는 처음 받은 것을 계속 쓴다. 조회 도중 화면이 새로 그려지면 방금 만든 표시로 바뀌는데,
  // 그러면 후보를 바로 골랐을 때 "너무 빨리 보낸 요청"으로 걸러지기 때문이다.
  const [formToken] = useState(token);
  const form = useRef<HTMLFormElement>(null);
  const seq = useRef(0);
  // 후보를 보여 준 뒤 입력을 바꾸면 후보는 접는다
  const [askedFor, setAskedFor] = useState<DangolFormState | null>(null);
  const candidates = state.candidates && askedFor !== state ? state.candidates : null;

  const sidos = useMemo(() => regions.filter((r) => r.parent === null), [regions]);
  const sggs = useMemo(() => regions.filter((r) => r.parent === sido), [regions, sido]);

  const loadDongs = async (code: string) => {
    const my = ++seq.current;
    setDongs([]);
    setDong("");
    if (!code) return;
    setLoadingDongs(true);
    try {
      const res = await fetch(`/api/dangol/dongs?sgg=${encodeURIComponent(code)}`);
      const data = (await res.json()) as { dongs: Dong[] };
      if (my === seq.current) setDongs(data.dongs);
    } catch {
      if (my === seq.current) setDongs([]);
    } finally {
      if (my === seq.current) setLoadingDongs(false);
    }
  };
  const pickSido = (code: string) => {
    setSido(code);
    // 시군구가 하나뿐인 곳(세종)은 바로 골라 둔다
    const only = regions.filter((r) => r.parent === code);
    const next = only.length === 1 ? only[0].code : "";
    setSgg(next);
    void loadDongs(next);
  };
  const pickSgg = (code: string) => {
    setSgg(code);
    void loadDongs(code);
  };

  const send = (pick?: string) => {
    if (!form.current) return;
    const fd = new FormData(form.current);
    if (pick) fd.set("pick", pick);
    startTransition(() => action(fd));
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    // 서버가 오류나 후보를 돌려줘도 입력값이 지워지지 않게 직접 넘긴다
    e.preventDefault();
    send();
  };
  // 후보가 오면 그쪽으로 화면을 옮긴다
  const candRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (candidates) candRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [candidates]);

  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    if (state.candidates) setAskedFor(state);
  };

  return (
    <div>
      <form id="dangol-form" ref={form} action={action} onSubmit={submit} className="card space-y-2.5 p-4 sm:p-5">
        <div className="relative">
          <Heart size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sub" aria-hidden />
          <input
            name="name"
            className="input pl-11"
            placeholder="단골집 이름 (예: 별빛미용실)"
            aria-label="단골집 이름"
            required
            minLength={2}
            maxLength={30}
            value={name}
            onChange={(e) => edit(setName)(e.target.value)}
          />
        </div>
        <CategoryPicker presets={presets} value={category} onChange={edit(setCategory)} />
        <div className="grid grid-cols-2 gap-2">
          <Select value={sido} onChange={(e) => pickSido(e.target.value)} aria-label="지역 (시/도)" required>
            <option value="">시/도</option>
            {sidos.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </Select>
          <Select value={sgg} onChange={(e) => pickSgg(e.target.value)} disabled={sggs.length === 0} aria-label="시/군/구" required>
            <option value="">시/군/구</option>
            {sggs.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </Select>
        </div>
        <Select name="dong" value={dong} onChange={(e) => setDong(e.target.value)} disabled={dongs.length === 0} aria-label="동 (읍/면/동)" required>
          <option value="">{loadingDongs ? "동 목록을 불러오는 중…" : sgg ? "동 (읍/면/동)" : "시/군/구를 먼저 골라 주세요"}</option>
          {dongs.map((d) => (
            <option key={d.code} value={d.code}>
              {d.name}
            </option>
          ))}
        </Select>
        {/* 봇 차단용 필드: 사람에게는 보이지 않는다 */}
        <div className="hidden" aria-hidden="true">
          <label>
            홈페이지 주소(입력하지 마세요)
            <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <input type="hidden" name="token" value={formToken} />
        {state.error && !pending && (
          <p role="alert" className="note-warn" data-dangol-error>
            {state.error}
          </p>
        )}
        <p className="text-[13px] leading-snug text-sub" data-dangol-privacy>가게 이름·업종·동만 저장해요. 누가 찍었는지는 저장 안 해요.</p>
      </form>

      {candidates && (
        <section ref={candRef} className="mt-4 scroll-mt-4 rounded-[20px] bg-point-soft p-4" aria-live="polite" data-dangol-candidates>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-point-dark">
            <HelpCircle size={20} aria-hidden />
            혹시 이 가게인가요?
          </h2>
          <p className="mt-0.5 text-[15px] text-point-dark/90">이름이 비슷한 가게가 있어요. 맞는 가게를 골라 주세요.</p>
          <ul className="mt-3 space-y-2">
            {candidates.map((c) => (
              <li key={c.pick}>
                <button type="button" disabled={pending} onClick={() => send(c.pick)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl bg-white px-4 py-2.5 text-left shadow-card disabled:opacity-50" data-pick={c.pick}>
                  <span className="min-w-0">
                    <span className="block truncate text-base font-extrabold text-ink">{c.name}</span>
                    {c.note && <span className="block truncate text-[13px] text-sub">{c.note}</span>}
                  </span>
                  <ArrowRight size={18} className="shrink-0 text-brand" aria-hidden />
                </button>
              </li>
            ))}
            <li>
              <button type="button" disabled={pending} onClick={() => send("none")} className="min-h-12 w-full rounded-2xl border-2 border-dashed border-point-dark/40 bg-white/60 px-4 text-base font-bold text-point-dark disabled:opacity-50" data-pick="none">
                이 중에 없어요 (다른 가게예요)
              </button>
            </li>
          </ul>
        </section>
      )}

      <StickyCta>
        <button type="submit" form="dangol-form" className="btn btn-primary w-full" disabled={pending}>
          {pending ? "AI에게 물어보는 중…" : "내 단골집 찍어보기"}
          {!pending && <ArrowRight size={20} aria-hidden />}
        </button>
      </StickyCta>
    </div>
  );
}
