"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { ArrowRightLeft, ChevronUp, FastForward } from "lucide-react";
import type { Choice } from "../clutch";
import { CLUTCH_SECONDS, COOLDOWN_SECONDS } from "../config";
import { FORMATIONS, minuteOf, oddsOf, substitute, type Formation, type Match, type MatchEvent, type Player } from "../engine";
import { eul, ga } from "../ko";
import { MatchRunner, type Act } from "../runner";
import { statsOf, type Snapshot } from "../stats";
import { artOf, Face, weekText } from "./bits";
import { Field } from "./Field";
import { preload } from "./preload";
import { Sheet } from "./Sheet";

/** T 는 휘슬이 울릴 때 저장하고 돌려받는 결과다(리그 경기와 오늘의 경기가 다르다). */
type Props<T> = { initial: Match; derby: string | null; tag: string; snap: Snapshot; onWhistle: (m: Match, log: Act[]) => T; onResult: (r: T) => void; /** 포메이션을 고를 때마다 부른다(저장용) */ onFormation?: (f: Formation) => void };

const SPEED_KEY = "rankmon.speed";
const readSpeed = (): 1 | 2 => { try { return localStorage.getItem(SPEED_KEY) === "2" ? 2 : 1; } catch { return 1; } };
const writeSpeed = (v: 1 | 2) => { try { localStorage.setItem(SPEED_KEY, String(v)); } catch { /* 저장이 막힌 브라우저 */ } };

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const signed = (v: number) => `${v < 0 ? "-" : "+"}${(Math.abs(v) * 100).toFixed(1)}`;

/** 한 줄 중계 */
function say(e: MatchEvent): string {
  if (e.kind === "sub") return `교체: ${ga(e.who)} ${e.other} 대신 들어옵니다`;
  if (e.kind === "formation") return `${e.who}으로 바꿉니다`;
  const k = Math.floor(e.t * 7) % 3, keeper = e.other?.startsWith("골키퍼") ? e.other : `골키퍼 ${e.other}`;
  if (e.kind === "goal") return [`골! ${ga(e.who)} 골망을 흔듭니다`, `골! ${e.who}의 왼발 슛`, `골! 빈틈을 놓치지 않은 ${e.who}`][k];
  if (e.kind === "save") return [`${e.who}의 슛, ${keeper} 선방`, `${keeper}, 몸을 날려 막습니다`, `${ga(e.who)} 때렸지만 막혔습니다`][k];
  return [`${e.who}의 슛, 골대를 벗어납니다`, `${ga(e.who)} 돌파했지만 높았습니다`, `${e.who}, 골대를 맞힙니다`][k];
}

/** 경기 소개에 나올 간판 선수 그림. 두 팀이 같은 그림이면 상대는 다른 선수를 내세운다. */
export function facesOf(home: Match["home"], away: Match["home"]): [string, string] {
  const arts = (t: Match["home"]) => [...t.field].sort((a, b) => statsOf(b.card).base - statsOf(a.card).base).map((p) => artOf(p.card.cat)), [us, them] = [arts(home), arts(away)];
  return [us[0], them.find((x) => x !== us[0]) ?? them[0]];
}

/** 간판 선수 그림을 기다리는 시간. 넘기면 소개 없이 바로 경기한다. */
const INTRO_WAIT = 2500;

/** 경기 소개 그림이 준비된 뒤에 경기를 연다. 그동안 시계는 흐르지 않고, 빈 화면 대신 경기장과 두 팀 이름을 보여 준다. */
export function MatchView<T>(p: Props<T>) {
  const [faces] = useState(() => facesOf(p.initial.home, p.initial.away));
  const [intro, setIntro] = useState<"wait" | "show" | "skip">("wait");
  useEffect(() => {
    let alive = true;
    const end = (ok: boolean) => { if (alive) setIntro((v) => (v === "wait" ? (ok ? "show" : "skip") : v)); };
    const id = setTimeout(() => end(false), INTRO_WAIT);
    void preload(faces).then(end);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [faces]);
  if (intro !== "wait") return <Play {...p} faces={intro === "show" ? faces : null} />;
  const { home, away } = p.initial;
  return (
    <main className="match" data-waiting-match>
      <header className="score">
        <span className="tname">{home.name}<small>{FORMATIONS[home.formation].name}</small></span>
        <span className="nums"><b>0</b><i>:</i><b>0</b></span>
        <span className="tname">{away.name}<small>{FORMATIONS[away.formation].name}</small></span>
        <span className="clock">0분 · {p.tag}</span>
      </header>
      <div className="pitch-match entrance" role="status"><p>선수들이 입장하고 있어요</p></div>
    </main>
  );
}

function Play<T>({ initial, derby, tag, snap, onWhistle, onResult, onFormation, faces }: Props<T> & { faces: [string, string] | null }) {
  // 경기 상태는 진행기가 갖고 있고, 바뀔 때만 다시 그린다.
  const [run] = useState(() => { const r = new MatchRunner(initial); r.setSpeed(readSpeed()); return r; });
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [speed, setSpeed] = useState(run.speed);
  const [sheet, setSheet] = useState<"sub" | "feed" | null>(null);
  const result = useRef<{ r: T } | null>(null);
  const { m, t, over, note, clutch } = run;
  useEffect(() => run.setAway(sheet != null), [run, sheet]);
  // 승부처에서 고르면 그 선수를 크게 비춘다.
  const [cut, setCut] = useState<{ at: number; cat: string; name: string } | null>(null);
  const pick = (c: Choice) => {
    const star = m.home.field.find((p) => p.card.id === c.only) ?? [...m.home.field].filter((p) => p.role !== "GK").sort((a, b) => statsOf(b.card).atk - statsOf(a.card).atk)[0];
    setCut({ at: run.t, cat: star.card.cat, name: c.name });
    run.pick(c);
    redraw();
  };

  // 마지막 연출까지 끝나 휘슬이 울리면 곧바로 기록한다.
  const whistle = () => (result.current ??= { r: onWhistle(run.m, run.log) }).r;
  const latest = useRef(whistle);
  useEffect(() => { latest.current = whistle; });
  useEffect(() => { if (over) latest.current(); }, [over]);

  const toggle = () => {
    const next = speed === 1 ? 2 : 1;
    run.setSpeed(next);
    setSpeed(next);
    writeSpeed(next);
  };
  const skip = () => {
    if (!run.over) run.finish();
    onResult(whistle());
  };

  const odds = oddsOf(m);
  const line = run.feed.at(-1) ?? null;
  const live = line && t - line.at < 1.6 ? line.e : null;
  const cool = Math.max(0, Math.ceil(COOLDOWN_SECONDS - (t - m.lastFormationAt)));
  const booked = run.orders.map((o) => (o.kind === "formation" ? `${FORMATIONS[o.f].name} 전환` : `${o.label} 투입`));
  const wanted = run.orders.find((o) => o.kind === "formation");
  const subs = run.orders.filter((o) => o.kind === "sub");
  const subsLeft = m.home.subsLeft - subs.length;
  const closed = over || run.closing;

  return (
    <main className="match" data-t={t.toFixed(2)} data-over={over || undefined}>
      <header className="score">
        <span className="tname">{m.home.name}<small>{FORMATIONS[run.lineup.home.formation].name}</small></span>
        <span className="nums"><b data-us>{run.score.home}</b><i>:</i><b data-them>{run.score.away}</b></span>
        <span className="tname">{m.away.name}<small>{FORMATIONS[run.lineup.away.formation].name}</small></span>
        <span className="clock"><span data-clock>{over ? "경기 종료" : closed ? "90분, 마지막 장면" : `${minuteOf(t)}분`}</span> · {tag}{derby && <em className="derby" data-derby>{derby} 더비</em>}</span>
      </header>

      <div className="pitch-match">
        <Field runner={run} onChange={redraw} />
        {live?.kind === "goal" && (
          <div className={`goaltext ${live.side}`} key={live.t} data-banner>
            {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
            <img src={artOf(live.id.split(":")[0])} alt="" /><div><b>골!</b><span>{run.score.home} : {run.score.away}</span><small>{live.who}</small></div>
          </div>
        )}
        {!live && cut && t - cut.at < 0.8 && (
          <div className="cutin" key={cut.at} data-cutin data-banner>
            {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
            <img src={artOf(cut.cat)} alt="" /><b>{cut.name}</b>
          </div>
        )}
        {faces && t < 1.5 && !over && (
          <div className="kickoff" data-intro>
            {([m.home, m.away] as const).map((x, i) => (
              <div key={i} className={i ? "away" : "home"}>
                {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
                <img src={faces[i]} alt="" decoding="sync" /><b>{x.name}</b>
              </div>
            ))}
            <i>VS</i>
          </div>
        )}
        {(live?.kind === "save" || live?.kind === "miss") && <div className={`callout ${live.side}`} key={live.t} data-banner>{live.kind === "save" ? "선방!" : "빗나감"}</div>}
        {over && <div className="callout final" data-banner>경기 종료</div>}
      </div>

      <button className="say" onClick={() => setSheet("feed")} aria-label="지난 중계 보기" data-say>
        <span className={`dot ${line?.e.side ?? ""}`} aria-hidden />
        <span className="say-line" aria-live="polite"><b>{line ? minuteOf(line.e.t) : 0}분</b> {line ? say(line.e) : derby ? `${derby} 더비, 경기 시작합니다` : "경기 시작합니다"}</span>
        <ChevronUp size={18} aria-hidden />
      </button>

      <div className="controls">
        {clutch && (
          <div className="clutch" role="group" aria-label={clutch.title} data-clutch>
            <p className="row"><b>{clutch.title}</b><span>지금 득점 확률 {Math.round(clutch.now * 100)}%</span></p>
            <span className="fuse" aria-hidden><i style={{ transform: `scaleX(${Math.max(0, clutch.left / CLUTCH_SECONDS)})` }} /></span>
            <div className="two">
              {clutch.choices.map((c) => (
                <button key={c.name} onClick={() => pick(c)} data-choice={Math.round(c.p * 100)}><b>{c.name}</b><span className="p">{Math.round(c.p * 100)}%</span><small>{c.why}</small><small className="cost">{c.cost}</small></button>
              ))}
            </div>
            <p className="tiny">고르지 않으면 평소대로 공격해요</p>
          </div>
        )}
        {booked.length > 0 ? (
          <div className="note booked" role="status" data-booked><b>{subs.length ? "교체" : "포메이션"} 예약됨</b><span>{booked.join(", ")} · 이 장면이 끝나면 적용해요</span></div>
        ) : note ? (
          <div className="note" role="status" data-note key={note.at}><b>{note.title}</b><span>{note.text}</span></div>
        ) : (
          <div className="odds2" data-odds><span>득점 확률 <b>{pct(odds.score)}</b></span><span>실점 확률 <b>{pct(odds.concede)}</b></span><span>공격권 <b>{Math.round(odds.share * 100)}%</b></span></div>
        )}
        <div className="seg seg-xl" role="group" aria-label="포메이션 변경">
          {(Object.keys(FORMATIONS) as Formation[]).map((f) => {
            const on = m.home.formation === f, soon = wanted?.kind === "formation" && wanted.f === f;
            return (
              <button key={f} aria-pressed={on} disabled={closed || (cool > 0 && !on)} onClick={() => { if (on) return; run.order({ kind: "formation", f }); onFormation?.(f); }} data-f={f} data-soon={soon || undefined}>
                {FORMATIONS[f].name}<small>{soon ? "예약됨" : cool > 0 && !on && !closed ? `${cool}초 뒤` : FORMATIONS[f].shape}</small>
              </button>
            );
          })}
        </div>
        {over ? (
          <button className="btn btn-xl" onClick={skip} data-finish>결과 보기</button>
        ) : (
          <div className="acts">
            <button className="btn btn-xl" disabled={closed || subsLeft <= 0 || m.home.bench.length === 0} onClick={() => setSheet("sub")} data-sub><ArrowRightLeft size={20} aria-hidden /> 교체 {subsLeft}회</button>
            <button className="btn btn-sub" onClick={toggle} aria-pressed={speed === 2} aria-label={`배속 ${speed}배`} data-speed={speed}>{speed}배속</button>
            <button className="btn btn-sub" onClick={skip} data-skip><FastForward size={18} aria-hidden /> 결과 바로보기</button>
          </div>
        )}
        <p className="tiny">출처: GenRank.com · {weekText(snap.week)} · 브랜드와 무관한 비공식 게임</p>
      </div>

      {sheet === "sub" && !closed && (
        <SubSheet m={m} t={t} taken={subs.flatMap((o) => (o.kind === "sub" ? [o.out, o.inn] : []))} onClose={() => setSheet(null)} onSub={(out, inn, label) => { run.order({ kind: "sub", out, inn, label }); setSheet(null); }} />
      )}
      {sheet === "feed" && (
        <Sheet title="지난 중계" onClose={() => setSheet(null)}>
          {run.feed.length === 0 ? <p className="muted">아직 중계가 없어요.</p> : (
            <ol className="feed" data-feed>
              {[...run.feed].reverse().map(({ e }) => (
                <li key={`${e.t}${e.kind}${e.id}${e.side}`}>
                  <span className={`dot ${e.side}`} aria-hidden /><b className="nums">{minuteOf(e.t)}분</b>
                  <span>{m[e.side].name}, {say(e)}{e.parts && <small data-parts>득점 확률 {pct(e.p!)} = 공격·수비 {pct(e.parts.base)}, 찬스 {signed(e.parts.chance)}{e.parts.special > 0 && `, 특성 ${signed(e.parts.special)}`}{e.parts.plan > 0 && `, 약점 공략 ${signed(e.parts.plan)}`}{e.parts.choice > 0 && `, 승부처 ${signed(e.parts.choice)}`}</small>}</span>
                </li>
              ))}
            </ol>
          )}
        </Sheet>
      )}
    </main>
  );
}

function Sta({ v }: { v: number }) {
  return <span className={`sta ${v < 45 ? "low" : ""}`} aria-label={`체력 ${Math.round(v)}`}><i style={{ width: `${v}%` }} /></span>;
}

function SubSheet({ m, t, taken, onClose, onSub }: { m: Match; t: number; taken: string[]; onClose: () => void; onSub: (out: string, inn: string, label: string) => void }) {
  const field = m.home.field.filter((p) => !taken.includes(p.card.id));
  const [out, setOut] = useState<string>(() => [...field].filter((p) => p.role !== "GK").sort((a, b) => a.sta - b.sta)[0].card.id);
  const [inn, setInn] = useState<string | null>(null);
  const outP = field.find((p) => p.card.id === out);
  const isGk = outP?.role === "GK";
  const bench = m.home.bench.filter((b) => !taken.includes(b.card.id) && (statsOf(b.card).pos === "GK") === isGk);
  const chosen = bench.find((b) => b.card.id === inn) ?? null;
  const pre = chosen ? substitute(m, out, chosen.card.id, t) : null;
  return (
    <Sheet title="선수 교체" onClose={onClose}>
      <h3>나올 선수</h3>
      <div className="subs">
        {field.map((p) => <Pick key={p.card.id} p={p} on={out === p.card.id} onClick={() => setOut(p.card.id)} />)}
      </div>
      <h3>들어갈 선수</h3>
      {bench.length === 0 ? <p className="muted">벤치에 {isGk ? "골키퍼가" : "필드 선수가"} 없어요.</p> : (
        <div className="subs" data-bench>{bench.map((b) => <Pick key={b.card.id} p={b} on={chosen === b} onClick={() => setInn(b.card.id)} />)}</div>
      )}
      <p className="preview">{pre && outP ? <>득점 {pct(pre.before.score)} → <b>{pct(pre.after.score)}</b> · 실점 {pct(pre.before.concede)} → <b>{pct(pre.after.concede)}</b></> : "들어갈 선수를 고르면 확률 변화를 보여 드려요."}</p>
      <button className="btn btn-xl" disabled={!pre} onClick={() => chosen && onSub(out, chosen.card.id, chosen.card.label)} data-confirm>{chosen ? `${eul(chosen.card.label)} 투입` : "들어갈 선수를 고르세요"}</button>
    </Sheet>
  );
}
function Pick({ p, on, onClick }: { p: { card: Player["card"]; sta: number }; on: boolean; onClick: () => void }) {
  const s = statsOf(p.card);
  return (
    <button className="pick" aria-pressed={on} onClick={onClick}>
      <span className={`disc r-${s.rarity}`}><Face cat={p.card.cat} /><b>{s.base}</b></span>
      <span className="tok-name">{p.card.label}</span>
      <Sta v={p.sta} />
      <small>{p.card.youth ? "유소년 " : ""}체력 {Math.round(p.sta)}</small>
    </button>
  );
}
