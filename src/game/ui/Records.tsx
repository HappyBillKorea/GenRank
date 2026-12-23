"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { DEMOTE_AT, PROMOTE_AT, TIERS } from "../config";
import { FORMATIONS } from "../engine";
import { cleanNickname, derbyTally, rivalTallies, totalsOf, type MatchRecord, type Profile, type Tally } from "../records";
import { clearRecords, type Save } from "../save";
import { Sheet } from "./Sheet";

const NAME = { win: "승", draw: "무", loss: "패" };
const PAGE = 10, RIVALS = 5;
const day = (t: number) => new Date(t).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
const clock = (t: number) => new Date(t).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const wdl = (t: Tally) => `${t.win}승 ${t.draw}무 ${t.loss}패`;
const pct = (v: number) => `${Math.round(v * 100)}%`;

type Props = { save: Save; profile: Profile; onRename: (s: string) => void; commit: (v: Save) => void; onPlay: () => void; onWipe: () => void };
export function Records({ save, profile, onRename, commit, onPlay, onWipe }: Props) {
  const { tier, up, down } = save.league;
  const [more, setMore] = useState(PAGE);
  const [allRivals, setAllRivals] = useState(false);
  const [reset, setReset] = useState(false);
  const t = totalsOf(save.matches, save.carry), derby = derbyTally(save.matches), rivals = rivalTallies(save.matches);
  return (
    <>
      <Me profile={profile} onRename={onRename} />
      {t.games === 0 ? (
        <section className="box empty" data-empty>
          <p className="title-s">아직 경기 기록이 없어요</p>
          <p className="muted">경기를 마치면 전적과 득점 선수가 여기에 쌓여요.</p>
          <button className="btn btn-xl" onClick={onPlay}>첫 경기 시작</button>
        </section>
      ) : (
        <section className="box" aria-labelledby="sum-h" data-totals>
          <div className="row"><h2 id="sum-h">누적 전적</h2><span className="muted">총 {t.games}경기</span></div>
          <p className="wdl" data-record><b>{t.win}</b>승 <b>{t.draw}</b>무 <b>{t.loss}</b>패</p>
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

      <section className="box league" aria-labelledby="lg-h">
        <h2 id="lg-h" className="title-s">{TIERS[tier]}</h2>
        <ol className="ladder">{TIERS.map((x, i) => <li key={x} className={i === tier ? "on" : i < tier ? "past" : ""}>{x}</li>)}</ol>
        <Points name="승격 포인트" v={up} max={PROMOTE_AT} note={tier === TIERS.length - 1 ? "가장 높은 리그예요" : `다 차면 ${TIERS[tier + 1]}로 승격`} />
        <Points name="강등 포인트" v={down} max={DEMOTE_AT} bad note={tier === 0 ? "가장 낮은 리그라 강등은 없어요" : `다 차면 ${TIERS[tier - 1]}로 강등`} />
        <p className="muted">이기면 승격 +3, 비기면 승격 +1, 지면 강등 +1이에요.</p>
      </section>

      {save.matches.length > 0 && (
        <>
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
        <p className="muted">모든 기록은 이 기기의 브라우저에만 저장돼요. 브라우저 데이터를 지우면 함께 사라져요.</p>
        <button className="linkbtn" onClick={() => setReset(true)} data-reset>기록 초기화</button>
      </section>
      {reset && <Reset save={save} games={t.games} onClose={() => setReset(false)} onRecords={() => { commit(clearRecords(save)); setReset(false); window.scrollTo(0, 0); }} onAll={onWipe} />}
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

/** 최근 경기 한 줄. 누르면 득점 선수와 감독 평점이 펼쳐진다. */
function Game({ m }: { m: MatchRecord }) {
  const goals = (us: boolean) => m.scorers?.filter((s) => s.us === us).map((s) => `${s.name} ${s.minute}분`).join(", ") || "없음";
  return (
    <details className="game" data-game={m.id}>
      <summary>
        <span className={`pill ${m.outcome}`}>{NAME[m.outcome]}</span>
        <span className="grow">{m.rival.name}<small>{clock(m.at)} · {TIERS[m.tier] ?? "리그"}{m.derby ? " · 더비" : ""}</small></span>
        <b className="nums">{m.us} : {m.them}</b>
        <ChevronDown size={18} aria-hidden />
      </summary>
      <dl className="game-more">
        <div><dt>감독 평점</dt><dd><b>{m.rating.toFixed(1)}</b></dd></div>
        <div><dt>맡은 팀</dt><dd>{m.mine.name}</dd></div>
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
function Reset({ save, games, onClose, onRecords, onAll }: { save: Save; games: number; onClose: () => void; onRecords: () => void; onAll: () => void }) {
  const [scope, setScope] = useState<"records" | "all">("records");
  const [sure, setSure] = useState(false);
  const all = scope === "all";
  const teams = `해금한 팀 ${Object.keys(save.unlocked).length}개`;
  const league = `리그 등급(${TIERS[save.league.tier]})`;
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
      <p className="muted">지운 기록은 되돌릴 수 없어요.</p>
      <div className="two">
        <button className="btn btn-sub" onClick={sure ? () => setSure(false) : onClose}>{sure ? "뒤로" : "취소"}</button>
        {sure ? <button className="btn btn-danger" onClick={all ? onAll : onRecords} data-reset-go>{all ? "모두 지우기" : "기록 지우기"}</button> : <button className="btn" onClick={() => setSure(true)} data-reset-next>다음</button>}
      </div>
    </Sheet>
  );
}

function Points({ name, v, max, note, bad }: { name: string; v: number; max: number; note: string; bad?: boolean }) {
  return (
    <div className="points">
      <div className="row"><b>{name}</b><span>{v} / {max}</span></div>
      <div className={`bar ${bad ? "bad" : ""}`} role="progressbar" aria-label={name} aria-valuenow={v} aria-valuemax={max}><i style={{ width: `${(v / max) * 100}%` }} /></div>
      <small className="muted">{note}</small>
    </div>
  );
}
