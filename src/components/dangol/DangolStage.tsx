"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronDown, Heart, HelpCircle, Share2 } from "lucide-react";
import { lookupMyDangol, type DangolFormState, type DangolSaved } from "@/app/dangol/actions";
import { FOOD_CATEGORIES } from "@/config/food";
import { cleanShopName, dangolStory, REVIEW_NOTE, townHref } from "@/lib/dangol-core";
import type { RegionChoice } from "@/lib/regions";
import { ResultHero } from "@/components/dangol/ResultHero";
import { HeroMap, type MapTile } from "@/components/dangol/TileMap";
import { ShareCard } from "@/components/ShareCard";
import { StickyCta } from "@/components/StickyCta";

type Dong = { code: string; name: string };
type Box = [number, number, number, number];
type Region = { sido: string; sgg: string; dong: string };

/** 마지막으로 고른 동네. 다음에 다시 고르지 않도록 이 기기에만 기억해 둔다(서버로 보내지 않는다). */
const LAST_REGION = "dangol:last-region";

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
 * 메인 첫 화면: 단골집 지도 위에 가게 이름 입력칸 하나. 조회는 세 단계로 이어진다.
 *  1) 이름: 가게 이름만 넣고 "내 단골집 찍어보기" (첫 화면에서 스크롤 없이)
 *  2) 카드 앞면: 음식 종류(10가지 중 하나)와 동네를 고른다 (어느 순위를 볼지, 지도의 어느 동에 찍을지 알아야 해서)
 *  3) 카드 뒷면: 카드가 뒤집히며 결과가 나오고, 지도에는 그 동에 점이 찍히며 물결이 퍼진다 → "지도에 떴어요" 공유
 * 같은 이름의 다른 가게가 있으면 "혹시 이 가게인가요?" 후보를 보여 주고, 고르면 다시 보낸다.
 * initial: 지도에서 "이 동에 단골집 찍기"로 들어온 경우 동네를 미리 골라 둔다.
 * hero: 첫 화면을 채우는 전국(시·도) 타일 지도. pulse 는 방금 단골집이 찍힌 시·도.
 */
export function DangolStage({ regions, token, initial, hero, caption, sourceLabel }: {
  regions: RegionChoice[];
  token: string;
  initial?: (Region & { dongs: Dong[]; label: string }) | null;
  hero: { box: Box; tiles: MapTile[]; pulse: string[] };
  /** 지도 위에 얹는 한 줄 (지금까지 찍힌 수 또는 빈 상태 안내) */
  caption: string;
  sourceLabel: string;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<DangolFormState, FormData>(lookupMyDangol, {});
  const [name, setName] = useState("");
  const [asked, setAsked] = useState(false); // 이름을 받고 카드 앞면(음식 종류·동네)을 보여 주는 중
  const [category, setCategory] = useState<string | null>(null); // 고른 음식 종류의 key
  const [sido, setSido] = useState(initial?.sido ?? "");
  const [sgg, setSgg] = useState(initial?.sgg ?? "");
  const [dong, setDong] = useState(initial?.dong ?? "");
  const [dongs, setDongs] = useState<Dong[]>(initial?.dongs ?? []);
  const [loadingDongs, setLoadingDongs] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  // 지도에서 "이 동에 단골집 찍기"를 누르면 같은 화면에서 주소(?dong=)만 바뀐다. 그때 동네 칸을 그 동으로 맞춘다.
  const [appliedDong, setAppliedDong] = useState(initial?.dong ?? null);
  if (initial && initial.dong !== appliedDong) {
    setAppliedDong(initial.dong);
    setSido(initial.sido);
    setSgg(initial.sgg);
    setDong(initial.dong);
    setDongs(initial.dongs);
  }
  // 폼 발급 표시는 조회를 시작할 때 받은 것을 계속 쓴다(조회 도중 화면이 새로 그려져도 바뀌지 않게).
  const [formToken, setFormToken] = useState(token);
  // 입력을 바꾸거나 새로 시작하면, 지난 응답(오류·후보)은 더 보여 주지 않는다
  const [stale, setStale] = useState<DangolFormState | null>(null);
  const live = stale === state ? {} : state;
  const candidates = live.candidates ?? null;

  // 결과가 오면 앞면을 넘기고(0.24초) 뒷면을 보여 준다
  const [handled, setHandled] = useState<DangolFormState | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [shown, setShown] = useState<DangolSaved | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  if (state.saved && handled !== state) {
    setHandled(state);
    setLeaving(true);
  }
  useEffect(() => {
    if (!leaving) return;
    const saved = state.saved ?? null;
    const t = setTimeout(() => {
      setShown(saved);
      setLeaving(false);
    }, 240);
    return () => clearTimeout(t);
  }, [leaving, state]);

  const form = useRef<HTMLFormElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const share = useRef<HTMLElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  const phase = shown ? "result" : asked ? "ask" : "name";

  const sidos = useMemo(() => regions.filter((r) => r.parent === null), [regions]);
  const sggs = useMemo(() => regions.filter((r) => r.parent === sido), [regions, sido]);

  const fetchDongs = async (code: string): Promise<Dong[]> => {
    const res = await fetch(`/api/dangol/dongs?sgg=${encodeURIComponent(code)}`);
    return ((await res.json()) as { dongs: Dong[] }).dongs;
  };
  const loadDongs = async (code: string) => {
    const my = ++seq.current;
    setDongs([]);
    setDong("");
    if (!code) return;
    setLoadingDongs(true);
    try {
      const list = await fetchDongs(code);
      if (my === seq.current) setDongs(list);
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

  // 지난번에 고른 동네가 이 기기에 남아 있으면 미리 골라 둔다 (지도에서 동을 골라 들어온 경우는 그 동이 먼저다)
  const hadInitial = useRef(!!initial);
  useEffect(() => {
    if (hadInitial.current) return;
    let alive = true;
    void (async () => {
      try {
        const last = JSON.parse(localStorage.getItem(LAST_REGION) ?? "null") as Region | null;
        if (!last || !/^\d{2}$/.test(last.sido) || !/^\d{5}$/.test(last.sgg) || !/^\d{10}$/.test(last.dong)) return;
        const my = ++seq.current;
        const list = await fetchDongs(last.sgg);
        if (!alive || my !== seq.current || !list.some((d) => d.code === last.dong)) return;
        setSido(last.sido);
        setSgg(last.sgg);
        setDongs(list);
        setDong(last.dong);
      } catch {
        /* 기억해 둔 동네가 없거나 읽지 못하면 그냥 비워 둔다 */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // 결과가 나오면: 동네를 이 기기에 기억하고, 아래의 피드·랭킹·지도를 새로 받고, 결과 카드로 화면을 옮긴다
  useEffect(() => {
    if (!shown) return;
    try {
      const code = shown.shop.regionCode;
      localStorage.setItem(LAST_REGION, JSON.stringify({ sido: code.slice(0, 2), sgg: shown.shop.sggCode, dong: code } satisfies Region));
    } catch {
      /* 저장하지 못해도 조회에는 영향이 없다 */
    }
    router.refresh();
    card.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [shown, router]);
  useEffect(() => {
    if (shareOpen) share.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [shareOpen]);
  // 후보가 오면 그쪽으로 화면을 옮긴다
  const candRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (candidates) candRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [candidates]);

  const send = (pick?: string) => {
    if (!form.current) return;
    const fd = new FormData(form.current);
    if (pick) fd.set("pick", pick);
    startTransition(() => action(fd));
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    // 서버가 오류나 후보를 돌려줘도 입력값이 지워지지 않게 직접 넘긴다
    e.preventDefault();
    if (phase === "result" || pending || leaving) return;
    if (phase === "name") {
      const cleaned = cleanShopName(name);
      if (!cleaned.ok) {
        setLocalError(cleaned.error);
        nameInput.current?.focus();
        return;
      }
      setLocalError(null);
      setStale(state);
      setName(cleaned.name);
      setAsked(true);
      return;
    }
    if (!category) return setLocalError("음식 종류를 골라 주세요.");
    if (!dong) return setLocalError("동네를 동까지 골라 주세요.");
    setLocalError(null);
    send();
  };
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setLocalError(null);
    if (state.candidates || state.error) setStale(state);
  };
  const backToName = () => {
    setAsked(false);
    setLocalError(null);
    setStale(state);
  };
  const again = () => {
    setShown(null);
    setShareOpen(false);
    setAsked(false);
    setName("");
    setCategory(null);
    setLocalError(null);
    setStale(state);
    setFormToken(token); // 화면이 새로 그려지며 받은 새 표시로 바꾼다
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  // 카드 앞면이 나오면 그쪽으로 화면을 맞춘다(첫 화면이 지도로 가득해서 카드가 바로 보이게)
  useEffect(() => {
    if (asked) card.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [asked]);

  const error = localError ?? (live.error && !pending ? live.error : null);
  const shop = shown?.shop ?? null;
  const story = shop ? dangolStory(shop) : null;
  const resultMap = shown?.map ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form id="dangol-form" ref={form} action={action} onSubmit={submit} className="relative z-10" noValidate>
        {phase === "name" ? (
          <>
            <div className="relative">
              <Heart size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sub" aria-hidden />
              <input
                ref={nameInput}
                name="name"
                className="input pl-11 shadow-card"
                placeholder="단골 음식점 이름 (예: 별빛국밥)"
                aria-label="단골집 이름"
                autoComplete="off"
                enterKeyHint="search"
                maxLength={30}
                value={name}
                onChange={(e) => edit(setName)(e.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="note-warn mt-2" data-dangol-error>
                {error}
              </p>
            )}
            <p className="mt-1.5 text-[13px] leading-snug text-sub" data-dangol-privacy>
              가게 이름·음식 종류·동만 저장해요. 누가 찍었는지는 저장 안 해요.
            </p>
          </>
        ) : (
          <div className="flip-stage scroll-mt-3" ref={card}>
            {shop && story ? (
              // ── 카드 뒷면: 결과 ──
              <div className="flip-in card !p-3.5" data-result-card data-shop-id={shop.id} aria-live="polite">
                <p className="eyebrow px-1">
                  {shop.categoryName} · {shop.regionName}
                </p>
                <ResultHero v={shop} className="mt-2" />
                {story.basis && (
                  <p className="mt-2 rounded-2xl border border-dashed border-mute bg-white/60 px-3 py-2 text-[14px] leading-snug text-sub" data-dangol-basis>
                    {story.basis}
                  </p>
                )}
                {story.review && <p className="mt-2 px-1 text-[13px] leading-relaxed text-sub">{REVIEW_NOTE}</p>}
                <p className="mt-2 px-1 text-[15px] text-sub" data-dangol-lookups={shop.lookups}>
                  이 단골집은 지금까지 <strong className="font-extrabold text-brand-dark">{shop.lookups}번</strong> 찍혔어요.
                  {shown?.counted === false && (
                    <span className="block text-[13px]" data-dangol-again>
                      하루 안에 같은 집을 다시 찍으면 횟수는 그대로예요.
                    </span>
                  )}
                </p>
                <p className="mt-1 px-1 text-xs text-sub">
                  출처: {sourceLabel} · {shop.weekStart ? `기준 주차 ${shop.weekStart} 주` : "기준 주차 최신 집계"}
                  {shop.rank != null ? " · 전국 기준 순위" : ""}
                </p>
                <p className="mt-1 flex flex-wrap gap-x-5 px-1 text-[15px]">
                  <Link href={`/dangol/shop/${shop.id}`} className="link inline-flex min-h-11 items-center" data-result-detail>
                    자세히 보기
                  </Link>
                  <button type="button" onClick={again} className="link inline-flex min-h-11 items-center" data-result-again>
                    다른 단골집도 찍기
                  </button>
                </p>
              </div>
            ) : (
              // ── 카드 앞면: 음식 종류와 동네 ──
              <div className={`card !p-4 ${leaving ? "flip-out" : "animate-rise"}`} data-ask-card>
                <input type="hidden" name="name" value={name} />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="eyebrow">두 가지만 고르면 바로 알려 드려요</p>
                    <h2 className="mt-0.5 break-keep text-[20px] font-extrabold leading-snug text-ink" data-ask-title>
                      ‘{name}’ 어떤 음식점인가요?
                    </h2>
                  </div>
                  <button type="button" onClick={backToName} disabled={pending || leaving} className="min-h-11 shrink-0 px-1 text-sm font-bold text-brand underline underline-offset-4" data-ask-back>
                    이름 바꾸기
                  </button>
                </div>
                {/* 음식 종류: 정해 둔 10가지만, 늘 같은 순서로. 그 밖의 종류는 받지 않는다. */}
                <input type="hidden" name="categoryKey" value={category ?? ""} />
                <div role="radiogroup" aria-label="음식 종류" className="mt-3 grid grid-cols-2 gap-2" data-food-chips>
                  {FOOD_CATEGORIES.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      role="radio"
                      aria-checked={category === c.key}
                      onClick={() => edit(setCategory)(c.key)}
                      className={`min-h-11 rounded-2xl border-2 px-2 text-base font-extrabold ${category === c.key ? "border-brand bg-brand text-white" : "border-line bg-white text-ink"}`}
                      data-food={c.key}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
                <p className="mt-4 text-[15px] font-extrabold text-ink">어느 동네 단골집인가요?</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Select value={sido} onChange={(e) => edit(pickSido)(e.target.value)} aria-label="지역 (시/도)">
                    <option value="">시/도</option>
                    {sidos.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                  <Select value={sgg} onChange={(e) => edit(pickSgg)(e.target.value)} disabled={sggs.length === 0} aria-label="시/군/구">
                    <option value="">시/군/구</option>
                    {sggs.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="mt-2">
                  <Select name="dong" value={dong} onChange={(e) => edit(setDong)(e.target.value)} disabled={dongs.length === 0} aria-label="동 (읍/면/동)">
                    <option value="">{loadingDongs ? "동 목록을 불러오는 중…" : sgg ? "동 (읍/면/동)" : "시/군/구를 먼저 골라 주세요"}</option>
                    {dongs.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.name}
                      </option>
                    ))}
                  </Select>
                </div>
                {/* 봇 차단용 필드: 사람에게는 보이지 않는다 */}
                <div className="hidden" aria-hidden="true">
                  <label>
                    홈페이지 주소(입력하지 마세요)
                    <input type="text" name="website" tabIndex={-1} autoComplete="off" />
                  </label>
                </div>
                <input type="hidden" name="token" value={formToken} />
                {error && (
                  <p role="alert" className="note-warn mt-3" data-dangol-error>
                    {error}
                  </p>
                )}
                <p className="mt-3 text-[13px] leading-snug text-sub" data-dangol-privacy>
                  가게 이름·음식 종류·동만 저장해요. 누가 찍었는지는 저장 안 해요.
                </p>
              </div>
            )}
          </div>
        )}
      </form>

      {phase === "ask" && candidates && (
        <section ref={candRef} className="relative z-10 mt-4 scroll-mt-4 rounded-[20px] bg-point-soft p-4" aria-live="polite" data-dangol-candidates>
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

      {/* 지도: 처음에는 전국 지도가 화면을 채우고, 결과가 나오면 내 단골집이 찍힌 동네 지도로 바뀐다 */}
      {shop && resultMap ? (
        <section className="mt-3" aria-labelledby="stamp-title" data-hero-map={resultMap.sggCode}>
          <h2 id="stamp-title" className="text-[19px] font-extrabold leading-snug text-ink">
            내 단골집이 지도에 떴어요
          </h2>
          <div className="relative mt-2 h-[300px] overflow-hidden rounded-[20px] bg-white shadow-card">
            <HeroMap key={shop.id} box={resultMap.box} tiles={resultMap.tiles} label={`${resultMap.label} 동별 단골집 지도`} mine={shop.regionCode} hrefOf={(code) => townHref(resultMap.sggCode, code)} />
          </div>
          <p className="mt-2 text-[13px] leading-snug text-sub" data-stamp-note>
            {resultMap.label} 지도예요. 점은 {shop.dongName}에 찍혔다는 동 단위 표시예요. 가게의 정확한 위치가 아니에요.
          </p>
          <Link href={townHref(resultMap.sggCode, shop.regionCode)} className="link inline-flex min-h-11 items-center gap-1 text-[15px]" data-stamp-town>
            {resultMap.label} 단골집 모두 보기
            <ArrowRight size={16} aria-hidden />
          </Link>
        </section>
      ) : (
        <div className={`flex min-h-[280px] flex-1 flex-col overflow-hidden rounded-[20px] bg-white shadow-card ${phase === "name" ? "mt-2" : "mt-3"}`} data-hero-map="nation">
          <div className="relative min-h-0 flex-1">
            <HeroMap box={hero.box} tiles={hero.tiles} label="전국 단골집 지도" pulse={hero.pulse} hrefOf={(code) => `/dangol/map?r=${code}`} />
          </div>
          <p className="border-t border-line px-3 py-2 text-center text-[13px] font-bold text-brand-dark" data-hero-caption>
            {caption}
          </p>
        </div>
      )}

      {shop && shareOpen && (
        <section id="share" ref={share} className="mt-6 scroll-mt-4" aria-labelledby="share-title">
          <h2 id="share-title" className="text-xl font-extrabold text-ink">
            내 단골집이 지도에 떴어요 · 자랑하기
          </h2>
          <p className="mb-3 mt-0.5 text-[15px] text-sub">카드 한 장으로 친구에게 알려 보세요.</p>
          <ShareCard
            sharePath={`/dangol/shop/${shop.id}`}
            imagePath={`/dangol/shop/${shop.id}/card`}
            title={`‘${shop.name}’ · 단골집 지도`}
            text="내 단골집이 지도에 떴어요. AI는 내 단골집을 알까?"
            fileName="dangol-card.png"
          />
        </section>
      )}

      <StickyCta>
        {phase === "result" ? (
          <button type="button" className="btn btn-primary w-full" onClick={() => setShareOpen(true)} data-share-cta>
            <Share2 size={20} aria-hidden />
            지도에 떴어요 · 자랑하기
          </button>
        ) : (
          <button type="submit" form="dangol-form" className="btn btn-primary w-full" disabled={pending || leaving} data-find-cta={phase}>
            {phase === "name" ? "내 단골집 찍어보기" : pending || leaving ? "AI에게 물어보는 중…" : "AI에게 물어보기"}
            {!pending && !leaving && <ArrowRight size={20} aria-hidden />}
          </button>
        )}
      </StickyCta>
    </div>
  );
}
