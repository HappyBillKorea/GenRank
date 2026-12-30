"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { RETENTION_DAYS } from "../../config/account";
import { TIERS } from "../config";
import { careersOf } from "../career";
import { FORMATIONS } from "../engine";
import { leagueName } from "../leagues";
import { cleanNickname, derbyTally, leagueTallies, rivalTallies, totalsOf, type MatchRecord, type Profile, type Tally } from "../records";
import { clearRecords, type Save } from "../save";
import { api, failText, type Account } from "./account";
import { loginFail } from "./Join";
import { artOf } from "./bits";
import { Standings } from "./League";
import { needMore } from "./Ranking";
import { Sheet } from "./Sheet";

const NAME = { win: "승", draw: "무", loss: "패" };
const PAGE = 10, RIVALS = 5;
const day = (t: number) => new Date(t).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
const clock = (t: number) => new Date(t).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const wdl = (t: Tally) => `${t.win}승 ${t.draw}무 ${t.loss}패`;
const pct = (v: number) => `${Math.round(v * 100)}%`;

type Props = { save: Save; profile: Profile; onRename: (s: string) => void; commit: (v: Save) => void; onPlay: () => void; onWipe: (logout: boolean) => void; account: Account; onRanking: () => void; onJoin: (m: "signup" | "login") => void };
export function Records({ save, profile, onRename, commit, onPlay, onWipe, account, onRanking, onJoin }: Props) {
  const [more, setMore] = useState(PAGE);
  const [allRivals, setAllRivals] = useState(false);
  const [reset, setReset] = useState(false);
  const [left, setLeft] = useState(false);
  // 득점 기록에는 이름만 있다. 지금 선수단에서 같은 부문을 찾아 그림을 고르고, 없으면 유소년 그림을 쓴다.
  const catOf = (name: string) => save.cards.concat(save.loans).find((c) => c.label === name)?.cat ?? "youth";
  const t = totalsOf(save.matches, save.carry), derby = derbyTally(save.matches), stars = careersOf(save.matches, save.team.id), rivals = rivalTallies(save.matches);
  return (
    <>
      {left && !account.link && <p className="notice" role="status" data-left>탈퇴했어요. 계정과 서버 기록을 모두 지웠어요. 이 기기의 기록은 게스트로 남아 있어요.</p>}
      {account.link ? <Mine account={account} onRanking={onRanking} /> : <Me profile={profile} onRename={onRename} />}
      {t.games === 0 ? (
        <section className="empty" data-empty>
          <p className="title-s">아직 경기 기록이 없어요</p>
          <p className="muted">경기를 마치면 전적과 득점 선수가 여기에 쌓여요.</p>
          <button className="btn btn-xl" onClick={onPlay}>첫 경기 시작</button>
        </section>
      ) : (
        <section className="board" aria-labelledby="sum-h" data-totals>
          <div className="row"><h2 id="sum-h">누적 전적</h2><span>총 {t.games}경기</span></div>
          <p className="wdl" data-record><span><b>{t.win}</b>승</span> <span><b>{t.draw}</b>무</span> <span><b>{t.loss}</b>패</span></p>
          <span className="share3" aria-hidden>{([["win", t.win], ["draw", t.draw], ["loss", t.loss]] as const).map(([k, n]) => n > 0 && <i key={k} className={k} style={{ flexGrow: n }} />)}</span>
          {save.matches.length > 0 && <p className="streak" data-streak><span>최근</span>{save.matches.slice(0, 8).reverse().map((m) => <i key={m.id} className={m.outcome}>{NAME[m.outcome]}</i>)}</p>}
          <dl className="sums">
            <div><dt>승률</dt><dd>{pct(t.rate)}</dd></div>
            <div><dt>현재 연승</dt><dd>{t.streak}</dd></div>
            <div><dt>최다 연승</dt><dd>{t.best}</dd></div>
            <div><dt>총 득점</dt><dd>{t.us}</dd></div>
            <div><dt>총 실점</dt><dd>{t.them}</dd></div>
          </dl>
          {t.noGoals > 0 && <p className="muted">예전 버전에서 치른 {t.noGoals}경기는 승무패만 남아 있어서 득점·실점, 연승, 아래 목록에는 들어 있지 않아요.</p>}
        </section>
      )}

      <Standings save={save} />
      {!account.link && (
        <section className="invite" data-invite>
          <p>계정을 만들면 이 기록을 다른 기기에서 이어 보고, 전체 감독 순위에 오를 수 있어요.</p>
          <div className="two"><button className="btn" onClick={() => onJoin("signup")} data-signup>계정 만들기</button><button className="btn btn-sub" onClick={() => onJoin("login")}>로그인</button></div>
          <button className="linkbtn" onClick={onRanking} data-open-ranking>전체 감독 순위 보기</button>
        </section>
      )}

      {save.matches.length > 0 && (
        <>
          <section aria-labelledby="star-h" data-stars>
            <h2 id="star-h">{save.team.name} 득점 순위</h2>
            {stars.length === 0 ? <p className="muted">이 팀에서 골을 넣은 선수가 아직 없어요.</p> : (
              <>
              <div className="star">
                {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
                <img src={artOf(catOf(stars[0].name))} alt="" />
                <p><small>1위 골잡이</small><b className="club">{stars[0].name}</b>{stars[0].title && <em className="nick">{stars[0].title}</em>}<small>{stars[0].games}경기에서 득점{stars[0].run >= 2 ? ` · ${stars[0].run}경기 연속` : ""}</small></p>
                <p className="star-goals"><b>{stars[0].goals}</b>골</p>
              </div>
              <ul className="hist">{stars.slice(1, 5).map((c, i) => <li key={c.name}><b className="opp-rank">{i + 2}</b><span className="grow">{c.name}{c.title && <em className="nick">{c.title}</em>}<small>{c.games}경기에서 득점{c.run >= 2 ? ` · ${c.run}경기 연속` : ""}</small></span><b className="wdl-s">{c.goals}골</b></li>)}</ul>
              </>
            )}
          </section>
          <section aria-labelledby="byl-h" data-by-league>
            <h2 id="byl-h">리그별 내 전적</h2>
            <ul className="hist">{leagueTallies(save.matches).map((l) => <li key={l.key}><span className="grow">{leagueName(l.key)}<small>{l.games}경기 · 승률 {pct(l.win / l.games)}</small></span><b className="wdl-s">{wdl(l)}</b></li>)}</ul>
          </section>
          <section aria-labelledby="derby-h" data-derby-record>
            <div className="row"><h2 id="derby-h">더비 전적</h2>{derby.games > 0 && <b className="nums">{wdl(derby)}</b>}</div>
            {derby.games === 0 ? <p className="muted">아직 더비 경기가 없어요. 같은 카테고리 팀과 만나면 더비예요.</p> : <p className="muted">더비 {derby.games}경기, 승률 {pct(derby.win / derby.games)}</p>}
          </section>
          <section aria-labelledby="rival-h" data-rivals>
            <h2 id="rival-h">상대 팀별 전적</h2>
            <ul className="hist">
              {(allRivals ? rivals : rivals.slice(0, RIVALS)).map((r) => (
                <li key={r.name}><span className="grow">{r.name}<small>{r.games}경기 · 득점 {r.us} 실점 {r.them}</small></span><b className="wdl-s">{wdl(r)}</b></li>
              ))}
            </ul>
            {rivals.length > RIVALS && <button className="linkbtn" onClick={() => setAllRivals(!allRivals)}>{allRivals ? "접기" : `${rivals.length}팀 모두 보기`}</button>}
          </section>
          <section aria-labelledby="recent-h" data-recent>
            <h2 id="recent-h">최근 경기</h2>
            <div className="hist">{save.matches.slice(0, more).map((m) => <Game key={m.id} m={m} />)}</div>
            {save.matches.length > more && <button className="linkbtn" onClick={() => setMore(more + PAGE)}>이전 경기 더 보기</button>}
          </section>
        </>
      )}

      <section className="keep">
        <p className="muted">{account.link ? "기록은 이 기기와 계정에 함께 저장돼요." : "모든 기록은 이 기기의 브라우저에만 저장돼요. 브라우저 데이터를 지우면 함께 사라져요."}</p>
        <button className="linkbtn" onClick={() => setReset(true)} data-reset>기록 초기화</button>
        {account.link && <Leave account={account} onGone={() => onWipe(true)} onLeft={() => { setLeft(true); window.scrollTo(0, 0); }} />}
        <a className="linkbtn" href="/privacy">개인정보처리방침</a>
      </section>
      {reset && <Reset save={save} games={t.games} linked={!!account.link} onClose={() => setReset(false)} onGo={async (all) => {
        const { link } = account;
        if (link) {
          // 계정 기록을 먼저 지운다. 서버에서 실패하면 이 기기의 기록도 그대로 둔다.
          const r = await api.reset(all);
          if (!r.ok) return r.status === 401 ? "로그인이 끝났어요. 다시 로그인한 뒤 해 주세요." : failText(r);
          account.keep({ ...link, rev: r.data.rev, dirty: false, upto: 0 });
        }
        if (all) onWipe(false);
        else {
          commit(clearRecords(save));
          setReset(false);
          window.scrollTo(0, 0);
        }
        return null;
      }} />}
    </>
  );
}

function Me({ profile, onRename }: { profile: Profile; onRename: (s: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft != null)
    return (
      <form className="me" onSubmit={(e) => { e.preventDefault(); onRename(draft.trim()); setDraft(null); }}>
        <input className="input" autoFocus value={draft} onChange={(e) => setDraft(cleanNickname(e.target.value))} placeholder="닉네임 (선택, 12자까지)" aria-label="닉네임" autoComplete="off" />
        <button className="btn">저장</button>
      </form>
    );
  return (
    <div className="me">
      <p className="grow"><b className="club" data-nickname>{profile.nickname || "이름 없는"} 감독</b><span className="muted">{day(profile.since)}부터</span></p>
      <button className="linkbtn" onClick={() => setDraft(profile.nickname)}>{profile.nickname ? "닉네임 바꾸기" : "닉네임 정하기"}</button>
    </div>
  );
}

/** 로그인한 감독: 닉네임, 저장 상태, 전체 순위 */
function Mine({ account, onRanking }: { account: Account; onRanking: () => void }) {
  const { link, rank, state } = account;
  return (
    <section className="box mine-box" data-mine>
      <p><b className="club" data-nickname>{link!.nickname} 감독</b></p>
      <p className="muted" data-sync={state === "ok" && link!.dirty ? "saving" : state}>{state === "waiting" ? "아직 계정에 저장하지 못했어요. 연결되면 자동으로 저장해요." : state === "expired" ? "로그인이 끝나서 이 기기에만 저장하고 있어요." : link!.dirty ? "계정에 저장하는 중이에요." : "계정에 저장됐어요."}</p>
      <button className="btn btn-sub" onClick={onRanking} data-open-ranking>{rank?.rank ? `전체 감독 중 ${rank.rank}위` : rank ? `전체 감독 순위: ${needMore(rank)}` : "전체 감독 순위"}</button>
    </section>
  );
}

/** 로그아웃과 회원 탈퇴 */
function Leave({ account, onGone, onLeft }: { account: Account; onGone: () => void; onLeft: () => void }) {
  const [open, setOpen] = useState<"logout" | "withdraw" | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const [force, setForce] = useState(false);
  const close = () => {
    setOpen(null);
    setFail(null);
    setForce(false);
    setPassword("");
  };
  const logout = async () => {
    setBusy(true);
    // 아직 올리지 못한 기록이 있으면 먼저 올린다.
    if (!force && account.link?.dirty && !(await account.run())) {
      setBusy(false);
      setForce(true);
      return setFail("아직 계정에 저장하지 못한 기록이 있어요. 지금 로그아웃하면 그 기록은 사라져요.");
    }
    const r = await api.logout();
    setBusy(false);
    if (!r.ok) return setFail(failText(r));
    onGone();
  };
  const withdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const r = await api.withdraw(password);
    setBusy(false);
    if (!r.ok) return setFail(r.status === 401 ? "로그인이 끝났어요. 다시 로그인한 뒤 해 주세요." : r.error === "wrong" ? "비밀번호가 맞지 않아요." : loginFail(r));
    onLeft();
    account.keep(null);
  };
  return (
    <>
      <div className="row leave"><button className="linkbtn" onClick={() => setOpen("logout")} data-logout>로그아웃</button><button className="linkbtn" onClick={() => setOpen("withdraw")} data-withdraw>회원 탈퇴</button></div>
      {open === "logout" && (
        <Sheet title="로그아웃" onClose={close}>
          <p>계정의 기록은 서버에 남고, 이 기기에서는 지워져요. 다시 로그인하면 이어서 할 수 있어요.</p>
          {fail && <p className="err" role="alert">{fail}</p>}
          <div className="two"><button className="btn btn-sub" onClick={close}>취소</button><button className={`btn ${force ? "btn-danger" : ""}`} disabled={busy} onClick={logout} data-logout-go>{force ? "그래도 로그아웃" : "로그아웃"}</button></div>
        </Sheet>
      )}
      {open === "withdraw" && (
        <Sheet title="회원 탈퇴" onClose={close}>
          <form className="form-col" onSubmit={withdraw}>
            <div className="box danger" data-withdraw-scope>
              <h3>서버에서 바로 지워지는 것</h3>
              <ul>{["닉네임, 이메일, 비밀번호", "누적 전적과 경기 히스토리", "해금 팀과 내 팀 구성", "리그 등급과 순위", "전체 감독 순위의 내 줄"].map((x) => <li key={x}>{x}</li>)}</ul>
              <h3>남는 것</h3>
              <ul className="muted"><li>이 기기에 저장된 게임 기록 (게스트로 계속할 수 있어요)</li></ul>
            </div>
            <p className="muted">지운 계정과 서버 기록은 되돌릴 수 없어요. 탈퇴하지 않아도 {RETENTION_DAYS}일 동안 접속하지 않으면 자동으로 지워져요.</p>
            <div className="fld"><label htmlFor="bye">비밀번호를 한 번 더 적어 주세요</label><input id="bye" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            {fail && <p className="err" role="alert">{fail}</p>}
            <div className="two"><button type="button" className="btn btn-sub" onClick={close}>취소</button><button className="btn btn-danger" disabled={busy || !password} data-withdraw-go>탈퇴하고 지우기</button></div>
          </form>
        </Sheet>
      )}
    </>
  );
}

/** 최근 경기 한 줄. 누르면 득점 선수와 감독 평점이 펼쳐진다. */
function Game({ m }: { m: MatchRecord }) {
  const goals = (us: boolean) => m.scorers?.filter((s) => s.us === us).map((s) => `${s.name} ${s.minute}분`).join(", ") || "없음";
  return (
    <details className="game" data-game={m.id}>
      <summary>
        <span className={`pill ${m.outcome}`}>{NAME[m.outcome]}</span>
        <span className="grow">{m.rival.name}<small>{clock(m.at)} · {leagueName(m.league)}{m.derby ? " · 더비" : ""}</small></span>
        <b className="nums">{m.us} : {m.them}</b>
        <ChevronDown size={18} aria-hidden />
      </summary>
      <dl className="game-more">
        <div><dt>감독 평점</dt><dd><b>{m.rating.toFixed(1)}</b></dd></div>
        <div><dt>맡은 팀</dt><dd>{m.mine.name}</dd></div>
        <div><dt>리그</dt><dd>{leagueName(m.league)} · {TIERS[m.tier] ?? ""}</dd></div>
        {m.derby && <div><dt>더비</dt><dd>{m.derby} 더비</dd></div>}
        {m.scorers && <div><dt>우리 득점</dt><dd>{goals(true)}</dd></div>}
        {m.scorers && <div><dt>상대 득점</dt><dd>{goals(false)}</dd></div>}
        {m.formations && <div><dt>포메이션</dt><dd>{m.formations.map((f) => FORMATIONS[f].name).join(" → ")}</dd></div>}
        {m.subs != null && <div><dt>교체</dt><dd>{m.subs}회</dd></div>}
      </dl>
      {!m.scorers && <p className="muted">예전 버전에서 치른 경기라 득점 선수, 포메이션, 교체 기록은 남아 있지 않아요.</p>}
    </details>
  );
}

/** 초기화: 범위를 고르고 → 지워지는 것과 남는 것을 확인한 뒤 지운다. */
function Reset({ save, games, linked, onClose, onGo }: { save: Save; games: number; linked: boolean; onClose: () => void; onGo: (all: boolean) => Promise<string | null> }) {
  const [fail, setFail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const e = await onGo(scope === "all");
    if (e) {
      setFail(e);
      setBusy(false);
    }
  };
  const [scope, setScope] = useState<"records" | "all">("records");
  const [sure, setSure] = useState(false);
  const all = scope === "all";
  const teams = `해금한 팀 ${Object.keys(save.unlocked).length}개`;
  const league = "모든 리그의 등급과 이번 시즌 순위";
  const gone = all ? [`경기 기록 ${games}경기와 전적`, `내 팀(${save.team.name})`, teams, "임대 선수", `코인 ${save.coins}`, league, "닉네임과 시작일"] : [`경기 기록 ${games}경기`, "승무패, 연승, 득점·실점", "더비와 상대 팀별 전적"];
  const kept = [`내 팀(${save.team.name})`, teams, "임대 선수", `코인 ${save.coins}`, league, "닉네임과 시작일"];
  return (
    <Sheet title={sure ? "정말 지울까요?" : "기록 초기화"} onClose={onClose}>
      {!sure && (
        <div className="scopes" role="radiogroup" aria-label="지울 범위">
          <button role="radio" aria-checked={!all} onClick={() => setScope("records")}><b>경기 기록만 지우기</b><span>내 팀과 해금한 팀은 남아요</span></button>
          <button role="radio" aria-checked={all} onClick={() => setScope("all")}><b>처음부터 다시 시작</b><span>내 팀과 해금한 팀까지 모두 지워요</span></button>
        </div>
      )}
      <div className="box danger" data-scope={scope}>
        <h3>지워지는 것</h3>
        <ul>{gone.map((x) => <li key={x}>{x}</li>)}</ul>
        {!all && <><h3>남는 것</h3><ul className="muted">{kept.map((x) => <li key={x}>{x}</li>)}</ul></>}
      </div>
      <p className="muted">{linked ? "이 기기와 계정의 기록이 함께 지워져요. 계정은 남아요. " : ""}지운 기록은 되돌릴 수 없어요.</p>
      {fail && <p className="err" role="alert">{fail}</p>}
      <div className="two">
        <button className="btn btn-sub" onClick={sure ? () => setSure(false) : onClose}>{sure ? "뒤로" : "취소"}</button>
        {sure ? <button className="btn btn-danger" disabled={busy} onClick={go} data-reset-go>{all ? "모두 지우기" : "기록 지우기"}</button> : <button className="btn" onClick={() => setSure(true)} data-reset-next>다음</button>}
      </div>
    </Sheet>
  );
}
