"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, LoaderCircle } from "lucide-react";

/** 첫 화면 입력: 제품 링크 하나. 제품군·브랜드·가격·가까운 질문은 서버가 링크에서 읽는다. */
export function LinkForm() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!text.trim()) {
      setError("제품 링크를 붙여 넣어 주세요.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/product", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 3000) }) });
      const j = (await res.json()) as { ok: true; href: string } | { ok: false; error: string };
      if (j.ok) {
        router.push(j.href);
        return;
      }
      setError(j.error);
    } catch {
      setError("연결이 끊겨 링크를 확인하지 못했어요. 잠시 뒤 다시 눌러 주세요.");
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <label htmlFor="product-link" className="text-[17px] font-bold">
        사려는 제품 링크를 붙여 넣으세요
      </label>
      <div className="relative">
        <Link2 size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-faint" aria-hidden />
        <input id="product-link" className="field pl-11" value={text} onChange={(e) => setText(e.target.value)} placeholder="https://…" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby="product-link-help" aria-invalid={!!error} />
      </div>
      <p id="product-link-help" className="note">
        제품 이름, 브랜드, 가격, 제품군을 링크에서 읽어 자동으로 채워요. 쇼핑 앱의 ‘공유하기’ 문구를 통째로 붙여 넣어도 돼요.
      </p>
      {error && (
        <p role="alert" className="rounded-xl border border-accent bg-accent-soft px-4 py-3 text-[15px] font-semibold text-accent-strong">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={busy}>
        {busy ? (
          <>
            <LoaderCircle size={18} className="animate-spin" aria-hidden /> 링크에서 제품 정보 읽는 중…
          </>
        ) : (
          "후회 위험도 보기"
        )}
      </button>
    </form>
  );
}
