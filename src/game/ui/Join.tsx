"use client";

import { useState } from "react";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { checkSignup, CONSENT, LOGIN_LOCK_MINUTES, NICKNAME_MAX, NICKNAME_MIN, PASSWORD_MIN, type FieldErrors, type SignupForm } from "../../config/account";
import { TIERS } from "../config";
import { totalsOf } from "../records";
import { api, failText, type Account, type JoinResult, type Me } from "./account";

type Props = { mode: "signup" | "login"; nickname: string; account: Account; onMode: (m: "signup" | "login") => void; onBack: () => void; onDone: (clear: boolean) => void };
type Done = { me: Me; made: boolean; result: JoinResult | null };

/** 가입과 로그인. 끝나면 게스트 기록을 합친 결과를 보여 준다. */
export function Join({ mode, nickname, account, onMode, onBack, onDone }: Props) {
  const [done, setDone] = useState<Done | null>(null);
  const finish = async (me: Me, made: boolean) => setDone({ me, made, result: await account.join(me) });
  if (done) return <Joined {...done} onDone={() => onDone(!!done.result?.clear)} />;
  return (
    <main className="splash account" data-account={mode}>
      <button className="linkbtn back" onClick={onBack}><ArrowLeft size={18} aria-hidden /> 돌아가기</button>
      <header className="join-head"><h1>{mode === "signup" ? "감독 계정 만들기" : "로그인"}</h1></header>
      {mode === "signup" ? <Signup nickname={nickname} onMade={(me) => finish(me, true)} /> : <Login onIn={(me) => finish(me, false)} />}
      <p className="muted">{mode === "signup" ? "이미 계정이 있나요?" : "아직 계정이 없나요?"} <button className="linkbtn" onClick={() => onMode(mode === "signup" ? "login" : "signup")} data-mode>{mode === "signup" ? "로그인" : "계정 만들기"}</button></p>
    </main>
  );
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <p className="err" id={`${id}-err`} role="alert" data-err={id}>{error}</p>}
    </div>
  );
}
const bad = (id: string, e?: string) => (e ? { "aria-invalid": true, "aria-describedby": `${id}-err` } : {});
function Password({ id, value, onChange, show, onShow, error, fresh }: { id: string; value: string; onChange: (v: string) => void; show: boolean; onShow?: () => void; error?: string; fresh?: boolean }) {
  return (
    <span className="pw">
      <input id={id} name={id} className="input" type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={fresh ? "new-password" : "current-password"} {...bad(id, error)} />
      {onShow && <button type="button" className="icon" onClick={onShow} aria-pressed={show} aria-label={show ? "비밀번호 숨기기" : "비밀번호 보기"} data-eye>{show ? <EyeOff aria-hidden /> : <Eye aria-hidden />}</button>}
    </span>
  );
}

function Signup({ nickname, onMade }: { nickname: string; onMade: (me: Me) => Promise<void> }) {
  const [f, setF] = useState<SignupForm>({ nickname, email: "", password: "", confirm: "", agree: false });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const set = <K extends keyof SignupForm>(k: K, v: SignupForm[K]) => {
    setF({ ...f, [k]: v });
    setErrors({ ...errors, [k]: undefined });
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const wrong = checkSignup(f);
    setErrors(wrong);
    setFail(null);
    if (Object.keys(wrong).length) return;
    setBusy(true);
    const r = await api.signup(f);
    if (r.ok) return onMade(r.data.me);
    setBusy(false);
    if (r.errors) setErrors(r.errors);
    else setFail(failText(r));
  };
  return (
    <form className="form-col" onSubmit={submit} noValidate>
      <p className="muted">게스트 기록이 계정에 합쳐지고, 다른 기기에서 이어서 하고, 전체 감독 순위에 오를 수 있어요.</p>
      <Field id="nickname" label={`닉네임 (${NICKNAME_MIN}~${NICKNAME_MAX}자)`} error={errors.nickname}><input id="nickname" name="nickname" className="input" value={f.nickname} onChange={(e) => set("nickname", e.target.value)} autoComplete="nickname" {...bad("nickname", errors.nickname)} /></Field>
      <Field id="email" label="이메일" error={errors.email}><input id="email" name="email" className="input" type="email" inputMode="email" autoCapitalize="none" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" {...bad("email", errors.email)} /></Field>
      <Field id="password" label={`비밀번호 (${PASSWORD_MIN}자 이상)`} error={errors.password}><Password id="password" value={f.password} onChange={(v) => set("password", v)} show={show} onShow={() => setShow(!show)} error={errors.password} fresh /></Field>
      <Field id="confirm" label="비밀번호 확인" error={errors.confirm}><Password id="confirm" value={f.confirm} onChange={(v) => set("confirm", v)} show={show} error={errors.confirm} fresh /></Field>
      <p className="notice">이메일 인증이 없어 비밀번호를 잊으면 계정을 찾을 수 없어요.</p>
      <div className="consent">
        <label><input type="checkbox" name="agree" checked={f.agree} onChange={(e) => set("agree", e.target.checked)} {...bad("agree", errors.agree)} /><b>만 14세 이상이며, 개인정보 수집·이용에 동의해요 (필수)</b></label>
        <dl>
          <div><dt>수집 항목</dt><dd>{CONSENT.items}</dd></div>
          <div><dt>목적</dt><dd>{CONSENT.purpose}</dd></div>
          <div><dt>보관 기간</dt><dd>{CONSENT.period}</dd></div>
        </dl>
        <p className="muted">{CONSENT.refuse} <a href="/privacy" target="_blank">개인정보처리방침</a></p>
        {errors.agree && <p className="err" id="agree-err" role="alert" data-err="agree">{errors.agree}</p>}
      </div>
      {fail && <p className="err" role="alert">{fail}</p>}
      <button className="btn btn-xl" disabled={busy} data-submit>{busy ? "만드는 중" : "계정 만들기"}</button>
    </form>
  );
}

function Login({ onIn }: { onIn: (me: Me) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) return setFail("이메일과 비밀번호를 모두 적어 주세요.");
    setBusy(true);
    setFail(null);
    const r = await api.login(email, password);
    if (r.ok) return onIn(r.data.me);
    setBusy(false);
    setFail(loginFail(r));
  };
  return (
    <form className="form-col" onSubmit={submit} noValidate>
      <Field id="email" label="이메일"><input id="email" name="email" className="input" type="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></Field>
      <Field id="password" label="비밀번호"><Password id="password" value={password} onChange={setPassword} show={show} onShow={() => setShow(!show)} /></Field>
      {fail && <p className="err" role="alert" data-err="login">{fail}</p>}
      <button className="btn btn-xl" disabled={busy} data-submit>{busy ? "확인하는 중" : "로그인"}</button>
    </form>
  );
}
export const loginFail = (r: { status: number; error: string }) =>
  r.error === "wrong" ? "이메일 또는 비밀번호가 맞지 않아요." : r.error === "locked" ? `로그인에 여러 번 실패해서 잠시 막았어요. ${LOGIN_LOCK_MINUTES}분 뒤에 다시 해 주세요.` : failText(r);

function Joined({ me, made, result, onDone }: Done & { onDone: () => void }) {
  const info = result?.info, save = result?.save, t = save && totalsOf(save.matches, save.carry);
  return (
    <main className="splash account" data-joined>
      <h1 className="title-s">{me.nickname} 감독님, {made ? "계정을 만들었어요" : "반가워요"}</h1>
      {!result ? <p className="notice">기록을 아직 합치지 못했어요. 이 기기의 기록은 그대로 있고, 연결되면 자동으로 다시 합쳐요.</p> : (
        <div className="box" data-merged>
          <h2>{info ? "기록을 합쳤어요" : save ? "계정 기록을 불러왔어요" : "아직 저장된 기록이 없어요"}</h2>
          {info && (
            <ul className="merge">
              <li>이 기기의 경기 <b>{info.added}개</b>를 계정에 저장했어요.</li>
              {info.same > 0 && <li>이미 계정에 있던 {info.same}경기는 한 번만 세었어요.</li>}
              {info.fetched > 0 && <li>계정에 있던 경기 <b>{info.fetched}개</b>를 불러왔어요.</li>}
              {info.teams > 0 && <li>해금 팀 <b>{info.teams}개</b>를 계정에 저장했어요.</li>}
              {info.fetched > 0 && save && <li>내 팀은 {info.from === "account" ? "계정" : "이 기기"} 쪽을, 리그는 리그마다 더 앞선 쪽을 이어 가요.</li>}
            </ul>
          )}
          {save && t && <p className="muted">지금 {save.team.name} · {TIERS[save.league.tier]} · 해금 팀 {Object.keys(save.unlocked).length}개<br />누적 {t.games}경기 {t.win}승 {t.draw}무 {t.loss}패</p>}
          {!save && <p className="muted">팀을 고르고 첫 경기를 하면 계정에 저장돼요.</p>}
        </div>
      )}
      <button className="btn btn-xl" onClick={onDone} data-joined-go>{save || !result ? "게임으로" : "팀 고르러 가기"}</button>
    </main>
  );
}
