"use client";

import { useEffect, useState } from "react";
import { BookOpenCheck, House, Sparkles, Trophy } from "lucide-react";
import { GAME_NAME } from "../config";
import { createMatch, managerRating, type Match } from "../engine";
import { collectable, myTeam, newSave, parseSave, rivalFor, SAVE_KEY, settle, SNAP_KEY, startable, syncWeek, type Rival, type Save, type Settled } from "../save";
import type { BrandTeam, Snapshot } from "../stats";
import { Source } from "./bits";
import { Dex } from "./Dex";
import { Gacha } from "./Gacha";
import { Home } from "./Home";
import { MatchView } from "./MatchView";
import { PickTeam } from "./PickTeam";
import { Records } from "./Records";
import { Result } from "./Result";

type Tab = "home" | "gacha" | "dex" | "records";
const TABS: { key: Tab; name: string; icon: typeof House }[] = [
  { key: "home", name: "홈", icon: House },
  { key: "gacha", name: "뽑기", icon: Sparkles },
  { key: "dex", name: "도감", icon: BookOpenCheck },
  { key: "records", name: "기록", icon: Trophy },
];

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
    return true;
  } catch {
    return false;
  }
};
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
  return <Play snap={snap} fromServer={!!snapshot} />;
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

type Screen = { at: "pick" } | { at: "tabs" } | { at: "match"; match: Match; rival: Rival } | { at: "result"; match: Match; rival: Rival; settled: Settled; rating: number };

function Play({ snap, fromServer }: { snap: Snapshot; fromServer: boolean }) {
  const [save, setSave] = useState<Save | null>(() => {
    const raw = read(SAVE_KEY);
    const v = parseSave(raw);
    // 읽지 못한 저장본은 덮어쓰기 전에 따로 남겨 둔다.
    if (raw && !v) write(`${SAVE_KEY}.broken`, raw);
    return v && syncWeek(v, snap);
  });
  const [screen, setScreen] = useState<Screen>(() => ({ at: save ? "tabs" : "pick" }));
  const [tab, setTab] = useState<Tab>("home");
  const [saved, setSaved] = useState(true);

  const commit = (next: Save) => {
    setSave(next);
    setSaved(write(SAVE_KEY, JSON.stringify(next)));
  };
  useEffect(() => {
    if (fromServer) write(SNAP_KEY, JSON.stringify(snap));
    if (save) write(SAVE_KEY, JSON.stringify(save));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 열었을 때 한 번: 새 주 자료를 저장본에 반영
  }, []);

  const go = (s: Screen) => {
    setScreen(s);
    window.scrollTo(0, 0);
  };
  const kickoff = (v: Save) => {
    const rival = rivalFor(snap, v, Math.random);
    go({ at: "match", rival, match: createMatch(myTeam(v), rival.team, Math.floor(Math.random() * 2 ** 31)) });
  };
  const choose = (t: BrandTeam) => {
    const v = newSave(snap, t, Date.now());
    commit(v);
    return v;
  };

  if (screen.at === "pick" || !save) return <PickTeam snap={snap} onChoose={choose} onPlay={kickoff} />;
  if (screen.at === "match") {
    const { rival } = screen;
    const finish = (match: Match) => {
      const rating = managerRating(match);
      const settled = settle(save, { us: match.score.home, them: match.score.away, rating, rival: match.away.name, derby: rival.derby, week: snap.week, at: Date.now() });
      commit(settled.save);
      go({ at: "result", match, rival, settled, rating });
    };
    return <MatchView initial={screen.match} rival={rival} tier={save.league.tier} snap={snap} onEnd={finish} />;
  }
  if (screen.at === "result")
    return <Result {...screen} snap={snap} onAgain={() => kickoff(save)} onHome={(to) => { setTab(to); go({ at: "tabs" }); }} />;

  return (
    <div className="shell">
      <header className="topbar">
        <h1 className="logo">{GAME_NAME}</h1>
        <span className="coins" aria-label={`코인 ${save.coins}`}><i aria-hidden />{save.coins.toLocaleString("ko-KR")}</span>
      </header>
      {!saved && <p className="warn" role="alert">이 브라우저가 저장을 막아서 창을 닫으면 기록이 사라져요. 시크릿 모드라면 일반 창에서 열어 주세요.</p>}
      <main className="page">
        {tab === "home" && <Home save={save} snap={snap} commit={commit} onPlay={() => kickoff(save)} />}
        {tab === "gacha" && <Gacha save={save} snap={snap} commit={commit} />}
        {tab === "dex" && <Dex save={save} snap={snap} commit={commit} />}
        {tab === "records" && <Records save={save} />}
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
