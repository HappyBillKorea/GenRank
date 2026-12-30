"use client";

import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { COME_BACK, GAME_NAME, PITCH_LINE, SOURCE } from "../config";
import type { Board } from "../board";
import { dailyOf } from "../daily";
import type { Fact } from "../facts";
import { brandPath, categoryPath, genrankBrand, genrankCategory } from "../links";
import { collectable, offerTeams, startable, teamPower } from "../save";
import { seeded } from "../season";
import type { BrandTeam, Snapshot } from "../stats";
import { rivalsOf } from "../versus";
import { artOf, Depth, Source, teamCount, weekText } from "./bits";
import { BoardList } from "./board";
import { FactItem } from "./FactItem";

/** 서버가 정해 주는 값. 서버가 그린 첫 화면과 브라우저가 이어 그리는 화면이 같아야 한다. */
export type First = { seed: string; now: number; facts: Fact[]; /** 오늘의 경기 전국 순위. 못 읽었으면 null */ board: Board | null };

/** 실제 경기 화면. scripts/screens.cjs 가 390px 폭으로 찍는다. */
const SCREENS = [
  { src: "/screens/match.webp", alt: "랭크몬 감독 경기 화면. 야간 경기장에서 갑옷 차림의 풋살 선수 열 명이 공을 다투고, 선수마다 등번호와 청바지, 캐주얼 의류 같은 부문 이름표가 붙어 있다. 위에는 점수판, 아래에는 포메이션과 교체 버튼이 있다.", text: "브랜드의 부문 하나가 선수 한 명이에요. 이름표에 부문과 남은 체력이 보여요." },
  { src: "/screens/clutch.webp", alt: "승부처 화면. 경기가 느려지고 금색 막대로 남은 시간 5초를 보여 주며, 득점 확률과 대가가 적힌 두 가지 작전 버튼이 나란히 있다.", text: "승부처에서는 5초 안에 작전을 골라요. 확률과 대가를 숫자로 보여 줘요." },
];

/** 첫 접속: 맨 위에서는 두 브랜드를 골라 붙이는 일 하나만 한다. 나머지는 그 아래에 있고, 자바스크립트가 오기 전에도 모두 읽고 누를 수 있다. */
export function Landing({ snap, first, onPick, onLogin }: { snap: Snapshot; first: First; onPick?: (t: BrandTeam) => void; onLogin?: (() => void) | null }) {
  const teams = offerTeams(snap, seeded(first.seed)), daily = dailyOf(snap, first.now), all = [...collectable(snap)].sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const a = startable(snap).find((t) => t.name === "유니클로") ?? teams[0], b = startable(snap).find((t) => t.name === "무신사 스탠다드") ?? rivalsOf(snap, a, 1)[0];
  // 첫 HTML 에는 선수층이 두꺼운 팀만 담아 가볍게 보내고, 게임 코드가 오면 모든 브랜드를 고를 수 있다.
  const list = onPick ? all : [...all].sort((x, y) => y.cards.length - x.cards.length).slice(0, 14).sort((x, y) => x.name.localeCompare(y.name, "ko"));
  const box = (name: string, value: string, label: string) => <select name={name} defaultValue={value} aria-label={label}>{list.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>;
  return (
    <main className="landing">
      <section className="hero" data-hero>
        <h1 className="title">{GAME_NAME}</h1>
        <p className="lead">{PITCH_LINE}</p>
        <form className="picker" action="/versus" data-picker>{box("a", a.id, "첫 번째 브랜드")}<span aria-hidden>대</span>{box("b", b.id, "두 번째 브랜드")}<button className="btn btn-xl">붙여 보기</button></form>
        <p className="comeback" data-comeback>{COME_BACK}</p>
      </section>

      <div className="site-main">
        <section data-moment>
          <h2>12시 40분, 커피 사러 가는 길</h2>
          <p>점심시간에 동료와 유니클로냐 무신사냐로 말이 갈린 30대 직장인이, 커피를 사러 가는 길에 폰을 꺼내 두 브랜드를 고르고 100판 결과로 바로 판가름해요. 진 쪽이 커피를 사고, 억울하면 진 팀을 1분 동안 직접 지휘해 뒤집어요.</p>
        </section>

        <section>
          <h2>1분 동안 직접 지휘하는 경기</h2>
          <div className="shots">{SCREENS.map((s) => (
            <figure key={s.src}>
              {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
              <img src={s.src} alt={s.alt} width={780} height={1688} loading="lazy" />
              <figcaption>{s.text}</figcaption>
            </figure>))}
          </div>
        </section>

        <section>
          <h2>팀을 맡아 리그 시작하기</h2>
          <ul className="picks">
            {teams.map((t) => (
              <li key={t.id}>
                <a className="pickrow" href={`/?team=${t.id}`} onClick={(e) => { if (!onPick) return; e.preventDefault(); onPick(t); }} data-offer={t.cards.length}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
                  <img src={artOf(t.cards[0].cat)} alt="" loading="lazy" />
                  <span className="grow"><b>{t.name}</b><small>{teamCount(t)}</small><Depth cards={t.cards} /></span>
                  <span className="rec-power"><b>{teamPower(t)}</b>전력</span>
                </a>
                <p className="from"><span>{SOURCE} · {weekText(snap.week)}</span>{t.slug && <a className="out" href={genrankBrand(t.slug)!} target="_blank" rel="noopener">{t.name} GenRank 페이지</a>}{t.cards.slice(0, 2).map((c) => <a key={c.id} className="out" href={genrankCategory(c.cat)} target="_blank" rel="noopener">{c.label} {c.rank}위, 부문 GenRank 순위</a>)}</p>
              </li>
            ))}
          </ul>
          {onLogin && <button className="linkbtn" onClick={onLogin} data-login>계정이 있으면 로그인해서 이어 하기</button>}
        </section>

        <section>
          <h2>매일 자정에 바뀌는 오늘의 경기</h2>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- 같은 주소라 새로 열어야 게임이 부탁을 읽는다 */}
          <a className="rankline" href="/?go=daily" data-today><CalendarDays size={22} aria-hidden /><span className="grow"><b>{daily.mine.name} 대 {daily.rival.name}</b><small>누구나 같은 팀으로 하루 한 판, 계정 없이 전국 순위에 올라요</small></span><ChevronRight size={20} aria-hidden /></a>
          <p className="from"><span>{SOURCE} · {weekText(snap.week)}</span>{[daily.mine, daily.rival].map((x) => <a key={x.id} className="out" href={genrankCategory(x.cards[0].cat)} target="_blank" rel="noopener">{x.name} {x.cards[0].label} {x.cards[0].rank}위, 부문 GenRank 순위</a>)}</p>
          {first.board && <><h3>오늘 전국 순위</h3><BoardList board={first.board} top={3} /></>}
          <Link className="btn btn-sub" href="/today">오늘의 순위와 두 팀 선발 보기</Link>
        </section>

        <section>
          <h2>이번 주 발견</h2>
          <p className="muted">부문 {snap.cats.length}개를 한데 모으고 팀끼리 붙여 봐야 보이는 사실이에요. 매주 바뀌어요.</p>
          <ol className="facts" data-facts>{first.facts.filter((f) => f.key !== "word2").slice(0, 3).map((f) => <FactItem key={f.key} fact={f} week={snap.week} />)}</ol>
          <Link className="btn btn-sub" href="/finds">발견 {first.facts.length}개 모두 보기</Link>
        </section>

        <section>
          <h2>순위가 선수가 되는 방법</h2>
          <p>부문 순위는 기본 능력치, AI가 이름을 꺼낸 횟수는 체력, 참고한 사이트 수는 패스가 돼요.</p>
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
