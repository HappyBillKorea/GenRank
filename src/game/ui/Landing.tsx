"use client";

import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { COME_BACK, GAME_NAME, PITCH_LINE, SOURCE } from "../config";
import type { Board } from "../board";
import { dailyOf } from "../daily";
import type { Fact } from "../facts";
import { brandPath, categoryPath, genrankBrand, genrankCategory, genrankQuestion, questionPath, versusPath } from "../links";
import { collectable, offerTeams, startable, teamPower } from "../save";
import { seeded } from "../season";
import type { BrandTeam, Snapshot } from "../stats";
import { rivalsOf, VERSUS_GAMES, type Example } from "../versus";
import { artOf, Depth, Source, teamCount, weekText } from "./bits";
import { BoardList } from "./board";
import { brandTitle, categoryTitle, questionTitle, versusTitle } from "@/site/titles";
import { Steps } from "./Steps";
import { ga, ro } from "../ko";
import { FactItem } from "./FactItem";

/** 서버가 정해 주는 값. 서버가 그린 첫 화면과 브라우저가 이어 그리는 화면이 같아야 한다. */
export type First = { seed: string; now: number; facts: Fact[]; /** 오늘의 경기 전국 순위. 못 읽었으면 null */ board: Board | null; /** 실제로 100판 붙인 예시 */ example: Example | null; /** 둘러볼 질문 하나 */ ask: [slug: string, text: string] | null };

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
  const ex = first.example, lead = (t: BrandTeam) => { const c = t.cards[0], all = t.cards.filter((x) => x.ai === x.aiTotal).length; return `간판 선수는 ${c.label} ${c.rank}위. ${all ? `AI ${c.aiTotal}곳이 모두 떠올린 부문이 ${all}개예요.` : `AI ${c.aiTotal}곳 중 ${c.ai}곳이 이 이름을 꺼냈어요.`}`; };
  const from = (links: [string, string | null][]) => <p className="from"><span>{`${SOURCE} · ${weekText(snap.week)}`}</span>{links.map(([label, href]) => href && <a key={href} className="out" href={href} target="_blank" rel="noopener">{label}</a>)}</p>;
  return (
    <main className="landing">
      <section className="hero" data-hero>
        <h1 className="title">{GAME_NAME}</h1>
        <p className="lead">{PITCH_LINE}</p>
        <form className="picker" action="/versus" data-picker>{box("a", a.id, "첫 번째 브랜드")}<span aria-hidden>대</span>{box("b", b.id, "두 번째 브랜드")}<button className="btn btn-xl">붙여 보기</button></form>
        <p className="comeback" data-comeback>{COME_BACK}</p>
      </section>

      <div className="site-main">
        {ex && <section data-example>
          <h2>{`${ex.a} 대 ${ex.b}, 실제로 ${VERSUS_GAMES}판 붙인 결과`}</h2>
          <p className="ex-sum"><b>{`${ex.a} ${ex.win}승`}</b> <span>{`무승부 ${ex.draw}`}</span> <b>{`${ex.b} ${ex.loss}승`}</b></p>
          <p>{`감독 없이 ${VERSUS_GAMES}판을 붙이면 ${ga(ex.a)} ${ex.win}번 이기고 ${ex.draw}번 비기고 ${ex.loss}번 져요. 한 판 평균은 ${ex.goals[0].toFixed(1)} 대 ${ex.goals[1].toFixed(1)}이에요.`}</p>
          {ex.turn && <>
            <div className="ex-turn"><p><small>가만히 두면</small> <b>{ex.turn.auto.join(" : ")}</b> <span>패배</span></p> <p><small>{`30분에 ${ro(ex.turn.to)} 바꾸면`}</small> <b>{ex.turn.led.join(" : ")}</b> <span>승리</span></p></div>
            <p>{`같은 판을 두 번 계산한 거예요. ${ex.a} 감독이 가만히 있으면 ${ex.turn.auto[0]} 대 ${ro(String(ex.turn.auto[1]))} 지지만, 30분에 포메이션을 ${ex.turn.from}에서 ${ro(ex.turn.to)} 한 번만 바꾸면 ${ex.turn.led[0]} 대 ${ro(String(ex.turn.led[1]))} 이겨요. ${ga(ex.a)} 홈에서 진 ${ex.lost}판 가운데 ${ex.saved}판은 이렇게 포메이션 하나를 잘 고르면 지지 않았어요.`}</p></>}
          <p>순위를 보여 주는 화면은 같은 브랜드를 넣으면 누구에게나 같은 답을 줘요. 여기서는 같은 두 브랜드라도 내 지시에 따라 결과가 달라져요.</p>
          <p className="from"><span>{SOURCE} · {weekText(snap.week)}</span>{[a, b].map((t) => t.slug && <a key={t.id} className="out" href={genrankBrand(t.slug)!} target="_blank" rel="noopener">{t.name} GenRank 페이지</a>)}</p>
          <a className="btn btn-sub" href={versusPath(a, b)}>{VERSUS_GAMES}판 결과와 갈린 이유 보기</a>
        </section>}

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
                  <span className="grow"><b>{t.name}</b><small>{teamCount(t)}</small><small>{lead(t)}</small><Depth cards={t.cards} /></span>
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
          <h2>결과가 나온 뒤에는</h2>
          <p>결과 확인부터 공유까지, 단계마다 버튼 하나로 이어져요.</p>
          <Steps />
        </section>

        <section data-tomorrow>
          <h2>내일 또 오면 달라져 있는 것</h2>
          <p>오늘 끝낸 경기는 자정까지 <Link href="/today">전국 순위</Link>에 내 기록으로 남아요. 내일은 새로 뽑은 두 팀의 경기가 열리고, 순위표는 다시 0명에서 시작하고, 오늘의 1~3위는 어제의 최종 순위로 걸려요. 매주 새 측정이 나오면 부문 순위가 바뀐 만큼 선수 능력치와 팀 전력도 바뀌어서, 지난주에 진 팀을 이번 주에는 이길 수 있어요.</p>
        </section>

        <section>
          <h2>순위가 선수가 되는 방법</h2>
          <p>부문 순위는 기본 능력치, AI가 이름을 꺼낸 횟수는 체력, 참고한 사이트 수는 패스가 돼요.</p>
        </section>

        <section data-places>
          <h2>바로 가 볼 화면</h2>
          <p>브랜드 {all.length}팀, 부문 {snap.cats.length}개, 질문마다 따로 열리는 화면이 있어요. 제목과 공유 그림도 저마다 달라요.</p>
          <ul className="asks">
            <li><Link href={brandPath(a)}>{brandTitle(a)}</Link>{from([[`${a.name} GenRank 페이지`, genrankBrand(a.slug)]])}</li>
            {snap.cats.filter((c) => c.key === a.cards[0].cat).map((c) => <li key={c.key}><Link href={categoryPath(c.key)}>{categoryTitle(c.name)}</Link>{from([[`${c.name} 부문 GenRank 순위`, genrankCategory(c.key)]])}</li>)}
            {ex && <li><Link href={versusPath(a, b)}>{versusTitle(ex.a, ex.b, ex, VERSUS_GAMES)}</Link>{from([a, b].map((x) => [`${x.name} GenRank 페이지`, genrankBrand(x.slug)]))}</li>}
            {first.ask && <li><Link href={questionPath(first.ask[0])}>{questionTitle(first.ask[1])}</Link>{from([["이 질문의 GenRank 페이지", genrankQuestion(first.ask[0])]])}</li>}
          </ul>
        </section>

        <section data-empty>
          <h2>자료가 비었거나 늦을 때</h2>
          <p>{`자료가 5초 넘게 늦으면 마지막으로 읽은 자료를 보여 주고, 그것도 없으면 “이번 주 자료를 불러오지 못했어요”라고 알려요. 오늘 순위가 비어 있으면 “오늘 순위에 오른 감독이 아직 없어요”, 순위 서버가 끊기면 “순위를 불러오지 못했어요”와 다시 불러오기 버튼이 나와요. GenRank.com이 멈추면 저장해 둔 자료로 계속하고 “새 측정 받는 중”이라고 적어요. 가짜 숫자로 채우지 않아요.`}</p>
        </section>

        <section data-look>
          <h2>이 화면을 만든 방식</h2>
          <p>색은 셋이 중심이에요. 바탕은 야간 경기장의 검은 초록(#0a120e), 글자는 투광등 같은 흰빛(#eef3ef), 금색(#e2b13c)은 이긴 점수나 근거 숫자처럼 꼭 봐야 할 것에만 써요.</p>
          <p>제목은 전광판 글씨처럼 굵은 Black Han Sans, 본문은 Pretendard 16px이에요. 휴대폰(폭 390px)에서 게임 이름은 62px, 소제목은 23px, 이긴 점수는 64px로 커요. 화면 양옆은 18px, 구역 사이는 40px, 구역 안은 12px씩 띄워요.</p>
          <p>휴대폰에서는 모든 것이 한 줄로 쌓여요. 맨 위에 감독의 뒷모습과 게임 이름, 브랜드 고르는 칸 두 개, 높이 64px의 붙여 보기 버튼이 스크롤 없이 한 화면에 들어오고, 바로 아래에 실제 100판 결과가 나와요.</p>
          <p>팀 목록은 같은 상자를 늘어놓은 격자가 아니에요. 상자와 배경 없이 가는 선으로만 나눈 명단이고, 줄마다 간판 선수의 그림과 부문, 선수 수만큼의 점과 그 색, 전력 숫자가 달라요.</p>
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
