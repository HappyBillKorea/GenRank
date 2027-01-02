"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { bragOf, type Board } from "../board";
import { DAILY_COINS, GAME_NAME } from "../config";
import { dailyText, type Daily, type DailyResult } from "../daily";
import type { Act } from "../runner";
import { teamPower } from "../save";
import type { Snapshot } from "../stats";
import { api } from "./account";
import { Depth, Source, teamCount, weekText } from "./bits";
import { BoardList } from "./board";
import type { CardData } from "./card";
import { facesOf } from "./MatchView";
import { challengePath } from "../challenge";
import { lossIn } from "../reason";
import { LinkLine } from "./LinkLine";
import { LossLine } from "./LossLine";
import { ShareCard } from "./ShareCard";
import { erase, read, write } from "./store";

/** 순위에 올릴 경기: 감독이 한 일의 기록. 올릴 때까지 이 기기에 두고, 인터넷이 끊겼으면 다음에 다시 보낸다. */
const KEY = "rankmon.daily";
type Pending = { day: string; week: string; acts: Act[] };
export const keepDaily = (p: Pending) => write(KEY, JSON.stringify(p));
const pending = (day: string): Pending | null => {
  try {
    const p = JSON.parse(read(KEY) ?? "null") as Pending | null;
    return p?.day === day ? p : null;
  } catch {
    return null;
  }
};
const REFUSED: Record<string, string> = {
  day: "자정이 지나 이 경기는 순위에 올릴 수 없어요. 새 경기에 도전해 보세요.",
  week: "경기하는 사이 새 측정이 나와 오늘의 대진이 바뀌었어요. 결과는 이 기기에 남아 있어요.",
  many: "짧은 시간에 너무 많이 보냈어요. 10분 뒤에 다시 해 주세요.",
};
type State = { at: "loading" } | { at: "fail"; text: string; again: boolean } | { at: "ok"; board: Board; note: string | null };

/** 전국 순위를 읽고, 끝낸 경기가 있으면 먼저 올린다. */
function useBoard(day: string, done: boolean) {
  const [state, setState] = useState<State>({ at: "loading" }), [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const p = done ? pending(day) : null;
      let note: string | null = null;
      if (p) {
        const r = await api.enter(p);
        if (r.ok) {
          erase(KEY);
          if (alive) setState({ at: "ok", board: r.data.board, note: r.data.again ? "오늘 먼저 올린 기록이 있어 그 기록이 순위예요." : null });
          return;
        }
        // 다시 보내도 받아 줄 수 없는 기록은 지우고 까닭을 알린다.
        if (r.status === 409 || r.status === 400) erase(KEY);
        note = REFUSED[r.error] ?? "순위에 올리지 못했어요. 결과는 이 기기에 남아 있어요.";
      }
      const r = await api.board();
      if (!alive) return;
      const left = !!p && !!pending(day);
      setState(r.ok && !left ? { at: "ok", board: r.data, note } : { at: "fail", text: left ? `${note} 다시 누르면 이어서 올려요.` : "순위를 불러오지 못했어요. 경기와 결과는 그대로예요.", again: true });
    })();
    return () => { alive = false; };
  }, [day, done, round]);
  return { state, retry: () => { setState({ at: "loading" }); setRound((n) => n + 1); }, set: (board: Board) => setState({ at: "ok", board, note: null }) };
}

type Props = { daily: Daily; done: DailyResult | null; fresh: number; snap: Snapshot; nickname: string; /** 바로 이어서 할 내 팀의 다음 도전 */ next: { me: { rank: number }; target: { id: string; rank: number; name: string } }; onNext: (id: string) => void; onStart: () => void; onBack: () => void };
/** 오늘의 경기 안내와 결과, 전국 순위 */
export function DailyView({ daily, done, fresh, snap, nickname, next, onNext, onStart, onBack }: Props) {
  const { state, retry, set } = useBoard(daily.day, !!done), mine = state.at === "ok" ? state.board.mine : null, total = state.at === "ok" ? state.board.total : 0;
  const gain = done ? done.us - done.them - (done.auto[0] - done.auto[1]) : 0;
  const board = (
    <section className="today-sec">
      <h2>오늘 전국 순위</h2>
      {state.at === "loading" && <p role="status" className="muted">{done ? "기록을 올리고 순위를 불러오는 중이에요." : "순위를 불러오는 중이에요."}</p>}
      {state.at === "fail" && <div role="alert" data-board-fail><p>{state.text}</p><button className="btn btn-sub" onClick={retry}>다시 불러오기</button></div>}
      {state.at === "ok" && <>{state.note && <p className="notice" role="status">{state.note}</p>}<BoardList board={state.board} />{mine && !state.board.named && <Naming day={daily.day} first={mine.name} hint={nickname} onDone={set} />}</>}
      <p className="muted">점수는 서버가 감독의 지시대로 경기를 다시 계산해서 매겨요. 순위 기록은 30일 뒤에 지워요.</p>
    </section>
  );
  return (
    <div className="shell" data-daily-view>
      <header className="topbar"><button className="linkbtn back" onClick={onBack}><ArrowLeft size={18} aria-hidden /> 홈</button><span className="muted">{Number(daily.day.slice(5, 7))}월 {Number(daily.day.slice(8, 10))}일</span></header>
      <main className="page">
        <section>
          <h1 className="title-s">오늘의 경기</h1>
          {done ? (
            <>
              <div className="daily-score" data-daily-result><p className="muted">{done.mine} 대 {done.rival}</p><p className="big-score">{done.us} : {done.them}</p>
                {mine && <p className="today-mine" data-my-place><b>오늘 전국 {mine.rank}위</b><span>감독 {total.toLocaleString("ko-KR")}명 중</span></p>}
                <p>감독 평점 <b>{done.rating.toFixed(1)}</b></p>
                <p className="muted">감독이 아무것도 하지 않았다면 {done.auto[0]} : {done.auto[1]}{gain > 0 ? `, 내 지휘로 골 차가 ${gain} 좋아졌어요.` : gain < 0 ? `, 오늘은 그냥 두는 편이 나았어요.` : "이었어요."}</p>
              </div>
              {fresh > 0 && <p className="notice">+{fresh}코인{done.streak > 1 && ` · ${done.streak}일 연속으로 했어요`}</p>}
              <button className="btn btn-xl" onClick={() => onNext(next.target.id)} data-next>{next.me.rank === 1 ? `내 팀 방어전: ${next.target.name}` : `내 팀으로 ${next.target.rank}위 ${next.target.name}에 도전`}</button>
              <LossLine loss={lossOfDaily(daily, done)} week={snap.week} />
              {state.at === "ok" && <LinkLine path={state.board.link && challengePath(state.board.link)} />}
              {state.at !== "loading" && <Shared key={`${mine?.rank ?? 0}${state.at === "ok" ? state.board.link : ""}`} path={state.at === "ok" && state.board.link ? challengePath(state.board.link) : "/today"} daily={daily} done={done} gain={gain} place={mine ? { rank: mine.rank, total } : null} week={weekText(snap.week)} />}
              <p className="muted">내일 자정에 새 경기가 열려요.</p>
            </>
          ) : (
            <>
              <p className="muted">오늘은 누구나 같은 팀으로 같은 상대와 겨뤄요. 교체와 승부처 선택만으로 결과가 갈려요.</p>
              <div className="box vs">{([daily.mine, daily.rival] as const).map((t, i) => <div key={t.id}><small>{i ? "상대" : "우리 팀"}</small><b>{t.name}</b><Depth cards={t.cards} /><small>{teamCount(t)}</small><span className="muted">전력 {teamPower(t)}</span></div>)}</div>
              <p className="muted">끝까지 마친 첫 결과만 남고 전국 순위에 올라요. 이름을 정하지 않으면 익명 감독으로 보여요. 누적 전적과 리그에는 들어가지 않아요.</p>
              <button className="btn btn-xl" onClick={onStart} data-daily-start>경기 시작 · {DAILY_COINS}코인</button>
            </>
          )}
        </section>
        {board}
      </main>
      <Source snap={snap} />
    </div>
  );
}

/** 결과만 남아 있으므로 골 시각 없이, 두 팀의 시작 능력치로 말한다. */
const lossOfDaily = (d: Daily, r: DailyResult) => lossIn(d.match, { ...d.match, score: { home: r.us, away: r.them }, goals: [] });
function Shared({ path, daily, done, gain, place, week }: { path: string; daily: Daily; done: DailyResult; gain: number; place: { rank: number; total: number } | null; week: string }) {
  const [card] = useState((): CardData => {
    const arts = facesOf(daily.match.home, daily.match.away);
    return { label: `오늘의 경기 ${Number(done.day.slice(5, 7))}/${Number(done.day.slice(8, 10))}`, left: { name: done.mine, art: arts[0] }, right: { name: done.rival, art: arts[1] }, score: [done.us, done.them], line: `감독 없이는 ${done.auto[0]} : ${done.auto[1]}${gain > 0 ? `, 내 지휘로 골 차 +${gain}` : ""}`, brag: bragOf(done.rating, place), week };
  });
  return <ShareCard card={card} path={path} open text={dailyText(done, GAME_NAME)} alt={`${done.mine} ${done.us} 대 ${done.them} ${done.rival}, ${card.brag}`} copied="주소를 복사했어요. 열면 오늘의 경기와 순위가 나와요." />;
}

/** 순위에 보일 이름. 계정이 없어도 정할 수 있고, 정하지 않아도 된다. */
function Naming({ day, first, hint, onDone }: { day: string; first: string; hint: string; onDone: (b: Board) => void }) {
  const [nick, setNick] = useState(hint), [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const send = useCallback(async () => {
    setBusy(true);
    const r = await api.nameEntry(day, nick);
    setBusy(false);
    if (!r.ok) return setMsg(r.text ?? "이름을 저장하지 못했어요. 다시 눌러 주세요.");
    setMsg("이름을 바꿨어요.");
    onDone(r.data.board);
  }, [day, nick, onDone]);
  return (
    <form className="naming" onSubmit={(e) => { e.preventDefault(); void send(); }} data-naming>
      <label htmlFor="daily-nick">지금은 “{first}”로 보여요. 순위에 보일 이름</label>
      <div><input id="daily-nick" className="input" value={nick} maxLength={12} autoComplete="off" onChange={(e) => setNick(e.target.value)} /><button className="btn btn-sub" disabled={busy || nick.trim().length < 2}>{busy ? "올리는 중" : "이 이름으로"}</button></div>
      {msg && <p role="status">{msg}</p>}
    </form>
  );
}
