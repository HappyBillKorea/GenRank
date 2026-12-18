"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleCheck, ImagePlus, Link2, PencilLine, Plus, X } from "lucide-react";
import type { FormState } from "@/app/actions";
import type { CategoryOption } from "@/lib/categories";
import type { DraftContent, FaqItemInput } from "@/lib/draft-schema";
import { CategoryPicker } from "./CategoryPicker";
import { Consent } from "./Consent";
import { StickyCta } from "./StickyCta";

type Candidate = { id: string; text: string };
type Generated = {
  tagline: string; intro: string; hours: string; address: string; phone: string;
  services: { name: string; description: string; price: string }[];
  faqs: { question_id: string; question: string; answer: string }[];
};

export type DraftEditorProps = {
  mode: "self" | "admin-create" | "admin-edit";
  initial: DraftContent;
  initialCategory: CategoryOption | null;
  categoryPresets: CategoryOption[];
  /** true 면 업종을 바꿀 수 없다 (진단에서 넘어온 경우) */
  lockCategory?: boolean;
  faqCandidates: Candidate[];
  token: string;
  diagnosisId?: string | null;
  /** 저장 서버 액션. self 는 신청자 정보가 함께 전달된다. */
  save: (payload: unknown) => Promise<FormState>;
};

const MAX_PHOTOS = 5;

function seedFaqs(cands: Candidate[]): FaqItemInput[] {
  return cands.slice(0, 5).map((c) => ({ question: c.text, answer: "", sourceQuestionId: c.id }));
}

export function DraftEditor(props: DraftEditorProps) {
  const { mode, token } = props;
  const isSelf = mode === "self";
  const [c, setC] = useState<DraftContent>(() =>
    props.initial.faqs.length === 0 && mode !== "admin-edit" ? { ...props.initial, faqs: seedFaqs(props.faqCandidates) } : props.initial,
  );
  const [category, setCategory] = useState<CategoryOption | null>(props.initialCategory);
  const [candidates, setCandidates] = useState<Candidate[]>(props.faqCandidates);
  const [method, setMethod] = useState<"link" | "direct">(mode === "admin-edit" ? "direct" : "link");
  const [fieldsOpen, setFieldsOpen] = useState(mode === "admin-edit");
  const [url, setUrl] = useState(props.initial.sourceUrl ?? "");
  const [generating, setGenerating] = useState(false);
  const [genNote, setGenNote] = useState<{ kind: "ok" | "fail"; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [applicantName, setApplicantName] = useState("");
  const [contact, setContact] = useState("");
  const [consent, setConsent] = useState(false);
  const [hp, setHp] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [doneSlug, setDoneSlug] = useState<string | null>(null);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof DraftContent>(k: K, v: DraftContent[K]) => {
    setSaved(false);
    setC((prev) => ({ ...prev, [k]: v }));
  };
  const showFields = method === "direct" || fieldsOpen;

  // 업종을 바꾸면 그 업종의 질문 자료(캐시)로 FAQ 후보를 다시 불러온다.
  async function changeCategory(next: CategoryOption | null) {
    setCategory(next);
    const list: Candidate[] = next
      ? await fetch(`/api/questions?key=${encodeURIComponent(next.key)}`).then((r) => r.json()).then((d) => d.questions as Candidate[]).catch(() => [])
      : [];
    setCandidates(list);
    setC((prev) => (prev.faqs.some((f) => f.answer.trim()) ? prev : { ...prev, faqs: seedFaqs(list) }));
  }

  async function generate() {
    if (!c.name.trim()) return setGenNote({ kind: "fail", text: "먼저 가게 이름을 입력해 주세요." });
    if (!url.trim()) return setGenNote({ kind: "fail", text: "홈페이지 또는 블로그 링크를 입력해 주세요." });
    setGenerating(true);
    setGenNote(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url, name: c.name, categoryKey: category?.key ?? null, token, hp }),
      });
      const data = (await res.json()) as { ok: boolean; message?: string; url?: string; content?: Generated };
      if (!data.ok || !data.content) {
        // 추출·생성 실패: 직접 입력으로 자연스럽게 넘긴다.
        setMethod("direct");
        setGenNote({ kind: "fail", text: data.message ?? "링크에서 내용을 가져오지 못했습니다. 아래에 직접 입력해 주세요." });
        return;
      }
      const g = data.content;
      const faqs: FaqItemInput[] = g.faqs.map((f) => ({ question: f.question, answer: f.answer, sourceQuestionId: f.question_id }));
      for (const cand of candidates) {
        if (faqs.length >= 5) break;
        if (!faqs.some((f) => f.sourceQuestionId === cand.id)) faqs.push({ question: cand.text, answer: "", sourceQuestionId: cand.id });
      }
      setC((prev) => ({
        ...prev,
        sourceUrl: data.url ?? url,
        tagline: g.tagline || prev.tagline,
        intro: g.intro || prev.intro,
        hours: g.hours || prev.hours,
        address: g.address || prev.address,
        phone: g.phone || prev.phone,
        services: g.services.length > 0 ? g.services : prev.services,
        faqs: faqs.length > 0 ? faqs : prev.faqs,
      }));
      setFieldsOpen(true);
      setSaved(false);
      setGenNote({ kind: "ok", text: "링크 내용으로 문구를 채웠습니다. 아래에서 확인하고 고쳐 주세요. 링크에 없던 정보는 비워 두었습니다." });
    } catch {
      setMethod("direct");
      setGenNote({ kind: "fail", text: "링크에서 내용을 가져오지 못했습니다. 아래에 직접 입력해 주세요." });
    } finally {
      setGenerating(false);
    }
  }

  async function upload(files: FileList | null) {
    if (!files) return;
    setUploading(true);
    setError(null);
    try {
      let photos = c.photos;
      for (const file of Array.from(files)) {
        if (photos.length >= MAX_PHOTOS) break;
        const fd = new FormData();
        fd.set("file", file);
        const res = await fetch("/api/uploads", { method: "POST", body: fd });
        const data = (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; url?: string; message?: string };
        if (data.ok && data.url) {
          photos = [...photos, data.url];
          set("photos", photos);
        } else setError(data.message ?? "사진을 올리지 못했습니다.");
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!showFields) return setError("링크에서 내용을 가져오거나, ‘직접 입력’을 눌러 내용을 적어 주세요.");
    if (isSelf && !consent) return setError("개인정보 수집·이용에 동의해 주세요.");
    setSaving(true);
    try {
      const content: DraftContent = { ...c, categoryKey: category?.key ?? null };
      const payload = isSelf ? { ...content, applicantName, contact, consent, token, hp, diagnosisId: props.diagnosisId ?? null } : content;
      const res = await props.save(payload);
      if (res?.error) setError(res.error);
      else if (res?.redirectTo) router.push(res.redirectTo);
      else if (res?.slug && isSelf) setDoneSlug(res.slug);
      else if (res?.ok) setSaved(true);
    } catch {
      setError("저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  }

  if (doneSlug) {
    const link = `/draft/${doneSlug}`;
    return (
      <div className="card text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-brand">
          <CircleCheck size={30} aria-hidden />
        </span>
        <h2 className="mt-3 text-2xl font-extrabold text-ink">시안이 만들어졌어요</h2>
        <p className="mt-1.5 text-base text-sub">확인 후 연락드리겠습니다. 시안은 지금 바로 보실 수 있어요.</p>
        <a href={link} className="btn btn-primary mt-5 w-full">
          내 가게 시안 보기
          <ArrowRight size={20} aria-hidden />
        </a>
        <p className="mt-3 break-all text-[13px] text-sub">{typeof window !== "undefined" ? window.location.origin + link : link}</p>
      </div>
    );
  }

  const unusedCandidates = candidates.filter((cand) => !c.faqs.some((f) => f.sourceQuestionId === cand.id));
  const submitLabel = saving ? "저장하는 중…" : isSelf ? "시안 만들기" : mode === "admin-create" ? "시안 저장하고 링크 만들기" : "변경 내용 저장";
  const busy = saving || generating || uploading;

  return (
    <form id="draft-form" onSubmit={submit} className="space-y-4">
      <section className="card space-y-4">
        <h2 className="text-lg font-extrabold text-ink">가게 기본 정보</h2>
        <div>
          <label className="label" htmlFor="d-name">가게 이름</label>
          <input id="d-name" className="input" required maxLength={60} value={c.name} onChange={(e) => set("name", e.target.value)} placeholder="예: 별빛미용실" />
        </div>
        <div>
          <span className="label">업종</span>
          {props.lockCategory && category ? (
            <p className="flex min-h-[52px] items-center rounded-2xl bg-canvas px-4 font-bold text-ink">{category.name}</p>
          ) : (
            <CategoryPicker presets={props.categoryPresets} value={category} onChange={changeCategory} />
          )}
        </div>
        <div>
          <label className="label" htmlFor="d-region">지역 <span className="font-normal text-sub">(선택)</span></label>
          <input id="d-region" className="input" maxLength={40} value={c.region ?? ""} onChange={(e) => set("region", e.target.value)} placeholder="예: 서울 마포구" />
        </div>
      </section>

      <section className="card space-y-4">
        <h2 className="text-lg font-extrabold text-ink">홈페이지에 담을 내용</h2>
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-canvas p-1.5" role="tablist">
          {([["link", "링크로 자동 작성", Link2], ["direct", "직접 입력", PencilLine]] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={method === key}
              onClick={() => setMethod(key)}
              className={`flex min-h-12 items-center justify-center gap-1.5 rounded-xl px-2 text-[15px] font-bold ${method === key ? "bg-white text-brand shadow-card" : "text-sub"}`}
            >
              <Icon size={17} aria-hidden />
              {label}
            </button>
          ))}
        </div>

        {method === "link" && (
          <div className="space-y-3">
            <p className="text-[15px] text-sub">
              블로그나 기존 홈페이지 링크를 넣으면 그 내용으로 문구를 정리해 드려요. 링크에 적힌 내용만 쓰고, 없는 가격·메뉴는 만들지 않습니다.
            </p>
            <input className="input" inputMode="url" placeholder="https://blog.naver.com/…" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="홈페이지 또는 블로그 링크" />
            <button type="button" className="btn btn-secondary w-full" onClick={generate} disabled={generating}>
              {generating ? "내용을 읽고 있어요…" : "링크 내용 가져오기"}
            </button>
          </div>
        )}
        {genNote && (
          <p role="status" className={genNote.kind === "ok" ? "note-ok" : "note-warn"}>
            {genNote.text}
          </p>
        )}

        {showFields && (
          <div className="space-y-4 border-t border-line pt-4">
            <div>
              <label className="label" htmlFor="d-tagline">한 줄 소개</label>
              <input id="d-tagline" className="input" maxLength={120} value={c.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="예: 망원동 골목의 1인 예약제 미용실" />
            </div>
            <div>
              <label className="label" htmlFor="d-intro">가게 소개</label>
              <textarea id="d-intro" className="input min-h-28" maxLength={1500} value={c.intro} onChange={(e) => set("intro", e.target.value)} placeholder="가게를 소개하는 글을 적어 주세요." />
            </div>
            <div>
              <span className="label">메뉴 · 서비스</span>
              <div className="space-y-2">
                {c.services.map((s, i) => (
                  <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-2xl bg-canvas p-2.5 sm:grid-cols-[1.2fr_1.6fr_1fr_auto]">
                    <input className="input" placeholder="이름" maxLength={80} value={s.name} aria-label={`메뉴 ${i + 1} 이름`}
                      onChange={(e) => set("services", c.services.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                    <input className="input col-span-2 sm:col-span-1" placeholder="설명 (선택)" maxLength={200} value={s.description} aria-label={`메뉴 ${i + 1} 설명`}
                      onChange={(e) => set("services", c.services.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                    <input className="input col-span-2 sm:col-span-1" placeholder="가격 (선택)" maxLength={60} value={s.price} aria-label={`메뉴 ${i + 1} 가격`}
                      onChange={(e) => set("services", c.services.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} />
                    <button type="button" aria-label={`메뉴 ${i + 1} 삭제`} className="col-start-2 row-start-1 flex h-[52px] w-11 items-center justify-center rounded-2xl text-sub hover:bg-white sm:col-start-auto sm:row-start-auto"
                      onClick={() => set("services", c.services.filter((_, j) => j !== i))}>
                      <X size={20} aria-hidden />
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => set("services", [...c.services, { name: "", description: "", price: "" }])}>
                <Plus size={16} aria-hidden /> 메뉴 · 서비스 추가
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="d-hours">영업시간</label>
                <textarea id="d-hours" className="input min-h-20" maxLength={300} value={c.hours} onChange={(e) => set("hours", e.target.value)} placeholder="예: 화~토 10:00-19:00 / 일·월 휴무" />
              </div>
              <div>
                <label className="label" htmlFor="d-address">주소</label>
                <textarea id="d-address" className="input min-h-20" maxLength={200} value={c.address} onChange={(e) => set("address", e.target.value)} placeholder="예: 서울 마포구 …" />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="d-phone">가게 전화번호</label>
              <input id="d-phone" className="input" maxLength={40} inputMode="tel" value={c.phone} onChange={(e) => set("phone", e.target.value)} placeholder="예: 02-000-0000" />
            </div>
            <div>
              <span className="label">사진 <span className="font-normal text-sub">(최대 {MAX_PHOTOS}장 · 첫 사진이 대표 사진)</span></span>
              <div className="flex flex-wrap gap-2">
                {c.photos.map((p, i) => (
                  <div key={p} className="relative h-24 w-24 overflow-hidden rounded-2xl">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p} alt={`사진 ${i + 1}`} className="h-full w-full object-cover" />
                    <button type="button" aria-label={`사진 ${i + 1} 삭제`} onClick={() => set("photos", c.photos.filter((x) => x !== p))}
                      className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-ink/70 text-white">
                      <X size={16} aria-hidden />
                    </button>
                  </div>
                ))}
                {c.photos.length < MAX_PHOTOS && (
                  <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-mute bg-canvas text-[13px] font-semibold text-sub hover:border-brand hover:text-brand">
                    <ImagePlus size={22} aria-hidden />
                    {uploading ? "올리는 중…" : "사진 추가"}
                    <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => upload(e.target.files)} disabled={uploading} />
                  </label>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {showFields && (
        <section className="card space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-ink">자주 묻는 질문</h2>
            <p className="mt-1 text-[15px] text-sub">
              {candidates.length > 0
                ? "이 업종에서 손님들이 AI에게 실제로 묻는 질문이에요. 답할 수 있는 것만 적어 주세요. 비워 두셔도 됩니다. (질문 자료 출처: GenRank.com)"
                : "홈페이지에 담을 질문과 답변을 적어 주세요. 비워 두셔도 됩니다."}
            </p>
          </div>
          {c.faqs.map((f, i) => (
            <div key={i} className="space-y-2 rounded-2xl bg-canvas p-3">
              <div className="flex items-start gap-2">
                <span className="mt-3 font-extrabold text-brand">Q</span>
                <input className="input" maxLength={200} value={f.question} aria-label={`질문 ${i + 1}`} readOnly={isSelf && !!f.sourceQuestionId}
                  onChange={(e) => set("faqs", c.faqs.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)))} placeholder="질문" />
                <button type="button" aria-label={`질문 ${i + 1} 빼기`} className="flex h-[52px] w-10 shrink-0 items-center justify-center rounded-2xl text-sub hover:bg-white"
                  onClick={() => set("faqs", c.faqs.filter((_, j) => j !== i))}>
                  <X size={20} aria-hidden />
                </button>
              </div>
              <textarea className="input min-h-20" maxLength={1000} value={f.answer} aria-label={`답변 ${i + 1}`}
                onChange={(e) => set("faqs", c.faqs.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)))} placeholder="답변 (비워 두면 제작 상담 때 함께 채워요)" />
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            {unusedCandidates.length > 0 && (
              <select
                className="input w-auto max-w-full text-[15px]"
                value=""
                aria-label="질문 추가"
                onChange={(e) => {
                  const cand = candidates.find((x) => x.id === e.target.value);
                  if (cand) set("faqs", [...c.faqs, { question: cand.text, answer: "", sourceQuestionId: cand.id }]);
                }}
              >
                <option value="">+ 손님들이 묻는 질문에서 추가</option>
                {unusedCandidates.map((cand) => (
                  <option key={cand.id} value={cand.id}>{cand.text}</option>
                ))}
              </select>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set("faqs", [...c.faqs, { question: "", answer: "", sourceQuestionId: null }])}>
              <Plus size={16} aria-hidden /> 직접 질문 추가
            </button>
          </div>
        </section>
      )}

      {isSelf && (
        <section className="card space-y-4">
          <h2 className="text-lg font-extrabold text-ink">신청자 정보</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="d-applicant">신청자 이름</label>
              <input id="d-applicant" className="input" required maxLength={40} value={applicantName} onChange={(e) => setApplicantName(e.target.value)} autoComplete="name" />
            </div>
            <div>
              <label className="label" htmlFor="d-contact">연락받을 전화번호 또는 이메일</label>
              <input id="d-contact" className="input" required maxLength={100} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="010-0000-0000" />
            </div>
          </div>
          <Consent items="신청자 이름, 전화번호 또는 이메일, 입력하신 가게 정보" purpose="시안 제작 및 제작 상담" checked={consent} onChange={setConsent} />
          <div className="hidden" aria-hidden="true">
            <input type="text" name="website" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} />
          </div>
        </section>
      )}

      {error && (
        <p role="alert" className="note-warn">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="note-ok">
          저장되었습니다.
        </p>
      )}
      {isSelf ? (
        <StickyCta>
          <button type="submit" form="draft-form" className="btn btn-primary w-full" disabled={busy}>
            {submitLabel}
            {!saving && <ArrowRight size={20} aria-hidden />}
          </button>
        </StickyCta>
      ) : (
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {submitLabel}
        </button>
      )}
    </form>
  );
}
