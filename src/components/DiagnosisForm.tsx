"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronDown, Store } from "lucide-react";
import { startDiagnosis, type FormState } from "@/app/actions";
import type { CategoryOption } from "@/lib/category-key";
import { CategoryPicker } from "./CategoryPicker";
import { keepValues } from "./keepValues";
import { Podium } from "./Podium";
import { SourceNote } from "./SourceNote";
import { StickyCta } from "./StickyCta";

export type RegionOption = { id: string; name: string; level: string; parentId: string | null };

function Select({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select {...props} className="input pr-10">
        {children}
      </select>
      <ChevronDown size={18} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sub" aria-hidden />
    </div>
  );
}

export function DiagnosisForm({
  presets,
  regions,
  fallbackRegions,
  token,
}: {
  presets: CategoryOption[];
  regions: RegionOption[];
  fallbackRegions: string[];
  token: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(startDiagnosis, {});
  const [name, setName] = useState("");
  const [category, setCategory] = useState<CategoryOption | null>(null);
  const [sido, setSido] = useState("");
  const [sigungu, setSigungu] = useState("");
  const previewRef = useRef<HTMLElement>(null);

  const sidos = useMemo(() => regions.filter((r) => r.level === "sido"), [regions]);
  const sigungus = useMemo(() => regions.filter((r) => r.level === "sigungu" && r.parentId === sido), [regions, sido]);
  const hasRegionData = sidos.length > 0;

  // 업종을 고르면 순위 카드가 나타난 곳으로 부드럽게 이동한다.
  useEffect(() => {
    if (category) previewRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [category]);

  return (
    <div>
      <form id="check-form" action={action} onSubmit={keepValues(action)} className="card space-y-2.5 p-4 sm:p-5">
        <div className="relative">
          <Store size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sub" aria-hidden />
          <input
            name="name"
            className="input pl-11"
            placeholder="가게 이름 (예: 별빛미용실)"
            aria-label="가게 이름"
            required
            minLength={2}
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <CategoryPicker presets={presets} value={category} onChange={setCategory} />
        {hasRegionData ? (
          <div className="grid grid-cols-2 gap-2">
            <Select value={sido} onChange={(e) => { setSido(e.target.value); setSigungu(""); }} aria-label="지역 (시/도)">
              <option value="">지역 (시/도)</option>
              {sidos.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
            <Select value={sigungu} onChange={(e) => setSigungu(e.target.value)} disabled={sigungus.length === 0} aria-label="시/군/구">
              <option value="">시/군/구</option>
              {sigungus.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
            <input type="hidden" name="regionId" value={sigungu || sido} />
          </div>
        ) : (
          <Select name="region" defaultValue="" aria-label="지역">
            <option value="">지역 (선택)</option>
            {fallbackRegions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
        )}
        {/* 봇 차단용 필드: 사람에게는 보이지 않는다 */}
        <div className="hidden" aria-hidden="true">
          <label>
            홈페이지 주소(입력하지 마세요)
            <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <input type="hidden" name="token" value={token} />
        {state.error && (
          <p role="alert" className="note-warn">
            {state.error}
          </p>
        )}
      </form>

      {category && (
        <section ref={previewRef} className="mt-6 scroll-mt-4" aria-live="polite">
          <h2 className="mb-3 text-lg font-extrabold text-ink">
            지금 AI가 추천하는 <span className="text-point-dark">{category.name}</span> 상위 3곳
          </h2>
          <Podium
            key={category.key}
            animated
            rows={category.top3.map((n, i) => ({ rank: i + 1, name: n }))}
            mine={category.top3.length > 0 ? { name: name.trim() || "사장님 가게", state: "unknown" } : undefined}
            emptyHint="아래 ‘무료로 확인하기’를 누르면 바로 확인해 드려요."
          />
          {category.top3.length > 0 && (
            <>
              <p className="mt-4 text-center text-xl font-extrabold text-ink">사장님 가게는 몇 위일까요?</p>
              <SourceNote weekStart={category.weekStart} national className="mt-1 text-center" />
            </>
          )}
        </section>
      )}

      <StickyCta>
        <button type="submit" form="check-form" className="btn btn-primary w-full" disabled={pending}>
          {pending ? "확인하는 중…" : "무료로 확인하기"}
          {!pending && <ArrowRight size={20} aria-hidden />}
        </button>
      </StickyCta>
    </div>
  );
}
