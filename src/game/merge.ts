// 이 기기의 기록과 계정 기록을 합친다. 서버가 쓰지만 화면·DB 와 떨어진 순수 코드다.
import { fold, type Carry } from "./records";
import type { Save } from "./save";
import { playedOf } from "./season";

export type Merged = {
  /** 이 기기에서 계정으로 새로 들어간 경기 · 양쪽에 다 있던 경기 · 계정에서 이 기기로 온 경기 */
  added: number; same: number; fetched: number;
  /** 새로 합쳐진 해금 팀 */
  teams: number;
  /** 팀 · 리그를 이어 갈 쪽 */
  from: "account" | "device";
};
const ahead = (a: Save, b: Save) => a.league.tier - b.league.tier || a.league.season.no - b.league.season.no || playedOf(a.league.season) - playedOf(b.league.season);
const plus = (a: Carry, b: Carry): Carry => {
  const sum = (x: number | null, y: number | null) => (x == null || y == null ? null : x + y);
  return { win: a.win + b.win, draw: a.draw + b.draw, loss: a.loss + b.loss, us: sum(a.us, b.us), them: sum(a.them, b.them), best: Math.max(a.best, b.best) };
};
const games = (c: Carry) => c.win + c.draw + c.loss;

/**
 * 경기는 ID 로 합치고(누적 전적은 합친 기록에서 다시 센다), 해금 팀은 모두 모은다.
 * 내 팀 · 선발 · 임대 · 리그는 서로 맞물려 있어 섞지 않고, 리그가 더 앞선 쪽을 통째로 이어 간다. 코인은 많은 쪽이다.
 * guest: 처음 합치는 게스트 기록이면 경기별 기록이 없는 예전 합계도 더한다.
 */
export function mergeSaves(account: Save, device: Save, guest: boolean): { save: Save; info: Merged } {
  const has = new Set(account.matches.map((m) => m.id)), mine = new Set(device.matches.map((m) => m.id));
  const fresh = device.matches.filter((m) => !has.has(m.id));
  const all = [...account.matches, ...fresh].sort((a, b) => b.at - a.at);
  const carry = guest ? plus(account.carry, device.carry) : games(device.carry) > games(account.carry) ? device.carry : account.carry;
  const main = ahead(device, account) > 0 ? device : account;
  const daily = [account.daily, device.daily].filter((d) => d != null).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  const unlocked = { ...device.unlocked };
  for (const [id, at] of Object.entries(account.unlocked)) unlocked[id] = Math.min(at, unlocked[id] ?? at);
  return {
    save: { ...main, unlocked, coins: Math.max(account.coins, device.coins), freeDay: [account.freeDay, device.freeDay].filter((d) => d != null).sort().at(-1) ?? null, ...fold(all, carry), ...(daily ? { daily } : {}) },
    info: { added: fresh.length, same: device.matches.length - fresh.length, fetched: account.matches.filter((m) => !mine.has(m.id)).length, teams: Object.keys(device.unlocked).filter((id) => !account.unlocked[id]).length, from: main === device ? "device" : "account" },
  };
}
