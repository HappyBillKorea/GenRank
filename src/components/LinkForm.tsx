"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, LoaderCircle } from "lucide-react";

type Sent = { text: string; html?: string; name?: string; price?: number };
type Reply = { ok: true; href: string } | { ok: false; error: string; needName?: boolean };

/** 북마크 버튼이 주소 # 뒤에 실어 보낸 상품 페이지 정보 */
function fromHash(): Sent | null {
  if (!window.location.hash.startsWith("#p=")) return null;
  try {
    const j = JSON.parse(decodeURIComponent(window.location.hash.slice(3))) as { u?: unknown; h?: unknown };
    if (typeof j.u === "string" && typeof j.h === "string") return { text: j.u, html: j.h };
  } catch {
    /* 깨진 값 */
  }
  return null;
}

/** 입력은 제품 링크(또는 공유 문구) 하나. 제품군·브랜드·가격·가까운 질문은 서버가 읽는다. auto 면 받은 값으로 바로 시작한다. */
export function LinkForm({ initialText = "", auto = false }: { initialText?: string; auto?: boolean }) {
  const router = useRouter();
  const [text, setText] = useState(initialText);
  const [needName, setNeedName] = useState(false);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const send = async (body: Sent) => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/product", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = (await res.json()) as Reply;
      if (j.ok) {
        // 공유·북마크로 온 화면은 기록에 남기지 않는다(뒤로 가기 때 다시 시작되지 않게).
        if (auto) router.replace(j.href);
        else router.push(j.href);
        return;
      }
      setError(j.error);
      if (j.needName) setNeedName(true);
    } catch {
      setError("연결이 끊겨 링크를 확인하지 못했어요. 잠시 뒤 다시 눌러 주세요.");
    }
    setBusy(false);
  };

  useEffect(() => {
    if (!auto || started.current) return;
    started.current = true;
    const sent = fromHash() ?? (initialText ? { text: initialText } : null);
    if (!sent) return;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 넘겨받은 값으로 한 번만 시작한다
    setText(sent.text);
    void send(sent);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 열렸을 때만
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!text.trim() && !name.trim()) {
      setError("제품 링크를 붙여 넣어 주세요.");
      return;
    }
    const won = Number(price) * 10_000;
    void send({ text: text.slice(0, 3000), ...(needName && name.trim() ? { name: name.trim(), ...(won > 0 ? { price: won } : {}) } : {}) });
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <label htmlFor="product-link" className="text-[17px] font-bold">
        사려는 제품 링크를 붙여 넣으세요
      </label>
      <div className="relative">
        <Link2 size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-faint" aria-hidden />
        <input id="product-link" className="field pl-11" value={text} onChange={(e) => { setText(e.target.value); setNeedName(false); }} placeholder="https://…" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby="product-link-help" />
      </div>
      <p id="product-link-help" className="note">
        제품 이름, 브랜드, 가격, 제품군을 링크에서 읽어 자동으로 채워요. 쿠팡·네이버는 앱의 ‘공유하기’에서 복사한 문구를 통째로 붙여 넣으면 더 잘 읽어요.
      </p>
      {error && (
        <p role="alert" className="rounded-xl border border-accent bg-accent-soft px-4 py-3 text-[15px] font-semibold text-accent-strong">
          {error}
        </p>
      )}
      {needName && (
        <div className="flex gap-2">
          <input className="field min-w-0 flex-1" value={name} maxLength={150} onChange={(e) => setName(e.target.value)} placeholder="제품 이름 (예: 소니 무선 이어폰)" aria-label="제품 이름" autoComplete="off" />
          <input className="field w-[7.5rem] shrink-0" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, "").slice(0, 5))} placeholder="만원(선택)" aria-label="가격(만원, 선택)" />
        </div>
      )}
      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={busy}>
        {busy ? (
          <>
            <LoaderCircle size={18} className="animate-spin" aria-hidden /> 제품 정보 읽는 중…
          </>
        ) : (
          "후회 위험도 보기"
        )}
      </button>
    </form>
  );
}
