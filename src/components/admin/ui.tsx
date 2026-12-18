"use client";

import { useState } from "react";

/** 값이 바뀌면 바로 폼을 제출하는 상태 선택 */
export function AutoSubmitSelect({ name, value, options, label }: { name: string; value: string; options: Record<string, string>; label: string }) {
  return (
    <select
      name={name}
      defaultValue={value}
      aria-label={label}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className="rounded-lg border border-mute bg-white px-2 py-1.5 text-sm"
    >
      {Object.entries(options).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}

/** 링크 복사 (대량 발송 기능은 없다. 운영자가 직접 전달한다) */
export function CopyLink({ path, disabled, disabledReason }: { path: string; disabled?: boolean; disabledReason?: string }) {
  const [copied, setCopied] = useState(false);
  if (disabled) return <span className="text-xs text-point-dark">{disabledReason}</span>;
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={async () => {
        await navigator.clipboard.writeText(window.location.origin + path);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "복사됨" : "링크 복사"}
    </button>
  );
}

export function ConfirmButton({ children, message, className }: { children: React.ReactNode; message: string; className?: string }) {
  return (
    <button
      type="submit"
      className={className ?? "btn btn-ghost btn-sm"}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
