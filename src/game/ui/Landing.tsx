"use client";

import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { GAME_NAME, PITCH_LINE, SOURCE } from "../config";
import { dailyOf } from "../daily";
import { factsOf } from "../facts";
import { brandPath, categoryPath, genrankCategory } from "../links";
import { collectable, offerTeams, startable, teamPower } from "../save";
import { seeded } from "../season";
import type { BrandTeam, Snapshot } from "../stats";
import { rivalsOf } from "../versus";
import { artOf, Depth, Source, teamCount, weekText } from "./bits";

/** 서버가 정해 주는 값. 서버가 그린 첫 화면과 브라우저가 이어 그리는 화면이 같아야 한다. */
export type First = { seed: string; now: number };

/** 첫 접속: 두 브랜드를 붙여 보거나, 팀 하나를 바로 맡는다. 자바스크립트가 오기 전에도 읽고 누를 수 있다. */
export function Landing({ snap, first, onPick, onLogin }: { snap: Snapshot; first: First; onPick?: (t: BrandTeam) => void; onLogin?: (() => void) | null }) {
  const teams = offerTeams(snap, seeded(first.seed)), daily = dailyOf(snap, first.now), all = [...collectable(snap)].sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const a = startable(snap).find((t) => t.name === "유니클로") ?? teams[0], b = startable(snap).find((t) => t.name === "무신사 스탠다드") ?? rivalsOf(snap, a, 1)[0];
  // 고르는 칸에는 선수층이 두꺼운 팀만 둔다. 나머지는 맞대결 화면에서 모두 고를 수 있다.
  const few = [...all].sort((x, y) => y.cards.length - x.cards.length).slice(0, 14).sort((x, y) => x.name.localeCompare(y.name, "ko"));
  const box = (name: string, value: string, label: string) => <select name={name} defaultValue={value} aria-label={label}>{few.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>;
  return (
    <main className="landing">
      <div className="splash intro">
        <h1 className="title">{GAME_NAME}</h1>
        <p className="lead">{PITCH_LINE}</p>
        <form className="picker" action="/versus" data-picker>{box("a", a.id, "첫 번째 브랜드")}<span aria-hidden>대</span>{box("b", b.id, "두 번째 브랜드")}<button className="btn">붙여 보기</button></form>
        <Link className="linkbtn" href="/versus">{all.length}개 브랜드에서 고르기</Link>
        <p className="ask">또는 한 팀을 맡아 바로 첫 경기</p>
        <div className="offers">
          {teams.map((t) => (
            <div key={t.id} className="offer-wrap">
              <a className="offer" href={`/?team=${t.id}`} onClick={(e) => { if (!onPick) return; e.preventDefault(); onPick(t); }} data-offer={t.cards.length}>
                {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
                <img src={artOf(t.cards[0].cat)} alt="" />
                <span className="offer-main">
                  <b>{t.name}</b>
                  <span>{teamCount(t)}<br />{t.cards.slice(0, 3).map((c) => c.label).join(", ")}</span>
                  <Depth cards={t.cards} />
                </span>
                <span className="offer-power"><b>{teamPower(t)}</b>전력</span>
              </a>
              <p className="from"><span>{SOURCE} · {weekText(snap.week)}</span>{t.cards.slice(0, 2).map((c) => <a key={c.id} className="out" href={genrankCategory(c.cat)} target="_blank" rel="noopener">{c.label} {c.rank}위</a>)}</p>
            </div>
          ))}
        </div>
        {onLogin && <button className="linkbtn" onClick={onLogin} data-login>계정이 있으면 로그인해서 이어 하기</button>}
      </div>
      <div className="site-main">
        <section>
          <h2>매일 자정에 바뀌는 오늘의 경기</h2>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- 같은 주소라 새로 열어야 게임이 부탁을 읽는다 */}
          <a className="rankline" href="/?go=daily" data-today><CalendarDays size={22} aria-hidden /><span className="grow"><b>{daily.mine.name} 대 {daily.rival.name}</b><small>누구나 같은 팀으로 하루 한 판. 내 지휘로 결과가 얼마나 달라지는지 알려 줘요</small></span><ChevronRight size={20} aria-hidden /></a>
        </section>
        <section>
          <h2>이번 주 발견</h2>
          <p className="muted">부문 하나만 봐서는 안 보이는 사실을 {snap.cats.length}개 부문에서 모았어요. 매주 새 측정이 나오면 팀 전력과 함께 바뀌어요.</p>
          <ol className="facts" data-facts>{factsOf(snap).slice(0, 3).map((f) => <li key={f.key}><h3>{f.title}</h3><p>{f.body}</p><p className="from"><span>{SOURCE} · {weekText(snap.week)}</span>{f.proof.map((p) => <a key={p.href + p.label} className="out" href={p.href} target="_blank" rel="noopener">{p.label}</a>)}</p><a className="go" href={f.act.href}>{f.act.label}</a></li>)}</ol>
          <a className="btn btn-sub" href="/finds">발견 모두 보기</a>
        </section>
        <section>
          <h2>점심시간, 말이 갈렸을 때 여는 게임</h2>
          <p>동료와 어느 브랜드가 위인지 티격태격할 때 두 이름을 골라 붙여 보세요. 100판 결과와 갈린 이유가 바로 나오고, 억울하면 직접 지휘해 뒤집을 수 있어요. 순위는 매주, 오늘의 경기는 매일 바뀌어서 다음에 열면 결과도 달라져요.</p>
          <h2>순위가 선수가 되는 방법</h2>
          <p>브랜드가 순위에 오른 부문마다 선수가 한 명 생겨요. 부문 순위는 기본 능력치, AI가 이름을 꺼낸 횟수는 체력, 참고한 사이트 수는 패스가 돼요. 경기는 1분이고 교체, 포메이션, 승부처 선택으로 지휘해요.</p>
        </section>
        <div className="index">
          <details><summary>브랜드 {all.length}팀 모두 보기</summary><p>{all.map((t) => <a key={t.id} href={brandPath(t)}>{t.name}</a>)}</p></details>
          <details><summary>부문 {snap.cats.length}개 모두 보기</summary><p>{snap.cats.map((c) => <a key={c.key} href={categoryPath(c.key)}>{c.name}</a>)}</p></details>
        </div>
      </div>
      <Source snap={snap} />
    </main>
  );
}
