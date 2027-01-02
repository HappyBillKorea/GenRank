"use client";

import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { COME_BACK, DISCLAIMER, GAME_NAME, PITCH_LINE, SITE_NAME, SOURCE } from "../config";
import { challengePath, EXAMPLE_ID } from "../challenge";
import type { Loss } from "../reason";
import { STATES, type DataState } from "../states";
import { reasonOf } from "./card";
import { LossLine } from "./LossLine";
import type { Board } from "../board";
import { dailyOf, type Pins } from "../daily";
import type { Fact } from "../facts";
import { brandPath, categoryPath, genrankBrand, genrankCategory, genrankQuestion, questionPath, versusPath } from "../links";
import { collectable, kstDay, offerTeams, startable, teamPower } from "../save";
import { seeded } from "../season";
import type { BrandTeam, Snapshot } from "../stats";
import { rivalsOf, VERSUS_GAMES, type Example, type Versus } from "../versus";
import { artOf, Depth, Source, teamCount, weekText } from "./bits";
import { BoardList } from "./board";
import { brandTitle, categoryTitle, questionTitle, versusTitle } from "@/site/titles";
import { Steps } from "./Steps";
import { ga, ro } from "../ko";
import { FactItem } from "./FactItem";

/** 서버가 정해 주는 값. 서버가 그린 첫 화면과 브라우저가 이어 그리는 화면이 같아야 한다. */
export type First = { seed: string; now: number; facts: Fact[]; /** 오늘의 경기 전국 순위. 못 읽었으면 null */ board: Board | null; /** 실제로 100판 붙인 예시 */ example: Example | null; /** 그 대진의 능력치 비교 */ duel: Versus | null; /** 그 대진에서 진 팀의 이유 */ loss: Loss | null; /** 예시 도전 주소가 열리는지 */ linked: boolean; /** 어제의 최종 순위 */ before: Board | null; /** 날짜마다 정해 둔 대진 */ pins: Pins; /** 둘러볼 질문 하나 */ ask: [slug: string, text: string] | null };

/** 실제 경기 화면. scripts/screens.cjs 가 390px 폭으로 찍는다. */
const SCREENS = [
  { src: "/screens/match.webp", alt: "랭크몬 감독 경기 화면. 야간 경기장에서 갑옷 차림의 풋살 선수 열 명이 공을 다투고, 선수마다 등번호와 청바지, 캐주얼 의류 같은 부문 이름표가 붙어 있다. 위에는 점수판, 아래에는 포메이션과 교체 버튼이 있다.", text: "브랜드의 부문 하나가 선수 한 명이에요. 이름표에 부문과 남은 체력이 보여요." },
  { src: "/screens/clutch.webp", alt: "승부처 화면. 경기가 느려지고 금색 막대로 남은 시간 5초를 보여 주며, 득점 확률과 대가가 적힌 두 가지 작전 버튼이 나란히 있다.", text: "승부처에서는 5초 안에 작전을 골라요. 확률과 대가를 숫자로 보여 줘요." },
];

const DAY = 86_400_000;
/** 첫 접속: 맨 위에서는 두 브랜드를 골라 붙이는 일 하나만 한다. 나머지는 그 아래에 있고, 자바스크립트가 오기 전에도 모두 읽고 누를 수 있다. */
export function Landing({ snap, first, onPick, onLogin }: { snap: Snapshot; first: First; onPick?: (t: BrandTeam) => void; onLogin?: (() => void) | null }) {
  const teams = offerTeams(snap, seeded(first.seed)), daily = dailyOf(snap, first.now, first.pins), next = dailyOf(snap, first.now + DAY, first.pins), was = first.pins[kstDay(first.now - DAY)], all = [...collectable(snap)].sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const a = startable(snap).find((t) => t.name === "유니클로") ?? teams[0], b = startable(snap).find((t) => t.name === "무신사 스탠다드") ?? rivalsOf(snap, a, 1)[0];
  // 첫 HTML 에는 선수층이 두꺼운 팀만 담아 가볍게 보내고, 게임 코드가 오면 모든 브랜드를 고를 수 있다.
  const list = onPick ? all : [...all].sort((x, y) => y.cards.length - x.cards.length).slice(0, 14).sort((x, y) => x.name.localeCompare(y.name, "ko"));
  const box = (name: string, value: string, label: string) => <select name={name} defaultValue={value} aria-label={label}>{list.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>;
  const ex = first.example, lead = (t: BrandTeam) => { const c = t.cards[0], all = t.cards.filter((x) => x.ai === x.aiTotal).length; return `간판 선수는 ${c.label} ${c.rank}위. ${all ? `AI ${c.aiTotal}곳이 모두 떠올린 부문이 ${all}개예요.` : `AI ${c.aiTotal}곳 중 ${c.ai}곳이 이 이름을 꺼냈어요.`}`; };
  const from = (links: [string, string | null][]) => <p className="from"><span>{`${SOURCE} · ${weekText(snap.week)}`}</span>{links.map(([label, href]) => href && <a key={href} className="out" href={href} target="_blank" rel="noopener">{label}</a>)}</p>;
  const [mad, foe] = ex && ex.win > ex.loss ? [b, a] : [a, b], other = rivalsOf(snap, a, 4).find((t) => t.id !== b.id)!, versusNow = first.duel;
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
          <a className="btn btn-xl" href={`/?a=${mad.id}&b=${foe.id}`}>직접 지휘해 뒤집기</a>
          <div className="two"><a className="btn btn-sub" href={versusPath(a, other)}>상대 바꿔 다시 붙이기</a><a className="btn btn-sub" href={`/?team=${a.id}`}>리그 시작하기</a></div>
          <p className="muted">이 버튼 세 개는 어느 결과 화면에서나 승패 바로 아래에 있어요. 결과와 같은 화면에서 바로 이어져요.</p>
          <LossLine loss={first.loss} week={snap.week} />
          {ex.turn && <>
            <div className="ex-turn"><p><small>가만히 두면</small> <b>{ex.turn.auto.join(" : ")}</b> <span>패배</span></p> <p><small>{`30분에 ${ro(ex.turn.to)} 바꾸면`}</small> <b>{ex.turn.led.join(" : ")}</b> <span>승리</span></p></div>
            <p>{`같은 판을 두 번 계산한 거예요. ${ex.a} 감독이 가만히 있으면 ${ex.turn.auto[0]} 대 ${ro(String(ex.turn.auto[1]))} 지지만, 30분에 포메이션을 ${ex.turn.from}에서 ${ro(ex.turn.to)} 한 번만 바꾸면 ${ex.turn.led[0]} 대 ${ro(String(ex.turn.led[1]))} 이겨요. ${ga(ex.a)} 홈에서 진 ${ex.lost}판 가운데 ${ex.saved}판은 이렇게 포메이션 하나를 잘 고르면 지지 않았어요.`}</p></>}
          <p>순위를 보여 주는 화면은 같은 브랜드를 넣으면 누구에게나 같은 답을 줘요. 여기서는 같은 두 브랜드라도 내 지시에 따라 결과가 달라져요.</p>
          <p className="from"><span>{`${SOURCE} · ${weekText(snap.week)}`}</span>{[a, b].map((t) => t.slug && <a key={t.id} className="out" href={genrankBrand(t.slug)!} target="_blank" rel="noopener">{`${t.name} GenRank 페이지`}</a>)}</p>
          <a className="btn btn-sub" href={versusPath(a, b)}>{`${VERSUS_GAMES}판 결과와 갈린 이유 보기`}</a>
        </section>}

        {ex && <section data-challenge-how>
          <h2>결과 링크로 친구에게 도전장 보내기</h2>
          <p>결과 링크를 보내면 친구가 같은 조건으로 도전합니다. 경기마다 주소가 하나씩 생기고, 여는 사람은 같은 선수, 같은 상대, 같은 난수로 시작해요.</p>
          {first.linked && ex.turn && <p className="linkline"><b>실제 예시</b> <Link href={challengePath(EXAMPLE_ID)}>{`${SITE_NAME}${challengePath(EXAMPLE_ID)}`}</Link><span>{`${ex.a} 감독이 가만히 있다가 ${ex.turn.auto.join(" : ")}으로 진 경기예요. 뒤집어 보세요.`}</span></p>}
          <h3>결과 카드에 적히는 글</h3>
          <blockquote className="cardtext" data-cardtext><b>{`${ex.a} ${ex.win}승 ${ex.draw}무 ${ex.loss}패 ${ex.b}`}</b>{versusNow && <span>{reasonOf(versusNow, ex.a, ex.b)}</span>}<span>{SITE_NAME}</span><span>{`데이터 출처: GenRank.com · ${weekText(snap.week)} · ${DISCLAIMER}`}</span></blockquote>
          <p className="muted">카드 그림은 결과 숫자로 저절로 만들어져요. 직접 지휘한 경기의 카드에는 점수와 감독 평점이 들어가요. <a href={`${versusPath(a, b)}/opengraph-image`}>이 대진의 공유 그림 보기</a></p>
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
          <p>브랜드명을 누르면 GenRank.com 원본 페이지로 갑니다.</p>
          <ul className="picks">
            {teams.map((t) => (
              <li key={t.id}>
                <div className="pickrow">
                  {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
                  <img src={artOf(t.cards[0].cat)} alt="" loading="lazy" />
                  <span className="grow"><b>{t.slug ? <a href={genrankBrand(t.slug)!} target="_blank" rel="noopener">{t.name}</a> : t.name}</b><small>{teamCount(t)}</small><small>{lead(t)}</small><Depth cards={t.cards} /></span>
                  <span className="rec-power"><b>{teamPower(t)}</b>전력</span>
                </div>
                {from([[`${t.name} GenRank 페이지`, genrankBrand(t.slug)], ...t.cards.slice(0, 2).map((c): [string, string] => [`${c.label} ${c.rank}위, 부문 GenRank 순위`, genrankCategory(c.cat)])])}
                <a className="btn btn-sub" href={`/?team=${t.id}`} onClick={(e) => { if (!onPick) return; e.preventDefault(); onPick(t); }} data-offer={t.cards.length}>{`${t.name} 감독 맡기`}</a>
              </li>
            ))}
          </ul>
          {onLogin && <button className="linkbtn" onClick={onLogin} data-login>계정이 있으면 로그인해서 이어 하기</button>}
        </section>

        <section>
          <h2>매일 자정에 바뀌는 오늘의 경기</h2>
          <p>내일 새 대진, 매주 새 측정으로 능력치가 바뀝니다. 어제 진 팀으로 복수전 하세요.</p>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- 같은 주소라 새로 열어야 게임이 부탁을 읽는다 */}
          <a className="rankline" href="/?go=daily" data-today><CalendarDays size={22} aria-hidden /><span className="grow"><b>{daily.mine.name} 대 {daily.rival.name}</b><small>누구나 같은 팀으로 하루 한 판, 계정 없이 전국 순위에 올라요</small></span><ChevronRight size={20} aria-hidden /></a>
          <p className="from"><span>{SOURCE} · {weekText(snap.week)}</span>{[daily.mine, daily.rival].map((x) => <a key={x.id} className="out" href={genrankCategory(x.cards[0].cat)} target="_blank" rel="noopener">{x.name} {x.cards[0].label} {x.cards[0].rank}위, 부문 GenRank 순위</a>)}</p>
          {first.board && <><h3>오늘 전국 순위</h3><BoardList board={first.board} top={3} /></>}
          <dl className="days">
            <div data-tomorrow><dt>내일의 경기 예고</dt><dd><b>{`${next.mine.name} 대 ${next.rival.name}`}</b><span>{`${Number(next.day.slice(5, 7))}월 ${Number(next.day.slice(8, 10))}일 자정에 열려요. 대진은 미리 정해 두어 바뀌지 않아요.`}</span></dd></div>
            {was && <div data-yesterday><dt>어제의 경기 결과</dt><dd><b>{`${was.names[0]} ${was.auto[0]} : ${was.auto[1]} ${was.names[1]}`}</b><span>{`감독이 가만히 뒀을 때의 점수예요.${first.before?.rows[0] ? ` 어제 1위는 ${first.before.rows[0].name}, ${first.before.rows[0].us} : ${first.before.rows[0].them} 평점 ${first.before.rows[0].rating.toFixed(1)}이었어요.` : " 어제 순위에 오른 감독은 없었어요."}`}</span><a className="btn btn-sub" href={`/?a=${was.a}&b=${was.b}`}>{`어제의 ${was.names[0]} 감독으로 복수전`}</a></dd></div>}
            <div><dt>내 기록</dt><dd><span>연속 출석 일수와 오늘의 경기 전적(승 · 무 · 패)이 이 브라우저에 저장돼요. 다시 오면 그대로 이어지고, 첫 화면에 어제 내 결과와 함께 나와요.</span></dd></div>
          </dl>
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
          <h2>자료가 비었거나 늦거나 오류가 났을 때</h2>
          <ul className="same-list">{(Object.keys(STATES) as DataState[]).map((k) => <li key={k}><a href={`/?state=${k}`}>{`${STATES[k].when}: “${STATES[k].title}”`}</a><p className="muted">{STATES[k].text}</p></li>)}</ul>
          <p className="muted">한 번 읽은 자료는 서버가 기억해 두어, 잠깐 멈춰도 마지막 자료로 계속 열려요.</p>
        </section>

        <section data-look>
          <h2>이 화면을 만든 방식</h2>
          <p>휴대폰 폭 390px에서 모든 것이 한 열로 쌓이고, 가로 스크롤은 없어요. 순서는 감독의 뒷모습과 게임 이름, 브랜드 고르는 칸 두 개, 붙여 보기 버튼, 실제 100판 결과, 이어지는 버튼 세 개, 진 이유예요.</p>
          <p>버튼은 높이가 48px 이상이고 붙여 보기는 64px이에요. 본문은 Pretendard 16px, 제목은 전광판 글씨처럼 굵은 Black Han Sans예요. 화면 양옆은 18px, 구역 사이는 40px, 구역 안은 12px씩 띄워요.</p>
          <p>색은 셋이 중심이에요. 바탕은 야간 경기장의 검은 초록(#0a120e), 글자는 투광등 같은 흰빛(#eef3ef), 금색(#e2b13c)은 이긴 점수나 근거 숫자처럼 꼭 봐야 할 것에만 써요.</p>
          <p>팀 목록은 같은 상자를 늘어놓은 격자가 아니에요. 상자와 배경 없이 가는 선으로만 나눈 명단이고, 줄마다 간판 선수의 그림과 부문, 선수 수만큼의 점과 그 색, 전력 숫자가 달라요.</p>
        </section>

        <section data-brands>
          <h2>주요 브랜드</h2>
          <p className="brandlinks">{[...all].sort((x, y) => y.cards.length - x.cards.length || teamPower(y) - teamPower(x)).slice(0, 18).map((t) => <Link key={t.id} href={brandPath(t)}>{t.name}</Link>)}</p>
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
