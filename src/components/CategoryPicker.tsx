"use client";

import { useRef, useState } from "react";
import { Check, Search } from "lucide-react";
import { keywordOption, type CategoryOption } from "@/lib/category-key";

/**
 * 업종 선택: 대표 업종 칩 + 이름 검색. 검색은 서버 DB의 카테고리 목록만 조회한다.
 * 목록에 없는 업종도 입력한 이름 그대로 고를 수 있다(제출할 때 서버가 한 번 맞춰 본다).
 */
export function CategoryPicker({
  presets,
  value,
  onChange,
}: {
  presets: CategoryOption[];
  value: CategoryOption | null;
  onChange: (v: CategoryOption | null) => void;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<CategoryOption[] | null>(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = (text: string) => {
    setQ(text);
    if (timer.current) clearTimeout(timer.current);
    const term = text.trim();
    const my = ++seq.current;
    if (!term) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/categories?q=${encodeURIComponent(term)}`);
        const data = (await res.json()) as { options: CategoryOption[] };
        if (my === seq.current) setResults(data.options);
      } catch {
        if (my === seq.current) setResults([]);
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 250);
  };

  const pick = (o: CategoryOption) => {
    onChange(o);
    search("");
  };

  return (
    <div>
      <input type="hidden" name="categoryKey" value={value?.key ?? ""} />
      {value ? (
        <div className="flex min-h-[52px] items-center justify-between gap-3 rounded-2xl border-2 border-brand bg-brand-soft px-4">
          <span className="flex min-w-0 items-center gap-2 font-bold text-brand-dark">
            <Check size={18} className="shrink-0" aria-hidden />
            <span className="truncate">{value.name}</span>
          </span>
          <button type="button" onClick={() => onChange(null)} className="min-h-11 shrink-0 px-1 text-sm font-bold text-brand underline underline-offset-4">
            바꾸기
          </button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sub" aria-hidden />
            <input
              className="input pl-11"
              placeholder="업종 (예: 미용실, 카페, 치과)"
              value={q}
              onChange={(e) => search(e.target.value)}
              aria-label="업종 검색"
              autoComplete="off"
              enterKeyHint="search"
            />
          </div>
          {results !== null && (
            <ul className="mt-2 max-h-60 overflow-auto rounded-2xl border border-line bg-white" role="listbox">
              {results.length === 0 && !loading && (
                <li>
                  {q.trim().length >= 2 ? (
                    <button type="button" onClick={() => pick(keywordOption(q))} className="block min-h-12 w-full px-4 py-3 text-left text-base font-semibold text-ink hover:bg-canvas">
                      ‘{q.trim()}’ 업종으로 확인하기
                    </button>
                  ) : (
                    <p className="px-4 py-3 text-sm text-sub">업종 이름을 두 글자 이상 입력해 주세요.</p>
                  )}
                </li>
              )}
              {results.map((o) => (
                <li key={o.key}>
                  <button type="button" onClick={() => pick(o)} className="block min-h-12 w-full px-4 py-3 text-left text-base font-semibold text-ink hover:bg-canvas">
                    {o.path}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {presets.length > 0 && results === null && (
            <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {presets.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => pick(o)}
                  className="min-h-10 shrink-0 rounded-full border border-line bg-white px-4 text-sm font-bold text-ink hover:border-brand hover:text-brand"
                >
                  {o.name}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
