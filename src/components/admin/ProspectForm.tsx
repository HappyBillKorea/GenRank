"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { FormState } from "@/app/actions";
import { saveProspect } from "@/app/admin/actions";
import { PROSPECT_STATUS } from "@/config/labels";
import type { CategoryOption } from "@/lib/categories";
import { CategoryPicker } from "@/components/CategoryPicker";
import { keepValues } from "@/components/keepValues";

export type ProspectValues = {
  id?: string; name: string; region: string; address: string; phone: string; sourceUrl: string; hasHomepage: boolean;
  permissionGranted: boolean; permissionDate: string; status: string; memo: string;
};

export function ProspectForm({ values, category, presets }: { values: ProspectValues; category: CategoryOption | null; presets: CategoryOption[] }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(saveProspect, {});
  const [cat, setCat] = useState<CategoryOption | null>(category);
  const [granted, setGranted] = useState(values.permissionGranted);
  useEffect(() => {
    if (state.redirectTo) router.push(state.redirectTo);
  }, [state, router]);

  return (
    <form action={action} onSubmit={keepValues(action)} className="card space-y-4">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="p-name">상호</label>
          <input id="p-name" name="name" className="input" required maxLength={60} defaultValue={values.name} />
        </div>
        <div>
          <span className="label">업종</span>
          <CategoryPicker presets={presets} value={cat} onChange={setCat} />
        </div>
        <div>
          <label className="label" htmlFor="p-region">지역</label>
          <input id="p-region" name="region" className="input" maxLength={40} defaultValue={values.region} placeholder="예: 서울 마포구" />
        </div>
        <div>
          <label className="label" htmlFor="p-phone">연락처</label>
          <input id="p-phone" name="phone" className="input" maxLength={40} defaultValue={values.phone} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="p-address">주소</label>
          <input id="p-address" name="address" className="input" maxLength={200} defaultValue={values.address} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="p-url">홈페이지/블로그 링크</label>
          <input id="p-url" name="sourceUrl" className="input" maxLength={500} defaultValue={values.sourceUrl} placeholder="https://" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-ink">
          <input type="checkbox" name="hasHomepage" defaultChecked={values.hasHomepage} className="h-4 w-4" /> 홈페이지 있음
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-ink">
          <input type="checkbox" name="permissionGranted" checked={granted} onChange={(e) => setGranted(e.target.checked)} className="h-4 w-4" /> 시안 전달 허락받음
        </label>
        <div>
          <label className="label" htmlFor="p-pdate">허락 날짜</label>
          <input id="p-pdate" type="date" name="permissionDate" className="input" defaultValue={values.permissionDate} disabled={!granted} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[200px_1fr]">
        <div>
          <label className="label" htmlFor="p-status">상태</label>
          <select id="p-status" name="status" className="input" defaultValue={values.status}>
            {Object.entries(PROSPECT_STATUS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="p-memo">메모</label>
          <textarea id="p-memo" name="memo" className="input min-h-20" maxLength={2000} defaultValue={values.memo} />
        </div>
      </div>
      {state.error && <p role="alert" className="rounded-xl bg-point-soft px-4 py-3 text-sm font-medium text-point-dark">{state.error}</p>}
      {state.ok && !state.redirectTo && <p role="status" className="rounded-xl bg-brand-soft px-4 py-3 text-sm font-medium text-brand">저장되었습니다.</p>}
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "저장하는 중…" : values.id ? "저장" : "영업 대상 등록"}
      </button>
    </form>
  );
}
