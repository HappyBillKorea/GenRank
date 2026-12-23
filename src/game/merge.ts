// 이 기기의 기록과 계정 기록을 합친다. 서버가 쓰지만 화면·DB 와 떨어진 순수 코드다.
import { fold, type Carry } from "./records";
import { groupOf, leaguesOf, type League, type Save } from "./save";
import type { LeagueKey } from "./leagues";
import { playedOf } from "./season";

export type Merged = {
  /** 이 기기에서 계정으로 새로 들어간 경기 · 양쪽에 다 있던 경기 · 계정에서 이 기기로 온 경기 */
  added: number; same: number; fetched: number;
  /** 새로 합쳐진 해금 팀 */
  teams: number;
  /** 팀 · 리그를 이어 갈 쪽 */
  from: "account" | "device";
};
const ahead = (a: League, b: League) => a.tier - b.tier || a.season.no - b.season.no || playedOf(a.season) - playedOf(b.season);
/** 모든 리그의 진행을 더한 값. 어느 쪽 팀을 이어 갈지 정한다. */
const progress = (v: Save) => Object.values(leaguesOf(v)).reduce((n, l) => n + l.tier * 10_000 + l.season.no * 100 + playedOf(l.season), 0);
const plus = (a: Carry, b: Carry): Carry => {
  const sum = (x: number | null, y: number | null) => (x == null || y == null ? null : x + y);
  return { win: a.win + b.win, draw: a.draw + b.draw, loss: a.loss + b.loss, us: sum(a.us, b.us), them: sum(a.them, b.them), best: Math.max(a.best, b.best) };
};
const games = (c: Carry) => c.win + c.draw + c.loss;

/**
 * 경기는 ID 로 합치고(누적 전적은 합친 기록에서 다시 센다), 해금 팀은 모두 모은다.
 * 리그는 카테고리마다 더 앞선 쪽을 고른다. 내 팀 · 선발 · 임대는 서로 맞물려 있어 섞지 않고, 전체 진행이 앞선 쪽을 이어 간다. 코인은 많은 쪽이다.
 * guest: 처음 합치는 게스트 기록이면 경기별 기록이 없는 예전 합계도 더한다.
 */
export function mergeSaves(account: Save, device: Save, guest: boolean): { save: Save; info: Merged } {
  const has = new Set(account.matches.map((m) => m.id)), mine = new Set(device.matches.map((m) => m.id));
  const fresh = device.matches.filter((m) => !has.has(m.id));
  const all = [...account.matches, ...fresh].sort((a, b) => b.at - a.at);
  const carry = guest ? plus(account.carry, device.carry) : games(device.carry) > games(account.carry) ? device.carry : account.carry;
  const main = progress(device) > progress(account) ? device : account;
  const leagues = { ...leaguesOf(account) };
  for (const [k, l] of Object.entries(leaguesOf(device)) as [LeagueKey, League][]) if (!leagues[k] || ahead(l, leagues[k]) > 0) leagues[k] = l;
  const { [groupOf(main)]: league, ...parked } = leagues;
  const daily = [account.daily, device.daily].filter((d) => d != null).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  const unlocked = { ...device.unlocked };
  for (const [id, at] of Object.entries(account.unlocked)) unlocked[id] = Math.min(at, unlocked[id] ?? at);
  return {
    save: { ...main, league: league!, parked, unlocked, coins: Math.max(account.coins, device.coins), freeDay: [account.freeDay, device.freeDay].filter((d) => d != null).sort().at(-1) ?? null, ...fold(all, carry), ...(daily ? { daily } : {}) },
    info: { added: fresh.length, same: device.matches.length - fresh.length, fetched: account.matches.filter((m) => !mine.has(m.id)).length, teams: Object.keys(device.unlocked).filter((id) => !account.unlocked[id]).length, from: main === device ? "device" : "account" },
  };
}
