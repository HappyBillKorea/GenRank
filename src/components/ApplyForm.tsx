"use client";

import { useActionState } from "react";
import { ArrowRight, CircleCheck } from "lucide-react";
import { applyForProduction, type FormState } from "@/app/actions";
import { Consent } from "./Consent";
import { keepValues } from "./keepValues";

/** 제작 신청 폼. 이미 신청했으면 완료 상태만 보여준다. */
export function ApplyForm({ slug, token, applied }: { slug: string; token: string; applied: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(applyForProduction, {});
  if (applied || state.ok)
    return (
      <div className="card text-center" role="status">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-brand">
          <CircleCheck size={30} aria-hidden />
        </span>
        <p className="mt-3 text-[22px] font-extrabold text-ink">신청 완료</p>
        <p className="mt-1 text-base text-sub">제작 신청이 접수됐어요. 확인 후 남겨 주신 연락처로 연락드리겠습니다.</p>
      </div>
    );
  return (
    <form action={action} onSubmit={keepValues(action)} className="card space-y-4">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="token" value={token} />
      <div className="hidden" aria-hidden="true">
        <input type="text" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div>
        <label className="label" htmlFor="a-name">
          신청자 이름
        </label>
        <input id="a-name" name="applicantName" className="input" required maxLength={40} autoComplete="name" />
      </div>
      <div>
        <label className="label" htmlFor="a-contact">
          전화번호 또는 이메일
        </label>
        <input id="a-contact" name="contact" className="input" required maxLength={100} placeholder="010-0000-0000" />
      </div>
      <Consent items="신청자 이름, 전화번호 또는 이메일" purpose="시안 제작 및 제작 상담" />
      {state.error && (
        <p role="alert" className="note-warn">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "접수하는 중…" : "이 시안으로 제작 신청하기"}
        {!pending && <ArrowRight size={20} aria-hidden />}
      </button>
      <p className="text-center text-[13px] text-sub">지금 결제하지 않아요. 신청 후 상담으로 확정합니다.</p>
    </form>
  );
}
