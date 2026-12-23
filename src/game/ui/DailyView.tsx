"use client";

import { useState } from "react";
import { ArrowLeft, Share2 } from "lucide-react";
import { DAILY_COINS, GAME_NAME } from "../config";
import { dailyText, type Daily, type DailyResult } from "../daily";
import { teamPower } from "../save";
import { Depth, teamCount } from "./bits";

/** 오늘의 경기 안내와 결과 */
export function DailyView({ daily, done, fresh, onStart, onBack }: { daily: Daily; done: DailyResult | null; fresh: number; onStart: () => void; onBack: () => void }) {
  const [msg, setMsg] = useState<string | null>(null);
  const share = async () => {
    const text = dailyText(done!, GAME_NAME), url = window.location.origin;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        setMsg("결과와 주소를 복사했어요. 친구에게 붙여 넣어 보세요.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMsg("공유하지 못했어요.");
    }
  };
  const gain = done ? done.us - done.them - (done.auto[0] - done.auto[1]) : 0;
  return (
    <div className="shell" data-daily-view>
      <header className="topbar"><button className="linkbtn back" onClick={onBack}><ArrowLeft size={18} aria-hidden /> 홈</button><span className="muted">{Number(daily.day.slice(5, 7))}월 {Number(daily.day.slice(8, 10))}일</span></header>
      <main className="page">
        <section>
          <h1 className="title-s">오늘의 경기</h1>
          {done ? (
            <>
              <div className="box daily-score" data-daily-result><p className="muted">{done.mine} 대 {done.rival}</p><p className="big-score">{done.us} : {done.them}</p>
                <p>감독 평점 <b>{done.rating.toFixed(1)}</b></p>
                <p className="muted">감독이 아무것도 하지 않았다면 {done.auto[0]} : {done.auto[1]}{gain > 0 ? `, 내 지휘로 골 차가 ${gain} 좋아졌어요.` : gain < 0 ? `, 오늘은 그냥 두는 편이 나았어요.` : "이었어요."}</p>
              </div>
              {fresh > 0 && <p className="notice">+{fresh}코인{done.streak > 1 && ` · ${done.streak}일 연속으로 했어요`}</p>}
              <button className="btn btn-xl" onClick={share} data-daily-share><Share2 size={20} aria-hidden /> 친구에게 결과 보내기</button>
              {msg && <p role="status">{msg}</p>}
              <p className="muted">내일 자정에 새 경기가 열려요.</p>
            </>
          ) : (
            <>
              <p className="muted">오늘은 누구나 같은 팀으로 같은 상대와 겨뤄요. 교체와 승부처 선택만으로 결과가 갈려요.</p>
              <div className="box vs">{([daily.mine, daily.rival] as const).map((t, i) => <div key={t.id}><small>{i ? "상대" : "우리 팀"}</small><b>{t.name}</b><Depth cards={t.cards} /><small>{teamCount(t)}</small><span className="muted">전력 {teamPower(t)}</span></div>)}</div>
              <p className="muted">끝까지 마친 첫 결과만 남아요. 누적 전적과 리그에는 들어가지 않아요.</p>
              <button className="btn btn-xl" onClick={onStart} data-daily-start>경기 시작 · {DAILY_COINS}코인</button>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
