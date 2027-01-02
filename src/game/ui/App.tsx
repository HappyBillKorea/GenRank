"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpenCheck, House, Sparkles, Trophy } from "lucide-react";
import { GAME_NAME } from "../config";
import { weaknessOf, withPlan } from "../clutch";
import { dailyDone, dailyOf, settleDaily, type Daily, type Pins } from "../daily";
import type { Challenge, Goal } from "../challenge";
import { createMatch, managerRating, type Match } from "../engine";
import { detailsOf, PROFILE_KEY, readProfile, uuid, type Profile } from "../records";
import { collectable, groupOf, myTeam, newSave, OLD_SAVE_KEY, openLeague, parseSave, rivalOf, SAVE_KEY, settle, SNAP_KEY, startable, syncWeek, type Loaded, squadOf, type Rival, type Save, type Settled } from "../save";
import { leagueName, type LeagueKey } from "../leagues";
import { bossOf, ladder } from "../season";
import { teamsOf, type BrandTeam, type Snapshot } from "../stats";
import { friendly, rivalsOf } from "../versus";
import { eun } from "../ko";
import { LINK_KEY, useAccount } from "./account";
import { Source, Week } from "./bits";
import { Dex } from "./Dex";
import { Gacha } from "./Gacha";
import { Brief, lastMatch } from "./Brief";
import { Broken } from "./Broken";
import { DailyView, keepDaily } from "./DailyView";
import { FriendlyEnd } from "./FriendlyEnd";
import { Home } from "./Home";
import { Join } from "./Join";
import type { First } from "./Landing";
import { Leagues, Opponents } from "./League";
import { MatchView } from "./MatchView";
import { PickTeam } from "./PickTeam";
import { Ranking } from "./Ranking";
import { Records } from "./Records";
import { Result } from "./Result";
import { keepGame, visit } from "./days";
import { Joining } from "./Joining";
import type { Act } from "../runner";
import { erase, read, write } from "./store";

type Tab = "home" | "gacha" | "dex" | "records";
const TABS: { key: Tab; name: string; icon: typeof House }[] = [
  { key: "home", name: "홈", icon: House },
  { key: "gacha", name: "뽑기", icon: Sparkles },
  { key: "dex", name: "도감", icon: BookOpenCheck },
  { key: "records", name: "기록", icon: Trophy },
];

function localSnapshot(): Snapshot | null {
  try {
    const s = JSON.parse(read(SNAP_KEY) ?? "null") as Snapshot | null;
    return s?.week && Array.isArray(s.cats) && Array.isArray(s.brands) && s.cats.length ? { ...s, stale: true } : null;
  } catch {
    return null;
  }
}

export default function App({ snapshot, first }: { snapshot: Snapshot | null; first: First }) {
  // 서버 자료가 없으면 이 기기에 남은 마지막 자료로 계속한다. 그것도 없으면 오류 화면.
  const [snap] = useState<Snapshot | null>(() => snapshot ?? localSnapshot());
  // 저장본이 있는 기기에서 첫 화면을 가려 둔 표시를 걷는다(app/page.tsx).
  useEffect(() => { delete document.documentElement.dataset.played; }, []);
  if (!snap || collectable(snap).length < 8 || startable(snap).length < 1)
    return <NotReady />;
  return <Week.Provider value={snap.week}><Load snap={snap} first={first} fromServer={!!snapshot} /></Week.Provider>;
}

/** 자료가 없을 때. 서버가 처음 자료를 받는 데 10분쯤 걸리므로, 준비되면 저절로 열리게 다시 불러온다. */
function NotReady() {
  useEffect(() => {
    const id = setTimeout(() => window.location.reload(), 20_000);
    return () => clearTimeout(id);
  }, []);
  return (
    <main className="splash" role="alert">
      <h1 className="title">{GAME_NAME}</h1>
      <p className="lead">이번 주 팀 자료를 준비하고 있어요</p>
      <p>GenRank.com 측정 자료를 아직 받지 못했어요. 처음 받을 때는 10분쯤 걸려요. 준비되면 이 화면이 저절로 바뀌어요. 가짜 브랜드는 만들지 않아요.</p>
      <button className="btn" onClick={() => window.location.reload()}>지금 다시 불러오기</button>
    </main>
  );
}

type Screen = { at: "pick" } | { at: "tabs" } | { at: "rivals" } | { at: "leagues" } | { at: "brief"; rival: Rival } | { at: "daily"; daily: Daily; coins: number } | { at: "dailymatch"; daily: Daily } | { at: "joining"; id: string } | { at: "friendly"; id: string; a: BrandTeam; b: BrandTeam; match: Match; goal?: Goal } | { at: "friendlyend"; a: BrandTeam; b: BrandTeam; start: Match; match: Match; acts: Act[]; goal?: Goal } | { at: "ranking" } | { at: "account"; mode: "signup" | "login" } | { at: "match"; id: string; match: Match; rival: Rival } | { at: "result"; match: Match; rival: Rival; settled: Settled; rating: number; start: Match; acts: Act[]; homeId: string };

// 진행 중인 경기 표시. 이 탭에서만 보여서 다른 탭의 경기를 중단으로 잘못 알리지 않는다.
const LIVE_KEY = "rankmon.live";
const live = {
  get: () => { try { return sessionStorage.getItem(LIVE_KEY); } catch { return null; } },
  set: (id: string) => { try { sessionStorage.setItem(LIVE_KEY, id); } catch { /* 저장이 막힌 브라우저 */ } },
  clear: () => { try { sessionStorage.removeItem(LIVE_KEY); } catch { /* 저장이 막힌 브라우저 */ } },
};
type Asked = { kind: "challenge"; id: string } | { kind: "duel"; a: BrandTeam; b: BrandTeam } | { kind: "team"; team: BrandTeam; daily: boolean };
/** 맞대결 · 브랜드 화면에서 넘어온 부탁: ?a=&b= 친선경기, ?team= 이 팀 맡기, ?go=daily 오늘의 경기 */
function asked(s: Snapshot, pins: Pins): Asked | null {
  const q = new URLSearchParams(window.location.search), of = (k: string) => collectable(s).find((t) => t.id === q.get(k)), a = of("a"), b = of("b"), t = teamsOf(s).get(q.get("team") ?? "");
  if (/^[a-z0-9]{6,12}$/.test(q.get("c") ?? "")) return { kind: "challenge", id: q.get("c")! };
  if (a && b && a !== b) return { kind: "duel", a, b };
  if (q.get("go") === "daily") return { kind: "team", team: dailyOf(s, Date.now(), pins).mine, daily: true };
  return t && startable(s).includes(t) ? { kind: "team", team: t, daily: false } : null;
}
/** 새 저장본이 있으면 그것을, 없으면 예전 스키마의 저장본을 읽는다. */
const loadSave = (): Loaded => parseSave(read(SAVE_KEY) ?? read(OLD_SAVE_KEY));

/** 저장본을 읽어 게임을 연다. 깨졌으면 아무것도 덮어쓰지 않고 먼저 알린다. */
function Load({ snap, first, fromServer }: { snap: Snapshot; first: First; fromServer: boolean }) {
  const [loaded, setLoaded] = useState<Loaded>(loadSave);
  const [round, setRound] = useState(0);
  const wipe = () => {
    for (const k of [SAVE_KEY, OLD_SAVE_KEY]) erase(k);
    setLoaded({ kind: "none" });
    setRound((n) => n + 1);
  };
  if (loaded.kind === "bad") return <Broken raw={loaded.raw} onReset={wipe} />;
  // 처음부터 다시: 이 기기의 기록을 지운다. 로그아웃이면 계정과의 연결도 끊는다.
  const all = (logout: boolean) => {
    erase(PROFILE_KEY);
    if (logout) erase(LINK_KEY);
    wipe();
  };
  return <Play key={round} snap={snap} first={first} fromServer={fromServer} loaded={loaded} onWipe={all} />;
}

function Play({ snap, first, fromServer, loaded, onWipe }: { snap: Snapshot; first: First; fromServer: boolean; loaded: Loaded; onWipe: (logout: boolean) => void }) {
  const [ask] = useState(() => asked(snap, first.pins));
  const [save, setSave] = useState<Save | null>(() => (loaded.kind === "ok" ? syncWeek(loaded.save, snap) : ask?.kind === "team" ? newSave(snap, ask.team, Date.now()) : null));
  // 이미 팀이 있는 사람이 다른 화면에서 "이 팀 맡기"를 눌렀을 때
  const [denied, setDenied] = useState<BrandTeam | null>(() => (loaded.kind === "ok" && ask?.kind === "team" && !ask.daily && ask.team.id !== loaded.save.team.id ? ask.team : null));
  const [start] = useState(() => (loaded.kind !== "ok" && ask?.kind === "team" && !ask.daily ? save : null));
  const [profile, setProfile] = useState<Profile>(() => {
    // 예전 저장본에서 옮겨 왔으면 처음 팀을 맡은 날이 시작일이다.
    const first = loaded.kind === "ok" ? Math.min(...Object.values(loaded.save.unlocked)) : Date.now();
    return readProfile(read(PROFILE_KEY), first);
  });
  const [screen, setScreen] = useState<Screen>(() => {
    if (ask?.kind === "duel") return { at: "friendly", id: uuid(), a: ask.a, b: ask.b, match: friendly(ask.a, ask.b, Math.floor(Math.random() * 2 ** 31)) };
    if (ask?.kind === "team" && ask.daily) return { at: "daily", daily: dailyOf(snap, Date.now(), first.pins), coins: 0 };
    if (ask?.kind === "challenge") return { at: "joining", id: ask.id };
    return { at: save && !start ? "tabs" : "pick" };
  });
  const [tab, setTab] = useState<Tab>("home");
  const [saved, setSaved] = useState(true);
  // 경기 중에 새로고침하면 표시가 남아 있다. 그 경기는 전적에 넣지 않는다.
  const [stopped, setStopped] = useState(() => { const id = live.get(); return !!id && !!save && !save.matches.some((m) => m.id === id); });

  const store = useCallback((next: Save) => {
    setSave(next);
    setSaved(write(SAVE_KEY, JSON.stringify(next)));
  }, []);
  // 계정에서 받은 기록에도 이번 주 자료를 입힌다.
  const apply = useCallback((v: Save) => store(syncWeek(v, snap)), [store, snap]);
  const account = useAccount({ save, guest: profile.id, idle: screen.at !== "match" && screen.at !== "dailymatch" && screen.at !== "pick" && screen.at !== "account", apply });
  const commit = (next: Save) => {
    store(next);
    account.touch();
  };
  useEffect(() => {
    if (fromServer) write(SNAP_KEY, JSON.stringify(snap));
    live.clear();
    visit(Date.now());
    if (ask) window.history.replaceState(null, "", "/"); // 새로고침해도 같은 일을 되풀이하지 않게 주소를 비운다
    write(PROFILE_KEY, JSON.stringify(profile));
    if (save) write(SAVE_KEY, JSON.stringify(save));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 열었을 때 한 번: 새 주 자료를 저장본에 반영
  }, []);

  const rename = (nickname: string) => {
    const next = { ...profile, nickname };
    setProfile(next);
    setSaved(write(PROFILE_KEY, JSON.stringify(next)));
  };

  const go = (s: Screen) => {
    setScreen(s);
    window.scrollTo(0, 0);
  };
  /** 고른 상대를 살피는 화면으로 간다. 고르지 않으면 다음 도전 상대. 잠긴 팀이면 시작하지 않는다. */
  const scout = (v: Save, to?: string) => {
    const rival = rivalOf(snap, v, to ?? ladder(v.league.season, v.team.name).target.id, Math.random);
    go(rival ? { at: "brief", rival } : { at: "rivals" });
  };
  const kickoff = (v: Save, rival: Rival) => {
    const id = uuid();
    live.set(id);
    setStopped(false);
    go({ at: "match", id, rival, match: createMatch(withPlan(myTeam(v), weaknessOf(rival.team, squadOf(v))), rival.team, Math.floor(Math.random() * 2 ** 31)) });
  };
  const choose = (t: BrandTeam) => {
    const v = newSave(snap, t, Date.now());
    commit(v);
    return v;
  };

  /** 결과 화면에서 상대를 살피는 화면을 거치지 않고 바로 다음 경기를 시작한다. */
  const straight = (v: Save, id: string) => {
    const r = rivalOf(snap, v, id, Math.random);
    if (r) kickoff(v, r);
    else scout(v, id);
  };
  const join = (mode: "signup" | "login") => go({ at: "account", mode });
  const back = () => go({ at: save ? "tabs" : "pick" });
  if (screen.at === "account")
    return <Join key={screen.mode} mode={screen.mode} nickname={profile.nickname} account={account} onMode={(mode) => setScreen({ at: "account", mode })} onBack={back} onDone={(clear) => {
      if (clear) return onWipe(false);
      back();
    }} />;
  if (screen.at === "ranking") return <Ranking link={account.link} onBack={back} onJoin={() => join("signup")} />;
  if (screen.at === "joining") {
    // 보낸 사람과 같은 경기 조건으로 시작한다. 이번 주에 없는 팀이면 그 경기의 선수로 팀을 꾸린다.
    const team = (id: string, side: Match["home"]): BrandTeam => teamsOf(snap).get(id) ?? { id, name: side.name, cards: [...side.field, ...side.bench].map((p) => p.card).filter((c) => !c.youth) };
    const ready = (c: Challenge) => go({ at: "friendly", id: uuid(), a: team(c.homeId, c.start.home), b: team(c.awayId, c.start.away), match: c.start, goal: { id: c.id, us: c.us, them: c.them, rating: c.rating } });
    return <Joining id={screen.id} onReady={ready} onHome={back} />;
  }
  if (screen.at === "friendly") {
    const { a, b, match, goal } = screen;
    return <MatchView key={screen.id} initial={match} derby={null} tag={goal ? "도전" : "친선경기"} snap={snap} onWhistle={(m, acts) => ({ m, acts })} onResult={({ m, acts }) => go({ at: "friendlyend", a, b, start: match, match: m, acts, goal })} />;
  }
  if (screen.at === "friendlyend") {
    const { a, b, goal, start } = screen;
    return <FriendlyEnd {...screen} snap={snap} played={!!save} onAgain={() => go({ at: "friendly", id: uuid(), a, b, goal, match: goal ? start : friendly(a, b, Math.floor(Math.random() * 2 ** 31)) })} onHome={back} />;
  }
  if (screen.at === "pick" || !save) return <PickTeam snap={snap} first={first} start={start} onChoose={choose} onPlay={(v) => { const r = rivalOf(snap, v, ladder(v.league.season, v.team.name).target.id, Math.random); if (r) kickoff(v, r); }} onLogin={account.link ? null : () => join("login")} />;
  if (screen.at === "rivals") return <Opponents save={save} snap={snap} onPlay={(id) => scout(save, id)} onBack={back} onLeagues={() => go({ at: "leagues" })} />;
  if (screen.at === "leagues") return <Leagues save={save} onBack={back} onPick={(k: LeagueKey) => { commit(openLeague(save, snap, k)); go({ at: "rivals" }); }} />;
  if (screen.at === "brief") return <Brief save={save} rival={screen.rival} commit={commit} onStart={() => kickoff(save, screen.rival)} onBack={() => go({ at: "rivals" })} />;
  if (screen.at === "daily") return <DailyView daily={screen.daily} done={dailyDone(save, Date.parse(`${screen.daily.day}T00:00:00+09:00`))} fresh={screen.coins} snap={snap} nickname={profile.nickname} next={ladder(save.league.season, save.team.name)} onNext={(id) => straight(save, id)} onStart={() => go({ at: "dailymatch", daily: screen.daily })} onBack={back} />;
  if (screen.at === "dailymatch") {
    const { daily } = screen;
    return <MatchView key={daily.day} initial={daily.match} derby={daily.derby} tag="오늘의 경기" snap={snap} onWhistle={(m, log) => {
      if (!dailyDone(save, Date.parse(`${daily.day}T00:00:00+09:00`))) keepDaily({ day: daily.day, week: snap.week, acts: log });
      const r = settleDaily(save, daily, m, managerRating(m));
      commit(r.save);
      keepGame(r.result);
      return r.coins;
    }} onResult={(coins) => go({ at: "daily", daily, coins })} />;
  }
  if (screen.at === "match") {
    const { id, rival } = screen;
    // 종료 휘슬(또는 결과 바로보기)에서 바로 저장한다. 결과 화면을 새로고침하거나 다시 불려도 같은 경기 ID 라 한 번만 남는다.
    const record = (match: Match, acts: Act[]) => {
      const rating = managerRating(match);
      const settled = settle(save, snap, { id, us: match.score.home, them: match.score.away, rating, rival: { id: rival.id, name: match.away.name }, derby: rival.derby, week: snap.week, at: Date.now(), ...detailsOf(match, screen.match.home.formation) });
      commit(settled.save);
      live.clear();
      return { match, rival, settled, rating, start: screen.match, acts, homeId: save.team.id };
    };
    return <MatchView key={id} initial={screen.match} derby={rival.derby} tag={lastMatch(save)?.name ?? (bossOf(save.league.season) === rival.id ? "보스전" : leagueName(groupOf(save)))} snap={snap} onWhistle={record} onFormation={(formation) => commit({ ...save, formation })} onResult={(r) => go({ at: "result", ...r })} />;
  }
  if (screen.at === "result")
    return <Result {...screen} snap={snap} onNext={(id) => straight(save, id)} onAgain={(id) => scout(save, id)} onRivals={() => go({ at: "rivals" })} onHome={(to) => { setTab(to); go({ at: "tabs" }); }} />;

  return (
    <div className="shell">
      <header className="topbar">
        <h1 className="logo">{GAME_NAME}</h1>
        <span className="coins" aria-label={`코인 ${save.coins}`}><i aria-hidden />{save.coins.toLocaleString("ko-KR")}</span>
      </header>
      {!saved && <p className="warn" role="alert">이 브라우저가 저장을 막아서 창을 닫으면 기록이 사라져요. 시크릿 모드라면 일반 창에서 열어 주세요.</p>}
      {stopped && <p className="warn" role="status" data-stopped>중단된 경기는 전적에 반영되지 않았어요. <button className="linkbtn" onClick={() => setStopped(false)}>확인</button></p>}
      {denied && <p className="warn" role="status" data-denied>지금은 {save.team.name} 감독이에요. {save.unlocked[denied.id] ? `${eun(denied.name)} 홈의 "팀 바꾸기"에서 갈아탈 수 있어요.` : `${eun(denied.name)} 뽑기에서 데려오면 맡을 수 있어요.`} <button className="linkbtn" onClick={() => { setDenied(null); go({ at: "friendly", id: uuid(), a: denied, b: rivalsOf(snap, denied, 1)[0], match: friendly(denied, rivalsOf(snap, denied, 1)[0], Math.floor(Math.random() * 2 ** 31)) }); }}>친선경기로 지휘해 보기</button></p>}
      {account.state === "expired" && <p className="warn" role="status" data-expired>로그인이 끝났어요. 다시 로그인하면 이어서 저장돼요. <button className="linkbtn" onClick={() => join("login")}>로그인</button></p>}
      <main className="page">
        {tab === "home" && <Home pins={first.pins} fact={first.facts[0]?.title} save={save} snap={snap} commit={commit} onPlay={() => scout(save)} onRivals={() => go({ at: "rivals" })} onLeagues={() => go({ at: "leagues" })} onDaily={() => go({ at: "daily", daily: dailyOf(snap, Date.now(), first.pins), coins: 0 })} account={account} onRanking={() => go({ at: "ranking" })} onJoin={join} />}
        {tab === "gacha" && <Gacha save={save} snap={snap} commit={commit} />}
        {tab === "dex" && <Dex save={save} snap={snap} commit={commit} />}
        {tab === "records" && <Records save={save} profile={profile} onRename={rename} commit={commit} onPlay={() => scout(save)} onWipe={onWipe} account={account} onRanking={() => go({ at: "ranking" })} onJoin={join} />}
      </main>
      <Source snap={snap} />
      <nav className="tabs" aria-label="화면">
        {TABS.map(({ key, name, icon: I }) => (
          <button key={key} aria-current={tab === key ? "page" : undefined} onClick={() => { setTab(key); window.scrollTo(0, 0); }}>
            <I size={20} aria-hidden />
            {name}
          </button>
        ))}
      </nav>
    </div>
  );
}
