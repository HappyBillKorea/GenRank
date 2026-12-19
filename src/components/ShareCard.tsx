"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Download, MessageCircle } from "lucide-react";

/**
 * 공유 카드: 확인 결과를 이미지 카드로 보여 주고, 카카오톡(링크)·인스타그램(이미지)으로 공유한다.
 * - 휴대폰에서는 기기의 공유 창을 연다. 거기서 카카오톡이나 인스타그램을 고르면 된다.
 * - 공유 창이 없는 브라우저에서는 링크 복사·이미지 저장으로 대신한다.
 * 이미지는 서버가 저장된 결과로 그린 것이다(imagePath). 외부 서비스로 자료를 보내지 않는다.
 */
export function ShareCard({ sharePath, imagePath, title, text, fileName }: { sharePath: string; imagePath: string; title: string; text: string; fileName: string }) {
  const [note, setNote] = useState<string | null>(null);
  const file = useRef<File | null>(null);

  // 누르는 순간 바로 공유 창을 열 수 있게(브라우저는 누른 직후에만 공유를 허용한다) 이미지를 미리 받아 둔다.
  useEffect(() => {
    let alive = true;
    file.current = null;
    fetch(imagePath)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => { if (alive) file.current = new File([b], fileName, { type: "image/png" }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [imagePath, fileName]);

  const aborted = (e: unknown) => (e as Error)?.name === "AbortError";
  const getFile = async () => {
    if (file.current) return file.current;
    const r = await fetch(imagePath);
    if (!r.ok) throw new Error(String(r.status));
    return (file.current = new File([await r.blob()], fileName, { type: "image/png" }));
  };
  const save = (f: File) => {
    const url = URL.createObjectURL(f);
    const a = document.createElement("a");
    a.href = url;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const shareLink = async () => {
    setNote(null);
    const url = new URL(sharePath, window.location.origin).toString();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (e) {
        if (aborted(e)) return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNote("링크를 복사했어요. 카카오톡 대화방에 붙여 넣어 보내 주세요.");
    } catch {
      setNote(`이 주소를 복사해 카카오톡으로 보내 주세요: ${url}`);
    }
  };

  const shareImage = async () => {
    setNote(null);
    try {
      const f = await getFile();
      if (typeof navigator.share === "function" && navigator.canShare?.({ files: [f] })) {
        try {
          await navigator.share({ files: [f], title });
          return;
        } catch (e) {
          if (aborted(e)) return;
        }
      }
      save(f);
      setNote("이미지를 저장했어요. 인스타그램에서 사진으로 올려 주세요.");
    } catch {
      setNote("이미지를 만들지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
  };

  const saveImage = async () => {
    setNote(null);
    try {
      save(await getFile());
      setNote("이미지를 저장했어요.");
    } catch {
      setNote("이미지를 만들지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
  };

  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element -- 서버가 요청 때마다 그리는 카드 이미지라 최적화 대상이 아니다 */}
      <img src={imagePath} alt={`${title} 공유 카드`} width={1080} height={1080} loading="lazy" className="mx-auto aspect-square w-full max-w-[320px] rounded-[20px] bg-white shadow-card" />
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button type="button" className="btn btn-ghost px-3 text-base" onClick={shareLink} data-share="kakao">
          <MessageCircle size={19} aria-hidden />
          카카오톡 공유
        </button>
        <button type="button" className="btn btn-ghost px-3 text-base" onClick={shareImage} data-share="instagram">
          <Camera size={19} aria-hidden />
          인스타 공유
        </button>
      </div>
      <button type="button" className="mx-auto mt-2 flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand" onClick={saveImage} data-share="save">
        <Download size={16} aria-hidden />
        이미지로 저장
      </button>
      {note && (
        <p role="status" className="note-ok mt-2 break-all">
          {note}
        </p>
      )}
      <p className="mt-2 text-center text-[13px] text-sub">공유 창이 뜨면 카카오톡이나 인스타그램을 골라 주세요.</p>
    </div>
  );
}
