"use client";

import { useEffect, useReducer, useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { TIERS } from "../config";
import { attack, changeFormation, COOLDOWN_SECONDS, FORMATIONS, MATCH_SECONDS, minuteOf, oddsOf, substitute, type Formation, type Intervention, type Match, type MatchEvent, type Player, type Side } from "../engine";
import { ga, eul } from "../ko";
import { statsOf, type Snapshot } from "../stats";
import { CatIcon, nick, spots, weekText } from "./bits";
import { Sheet } from "./Sheet";

type Note = { title: string; before: Intervention["before"]; after: Intervention["after"]; at: number };
type State = { m: Match; t: number; note: Note | null };
type Action = { type: "tick"; dt: number } | { type: "formation"; f: Formation } | { type: "sub"; out: string; inn: string };

const word = (a: number, b: number) => (Math.abs(b - a) < 0.0005 ? "유지" : b > a ? "상승" : "하락");
/** 개입으로 좋아진 쪽을 먼저 알린다. 좋아진 것이 없으면 득점 확률의 변화를 그대로 알린다. */
const headline = ({ before: b, after: a }: Intervention) => (a.score <= b.score && a.concede < b.concede - 0.0005 ? "실점 확률 하락" : `득점 확률 ${word(b.score, a.score)}`);
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

function reduce(s: State, a: Action): State {
  if (a.type === "tick") {
    const t = Math.min(MATCH_SECONDS, s.t + a.dt);
    let m = s.m;
    while (m.schedule.length && m.schedule[0] <= t) {
      const [at, ...schedule] = m.schedule;
      m = { ...attack(m, at), schedule };
    }
    return { m, t, note: s.note && t - s.note.at > 4.5 ? null : s.note };
  }
  if (s.t >= MATCH_SECONDS) return s;
  const r = a.type === "formation" ? changeFormation(s.m, a.f, s.t) : substitute(s.m, a.out, a.inn, s.t);
  if (!r) return s;
  const what = a.type === "formation" ? `${FORMATIONS[a.f].name} 전환` : `${nick(r.match.events.at(-1)!.who)} 투입`;
  return { ...s, m: r.match, note: { title: `${what} — ${headline(r)}`, before: r.before, after: r.after, at: s.t } };
}

function say(e: MatchEvent, m: Match): string {
  const who = nick(e.who);
  if (e.kind === "sub") return `${m[e.side].name} 교체. ${ga(who)} ${nick(e.other!)} 대신 들어옵니다.`;
  if (e.kind === "formation") return `${ga(m[e.side].name)} ${e.who}으로 바꿉니다.`;
  const k = Math.floor(e.t * 7) % 3;
  if (e.kind === "goal") return [`골! ${ga(who)} 골망을 흔듭니다!`, `${who}, 왼발 슛… 들어갑니다!`, `빈틈을 놓치지 않은 ${who}, 골입니다!`][k];
  if (e.kind === "save") return [`${who}의 슛, ${ga(nick(e.other!))} 막아 냅니다!`, `${nick(e.other!)} 선방! ${ga(who)} 아쉬워합니다.`, `${ga(who)} 때렸지만 골키퍼 정면입니다.`][k];
  return [`${who}의 슛이 골대를 살짝 벗어납니다.`, `${ga(who)} 돌파했지만 마무리가 높았습니다.`, `${who}, 골대를 맞힙니다!`][k];
}

export function MatchView({ initial, tier, snap, onEnd }: { initial: Match; tier: number; snap: Snapshot; onEnd: (m: Match) => void }) {
  const [{ m, t, note }, act] = useReducer(reduce, { m: initial, t: 0, note: null });
  const [subbing, setSubbing] = useState(false);
  const over = t >= MATCH_SECONDS;

  useEffect(() => {
    if (over) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      // 다른 앱을 보고 오면 멈춰 있던 만큼은 건너뛴다.
      act({ type: "tick", dt: Math.min(now - last, 400) / 1000 });
      last = now;
    }, 100);
    return () => clearInterval(id);
  }, [over]);

  const odds = oddsOf(m);
  const ev = m.events.at(-1) ?? null;
  const live = ev && t - ev.t < 2.6 ? ev : null;
  const cool = Math.max(0, Math.ceil(COOLDOWN_SECONDS - (t - m.lastFormationAt)));

  return (
    <main className="match" data-t={t.toFixed(1)}>
      <header className="score">
        <span className="tname">{m.home.name}<small>{FORMATIONS[m.home.formation].name}</small></span>
        <span className="nums"><b data-us>{m.score.home}</b><i>:</i><b data-them>{m.score.away}</b></span>
        <span className="tname">{m.away.name}<small>{FORMATIONS[m.away.formation].name}</small></span>
        <span className="clock">{over ? "경기 종료" : `${minuteOf(t)}분`} · {TIERS[tier]}</span>
      </header>

      <div className={`pitch pitch-match ${live?.kind === "goal" ? `goal-${live.side}` : ""}`}>
        <Eleven side="away" players={m.away.field} live={live} />
        <Eleven side="home" players={m.home.field} live={live} />
        {live?.kind === "goal" && <div className="goaltext" key={live.t}>골!</div>}
      </div>

      <div className="say" aria-live="polite">
        {ev ? <p key={ev.t + ev.kind}><b>{minuteOf(ev.t)}분</b> {say(ev, m)}{ev.p != null && <small>{ev.side === "home" ? "우리 공격" : "상대 공격"} · 득점 확률 {pct(ev.p)}</small>}</p> : <p><b>0분</b> 경기 시작합니다. 감독님, 벤치를 준비하세요.</p>}
      </div>

      <div className="controls">
        {note ? (
          <div className="note" role="status" data-note key={note.at}><b>{note.title}</b><span>득점 {pct(note.before.score)} → {pct(note.after.score)} · 실점 {pct(note.before.concede)} → {pct(note.after.concede)}</span></div>
        ) : (
          <div className="odds2" data-odds><span>득점 확률 <b>{pct(odds.score)}</b></span><span>실점 확률 <b>{pct(odds.concede)}</b></span></div>
        )}
        {over ? (
          <button className="btn btn-xl" onClick={() => onEnd(m)} data-finish>결과 보기</button>
        ) : (
          <>
            <div className="seg seg-xl" role="group" aria-label="포메이션 변경">
              {(Object.keys(FORMATIONS) as Formation[]).map((f) => (
                <button key={f} aria-pressed={m.home.formation === f} disabled={cool > 0 && m.home.formation !== f} onClick={() => act({ type: "formation", f })} data-f={f}>
                  {FORMATIONS[f].name}<small>{cool > 0 && m.home.formation !== f ? `${cool}초 뒤` : FORMATIONS[f].shape}</small>
                </button>
              ))}
            </div>
            <button className="btn btn-xl" disabled={m.home.subsLeft === 0 || m.home.bench.length === 0} onClick={() => setSubbing(true)} data-sub><ArrowRightLeft aria-hidden /> 선수 교체 {m.home.subsLeft}회 남음</button>
          </>
        )}
        <p className="tiny">출처: GenRank.com · {weekText(snap.week)} · 브랜드와 무관한 비공식 게임</p>
      </div>

      {subbing && !over && <SubSheet m={m} t={t} onClose={() => setSubbing(false)} onSub={(out, inn) => { act({ type: "sub", out, inn }); setSubbing(false); }} />}
    </main>
  );
}

function Eleven({ side, players, live }: { side: Side; players: Player[]; live: MatchEvent | null }) {
  const at = spots(players.map((p) => p.role), true);
  return players.map((p, i) => {
    // 우리 팀은 아래 절반, 상대는 위 절반
    const y = side === "home" ? 50 + at[i].y / 2.05 : 50 - at[i].y / 2.05;
    const on = live?.side === side && live.id === p.card.id;
    return (
      <div key={p.card.id} className={`tok mini ${side} ${on ? "on" : ""}`} style={{ left: `${side === "home" ? at[i].x : 100 - at[i].x}%`, top: `${y}%` }}>
        <span className="disc"><CatIcon cat={p.card.cat} size={18} /></span>
        <span className="tok-name">{nick(p.card.name)}</span>
        <Sta v={p.sta} />
      </div>
    );
  });
}
function Sta({ v }: { v: number }) {
  return <span className={`sta ${v < 45 ? "low" : ""}`} aria-label={`체력 ${Math.round(v)}`}><i style={{ width: `${v}%` }} /></span>;
}

function SubSheet({ m, t, onClose, onSub }: { m: Match; t: number; onClose: () => void; onSub: (out: string, inn: string) => void }) {
  const [out, setOut] = useState<string>(() => [...m.home.field].filter((p) => p.role !== "GK").sort((a, b) => a.sta - b.sta)[0].card.id);
  const [inn, setInn] = useState<string | null>(null);
  const outP = m.home.field.find((p) => p.card.id === out);
  const isGk = outP?.role === "GK";
  const bench = m.home.bench.filter((b) => (statsOf(b.card).pos === "GK") === isGk);
  const chosen = bench.some((b) => b.card.id === inn) ? inn : null;
  const pre = chosen ? substitute(m, out, chosen, t) : null;
  return (
    <Sheet title="선수 교체" onClose={onClose}>
      <h3>나올 선수</h3>
      <div className="subs">
        {m.home.field.map((p) => <Pick key={p.card.id} p={p} on={out === p.card.id} onClick={() => setOut(p.card.id)} />)}
      </div>
      <h3>들어갈 선수</h3>
      {bench.length === 0 ? <p className="muted">벤치에 {isGk ? "골키퍼가" : "필드 선수가"} 없어요.</p> : (
        <div className="subs" data-bench>{bench.map((b) => <Pick key={b.card.id} p={b} on={chosen === b.card.id} onClick={() => setInn(b.card.id)} />)}</div>
      )}
      <p className="preview">{pre && outP ? <>득점 {pct(pre.before.score)} → <b>{pct(pre.after.score)}</b> · 실점 {pct(pre.before.concede)} → <b>{pct(pre.after.concede)}</b></> : "들어갈 선수를 고르면 확률 변화를 보여 드려요."}</p>
      <button className="btn btn-xl" disabled={!pre} onClick={() => chosen && onSub(out, chosen)} data-confirm>{chosen ? `${eul(nick(bench.find((b) => b.card.id === chosen)!.card.name))} 투입` : "들어갈 선수를 고르세요"}</button>
    </Sheet>
  );
}
function Pick({ p, on, onClick }: { p: { card: Player["card"]; sta: number }; on: boolean; onClick: () => void }) {
  const s = statsOf(p.card);
  return (
    <button className="pick" aria-pressed={on} onClick={onClick}>
      <span className={`disc r-${s.rarity}`}><CatIcon cat={p.card.cat} size={20} /><b>{s.base}</b></span>
      <span className="tok-name">{nick(p.card.name)}</span>
      <Sta v={p.sta} />
      <small>체력 {Math.round(p.sta)}</small>
    </button>
  );
}
