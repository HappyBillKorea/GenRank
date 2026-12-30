"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpenCheck, House, Sparkles, Trophy } from "lucide-react";
import { GAME_NAME } from "../config";
import { weaknessOf, withPlan } from "../clutch";
import { dailyDone, dailyOf, settleDaily, type Daily } from "../daily";
import { createMatch, managerRating, type Match } from "../engine";
import { detailsOf, PROFILE_KEY, readProfile, uuid, type Profile } from "../records";
import { collectable, groupOf, myTeam, newSave, OLD_SAVE_KEY, openLeague, parseSave, rivalOf, SAVE_KEY, settle, SNAP_KEY, startable, syncWeek, type Loaded, squadOf, type Rival, type Save, type Settled } from "../save";
import { leagueName, type LeagueKey } from "../leagues";
import { bossOf, ladder } from "../season";
import type { BrandTeam, Snapshot } from "../stats";
import { LINK_KEY, useAccount } from "./account";
import { Source } from "./bits";
import { Dex } from "./Dex";
import { Gacha } from "./Gacha";
import { Brief, lastMatch } from "./Brief";
import { Broken } from "./Broken";
import { DailyView } from "./DailyView";
import { Home } from "./Home";
import { Join } from "./Join";
import { Leagues, Opponents } from "./League";
import { MatchView } from "./MatchView";
import { PickTeam } from "./PickTeam";
import { Ranking } from "./Ranking";
import { Records } from "./Records";
import { Result } from "./Result";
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

export default function App({ snapshot }: { snapshot: Snapshot | null }) {
  // 서버 자료가 없으면 이 기기에 남은 마지막 자료로 계속한다. 그것도 없으면 오류 화면.
  const [snap] = useState<Snapshot | null>(() => snapshot ?? localSnapshot());
  if (!snap || collectable(snap).length < 8 || startable(snap).length < 1)
    return <NotReady />;
  return <Load snap={snap} fromServer={!!snapshot} />;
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

type Screen = { at: "pick" } | { at: "tabs" } | { at: "rivals" } | { at: "leagues" } | { at: "brief"; rival: Rival } | { at: "daily"; daily: Daily; coins: number } | { at: "dailymatch"; daily: Daily } | { at: "ranking" } | { at: "account"; mode: "signup" | "login" } | { at: "match"; id: string; match: Match; rival: Rival } | { at: "result"; match: Match; rival: Rival; settled: Settled; rating: number };

// 진행 중인 경기 표시. 이 탭에서만 보여서 다른 탭의 경기를 중단으로 잘못 알리지 않는다.
const LIVE_KEY = "rankmon.live";
const live = {
  get: () => { try { return sessionStorage.getItem(LIVE_KEY); } catch { return null; } },
  set: (id: string) => { try { sessionStorage.setItem(LIVE_KEY, id); } catch { /* 저장이 막힌 브라우저 */ } },
  clear: () => { try { sessionStorage.removeItem(LIVE_KEY); } catch { /* 저장이 막힌 브라우저 */ } },
};
/** 새 저장본이 있으면 그것을, 없으면 예전 스키마의 저장본을 읽는다. */
const loadSave = (): Loaded => parseSave(read(SAVE_KEY) ?? read(OLD_SAVE_KEY));

/** 저장본을 읽어 게임을 연다. 깨졌으면 아무것도 덮어쓰지 않고 먼저 알린다. */
function Load({ snap, fromServer }: { snap: Snapshot; fromServer: boolean }) {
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
  return <Play key={round} snap={snap} fromServer={fromServer} loaded={loaded} onWipe={all} />;
}

function Play({ snap, fromServer, loaded, onWipe }: { snap: Snapshot; fromServer: boolean; loaded: Loaded; onWipe: (logout: boolean) => void }) {
  const [save, setSave] = useState<Save | null>(() => (loaded.kind === "ok" ? syncWeek(loaded.save, snap) : null));
  const [profile, setProfile] = useState<Profile>(() => {
    // 예전 저장본에서 옮겨 왔으면 처음 팀을 맡은 날이 시작일이다.
    const first = loaded.kind === "ok" ? Math.min(...Object.values(loaded.save.unlocked)) : Date.now();
    return readProfile(read(PROFILE_KEY), first);
  });
  const [screen, setScreen] = useState<Screen>(() => ({ at: save ? "tabs" : "pick" }));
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

  const join = (mode: "signup" | "login") => go({ at: "account", mode });
  const back = () => go({ at: save ? "tabs" : "pick" });
  if (screen.at === "account")
    return <Join key={screen.mode} mode={screen.mode} nickname={profile.nickname} account={account} onMode={(mode) => setScreen({ at: "account", mode })} onBack={back} onDone={(clear) => {
      if (clear) return onWipe(false);
      back();
    }} />;
  if (screen.at === "ranking") return <Ranking link={account.link} onBack={back} onJoin={() => join("signup")} />;
  if (screen.at === "pick" || !save) return <PickTeam snap={snap} onChoose={choose} onPlay={(v) => { const r = rivalOf(snap, v, ladder(v.league.season, v.team.name).target.id, Math.random); if (r) kickoff(v, r); }} onLogin={account.link ? null : () => join("login")} />;
  if (screen.at === "rivals") return <Opponents save={save} snap={snap} onPlay={(id) => scout(save, id)} onBack={back} onLeagues={() => go({ at: "leagues" })} />;
  if (screen.at === "leagues") return <Leagues save={save} onBack={back} onPick={(k: LeagueKey) => { commit(openLeague(save, snap, k)); go({ at: "rivals" }); }} />;
  if (screen.at === "brief") return <Brief save={save} rival={screen.rival} commit={commit} onStart={() => kickoff(save, screen.rival)} onBack={() => go({ at: "rivals" })} />;
  if (screen.at === "daily") return <DailyView daily={screen.daily} done={dailyDone(save, Date.parse(`${screen.daily.day}T00:00:00+09:00`))} fresh={screen.coins} onStart={() => go({ at: "dailymatch", daily: screen.daily })} onBack={back} />;
  if (screen.at === "dailymatch") {
    const { daily } = screen;
    return <MatchView key={daily.day} initial={daily.match} derby={daily.derby} tag="오늘의 경기" snap={snap} onWhistle={(m) => {
      const r = settleDaily(save, daily, m, managerRating(m));
      commit(r.save);
      return r.coins;
    }} onResult={(coins) => go({ at: "daily", daily, coins })} />;
  }
  if (screen.at === "match") {
    const { id, rival } = screen;
    // 종료 휘슬(또는 결과 바로보기)에서 바로 저장한다. 결과 화면을 새로고침하거나 다시 불려도 같은 경기 ID 라 한 번만 남는다.
    const record = (match: Match) => {
      const rating = managerRating(match);
      const settled = settle(save, snap, { id, us: match.score.home, them: match.score.away, rating, rival: { id: rival.id, name: match.away.name }, derby: rival.derby, week: snap.week, at: Date.now(), ...detailsOf(match, screen.match.home.formation) });
      commit(settled.save);
      live.clear();
      return { match, rival, settled, rating };
    };
    return <MatchView key={id} initial={screen.match} derby={rival.derby} tag={lastMatch(save)?.name ?? (bossOf(save.league.season) === rival.id ? "보스전" : leagueName(groupOf(save)))} snap={snap} onWhistle={record} onFormation={(formation) => commit({ ...save, formation })} onResult={(r) => go({ at: "result", ...r })} />;
  }
  if (screen.at === "result")
    return <Result {...screen} snap={snap} onAgain={(id) => scout(save, id)} onRivals={() => go({ at: "rivals" })} onHome={(to) => { setTab(to); go({ at: "tabs" }); }} />;

  return (
    <div className="shell">
      <header className="topbar">
        <h1 className="logo">{GAME_NAME}</h1>
        <span className="coins" aria-label={`코인 ${save.coins}`}><i aria-hidden />{save.coins.toLocaleString("ko-KR")}</span>
      </header>
      {!saved && <p className="warn" role="alert">이 브라우저가 저장을 막아서 창을 닫으면 기록이 사라져요. 시크릿 모드라면 일반 창에서 열어 주세요.</p>}
      {stopped && <p className="warn" role="status" data-stopped>중단된 경기는 전적에 반영되지 않았어요. <button className="linkbtn" onClick={() => setStopped(false)}>확인</button></p>}
      {account.state === "expired" && <p className="warn" role="status" data-expired>로그인이 끝났어요. 다시 로그인하면 이어서 저장돼요. <button className="linkbtn" onClick={() => join("login")}>로그인</button></p>}
      <main className="page">
        {tab === "home" && <Home save={save} snap={snap} commit={commit} onPlay={() => scout(save)} onRivals={() => go({ at: "rivals" })} onLeagues={() => go({ at: "leagues" })} onDaily={() => go({ at: "daily", daily: dailyOf(snap, Date.now()), coins: 0 })} account={account} onRanking={() => go({ at: "ranking" })} onJoin={join} />}
        {tab === "gacha" && <Gacha save={save} snap={snap} commit={commit} />}
        {tab === "dex" && <Dex save={save} snap={snap} commit={commit} />}
        {tab === "records" && <Records save={save} profile={profile} onRename={rename} commit={commit} onPlay={() => scout(save)} onWipe={onWipe} account={account} onRanking={() => go({ at: "ranking" })} onJoin={join} />}
      </main>
      <Source snap={snap} />
      <nav className="tabs" aria-label="화면">
        {TABS.map(({ key, name, icon: I }) => (
          <button key={key} aria-current={tab === key ? "page" : undefined} onClick={() => { setTab(key); window.scrollTo(0, 0); }}>
            <I size={24} aria-hidden />
            {name}
          </button>
        ))}
      </nav>
    </div>
  );
}
