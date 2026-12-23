"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} className="sheet" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()} aria-label={title}>
      <div className="sheet-in">
        <div className="row"><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="닫기"><X aria-hidden /></button></div>
        {children}
      </div>
    </dialog>
  );
}
