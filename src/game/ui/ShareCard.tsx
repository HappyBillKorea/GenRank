"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { GAME_NAME } from "../config";
import { CARD, drawCard, type CardData } from "./card";

/**
 * 결과 카드와 공유 버튼. 누르면 카드 그림을 휴대폰의 공유 창으로 보내고, 보낼 수 없는 브라우저면 그림을 저장한다.
 * path 는 같은 대진이 열리는 주소다. open 이면 처음부터 카드를 보여 준다.
 */
export function ShareCard({ card, path, text, open: shown = false, alt, copied = "주소를 복사했어요. 열면 같은 대진이 나와요." }: { card: CardData; path: string; text: string; open?: boolean; alt: string; copied?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), job = useRef<Promise<File | null> | null>(null);
  const [open, setOpen] = useState(shown), [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const make = useCallback(() => (job.current ??= (async () => {
    const c = ref.current;
    if (!c) return null;
    await drawCard(c, card);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    return blob && new File([blob], "rankmon-result.png", { type: "image/png" });
  })().catch(() => { job.current = null; return null; })), [card]);
  // 누른 직후에 바로 보낼 수 있게 미리 그려 둔다. 그리느라 늦어지면 공유 창을 막는 브라우저가 있다.
  useEffect(() => { void make(); }, [make]);

  const save = async () => {
    const f = await make();
    if (!f) return setMsg("이미지를 만들지 못했어요. 다시 눌러 주세요.");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setMsg("이미지를 저장했어요.");
  };
  const share = async () => {
    setOpen(true);
    setBusy(true);
    setMsg(null);
    const f = await make(), url = window.location.origin + path;
    setBusy(false);
    if (!f) return setMsg("이미지를 만들지 못했어요. 다시 눌러 주세요.");
    // 그림과 함께 보내면 주소 칸을 버리는 앱이 있어 글에도 주소를 적는다.
    const data: ShareData = { title: GAME_NAME, text: `${text}\n${url}`, files: [f] };
    if (!navigator.canShare?.(data)) return save();
    try {
      await navigator.share(data);
    } catch (e) {
      if ((e as Error).name !== "AbortError") await save();
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + path);
      setMsg(copied);
    } catch {
      setMsg(window.location.origin + path);
    }
  };
  return (
    <div className="share" data-sharebox>
      <canvas ref={ref} width={CARD.w} height={CARD.h} className="sharecard" role="img" aria-label={alt} hidden={!open} data-sharecard data-brag={card.brag} />
      <button className="btn btn-sub" onClick={share} disabled={busy} data-share><Share2 size={20} aria-hidden /> {busy ? "카드 만드는 중" : "결과 카드 공유"}</button>
      {open && <div className="two"><button className="btn btn-sub" onClick={save} data-download><Download size={20} aria-hidden /> 이미지 저장</button><button className="btn btn-sub" onClick={copy} data-copy>주소 복사</button></div>}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
