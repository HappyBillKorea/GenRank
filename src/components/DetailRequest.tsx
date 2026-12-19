"use client";

import { useActionState, useState } from "react";
import { requestDetail, type FormState } from "@/app/actions";
import { Consent } from "./Consent";
import { keepValues } from "./keepValues";

/**
 * 내 가게 순위 확인(2단계): 연락처를 입력해야만 업체 조회가 실행된다.
 * instant=false (오늘 조회 가능 건수 소진, 또는 순위 자료 준비 중) 이면 결과지를 보내드리는 신청으로 접수한다.
 */
export function DetailRequest({ diagnosisId, token, instant }: { diagnosisId: string; token: string; instant: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(requestDetail, {});

  if (!open)
    return (
      <div>
        {!instant && <p className="mb-3 text-sm text-sub">지금은 바로 조회하기 어려워요. 신청하시면 상세 결과지를 보내드립니다.</p>}
        <button type="button" className="btn btn-secondary w-full" onClick={() => setOpen(true)}>
          내 가게 순위 자세히 보기
        </button>
      </div>
    );
  return (
    <form action={action} onSubmit={keepValues(action)} className="space-y-3">
      <input type="hidden" name="diagnosisId" value={diagnosisId} />
      <input type="hidden" name="token" value={token} />
      <div className="hidden" aria-hidden="true">
        <input type="text" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div>
        <label className="label" htmlFor="contact">
          결과를 받을 전화번호 또는 이메일
        </label>
        <input id="contact" name="contact" className="input" placeholder="010-0000-0000" required maxLength={100} autoComplete="tel" />
      </div>
      <Consent items="전화번호 또는 이메일, 가게 이름" purpose="상세 결과 안내 및 제작 상담" />
      {state.error && (
        <p role="alert" className="note-warn">
          {state.error}
        </p>
      )}
      {pending && instant && (
        <p role="status" className="flex items-center justify-center gap-2 text-[15px] font-bold text-brand">
          AI 답변 10개 확인 중
          <span className="typing-dots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
        </p>
      )}
      <button type="submit" className="btn btn-secondary w-full" disabled={pending}>
        {pending ? "확인하는 중…" : instant ? "내 가게 순위 확인하기" : "상세 결과지 신청하기"}
      </button>
    </form>
  );
}
