// 이번 주 발견: 부문 순위 하나만 봐서는 안 보이는 사실. 모두 저장한 측정값과 경기 계산에서 세고, 조건에 맞는 것이 없으면 그 항목은 뺀다.
import { eul, eun, ga, ieyo } from "./ko";
import { countIn, LEAGUES, type LeagueKey } from "./leagues";
import { alike, saidOf } from "./asks";
import { brandPath, genrankBrand, genrankCategory, genrankQuestion } from "./links";
import { collectable, teamPower } from "./save";
import { teamsOf, type BrandTeam, type CardData, type Snapshot } from "./stats";
import { NO_EXTRA, type Extra } from "./table";
import { rivalsOf, versus, VERSUS_GAMES } from "./versus";
import { countOf, dividesOf, rateOf } from "./votes";
import type { Draw } from "./ui/draw";

export type Fact = {
  key: string; title: string; body: string;
  /** 근거 수치. 주소가 있으면 숫자 자체가 GenRank.com 의 그 자료로 가는 링크다 */
  nums: [name: string, value: string, href?: string][];
  /** 왜 의외인지 한 문장 */
  why: string;
  /** 이 서비스가 아니면 알 수 없던 이유. 어떤 자료를 가로질러 견줬는지 적는다 */
  only: string;
  /** 지난주와 달라진 점. 저장된 지난주 순위에서만 읽는다 */
  was: string;
  /** 근거가 된 GenRank 페이지 */
  proof: { label: string; href: string }[];
  /** 발견한 팀으로 바로 하는 경기 */
  play: { label: string; href: string };
  more: { label: string; href: string };
  teams: string[];
  /** 작전판에 그릴 것 */
  draw: Draw;
};

const cats = (...cs: CardData[]) => cs.map((c) => ({ label: `${c.label} 부문 GenRank 순위`, href: genrankCategory(c.cat) }));
const brands = (...ts: BrandTeam[]) => ts.flatMap((t) => { const href = genrankBrand(t.slug); return href ? [{ label: `${t.name} GenRank 페이지`, href }] : []; });
/** 지난주 순위와 견준 한 줄 */
const wasOf = (...cs: CardData[]) => cs.map((c) => (c.prev == null ? `${c.label} 지난주 기록 없음` : c.prev === c.rank ? `${c.label} ${c.rank}위 그대로` : `${c.label} ${c.prev}위에서 ${c.rank}위로`)).join(", ");
const said = (c: CardData) => `${c.trials}번 중 ${c.mentions}번`;
const play = (a: BrandTeam, b: BrandTeam) => ({ label: `${a.name} 감독으로 ${b.name}전 시작`, href: `/?a=${a.id}&b=${b.id}` });
const about = (t: BrandTeam) => ({ label: `${t.name} 선수단 보기`, href: brandPath(t) });

export function factsOf(s: Snapshot, extra: Extra = NO_EXTRA): Fact[] {
  const teams = collectable(s), by = teamsOf(s), cards = teams.flatMap((t) => t.cards).filter((c) => c.trials > 0), out: Fact[] = [];
  const team = (c: CardData) => by.get(c.teamId)!, foe = (t: BrandTeam) => rivalsOf(s, t, 1)[0], ones = (t: BrandTeam) => t.cards.filter((c) => c.rank === 1).length;
  const table = extra.table?.week === s.week ? extra.table : null, order = table?.rows.flatMap((r) => by.get(r.id) ?? []) ?? [];

  // 0. 부문 1위인데 묻는 말만 바꾸면 사라지는 브랜드
  const answers = extra.answers?.week === s.week ? extra.answers : null;
  const word = teams.flatMap((t) => t.cards.filter((c) => c.rank === 1).flatMap((c) => {
    const q = saidOf(t, c.cat, extra.asks ?? {}, answers), hi = q[0], least = q.at(-1);
    // 똑같이 안 나온 질문이 여럿이면, 첫 질문과 가장 비슷한 말로 물은 것을 고른다.
    const lo = least && q.filter((x) => x.n / x.trials === least.n / least.trials).sort((x, y) => alike(y.text, hi.text) - alike(x.text, hi.text) || (x.slug < y.slug ? -1 : 1))[0];
    return hi && lo && hi.n / hi.trials - lo.n / lo.trials >= 0.5 ? [{ t, c, hi, lo, gap: hi.n / hi.trials - lo.n / lo.trials }] : [];
  })).sort((a, b) => b.gap - a.gap || b.lo.top.n / b.lo.trials - a.lo.top.n / a.lo.trials || b.t.cards.length - a.t.cards.length || (a.c.id < b.c.id ? -1 : 1))[0];
  if (word) {
    const { t, c, hi, lo } = word, of = (x: typeof hi) => `${x.trials}번 중 ${x.n}번`;
    out.push({
      key: "word", title: `${c.label} 1위 ${t.name}, 묻는 말 한마디에 ${lo.n ? `${lo.n}번으로 줄어요` : "사라져요"}`,
      body: `AI에게 “${hi.text}”라고 물으면 ${ga(t.name)} ${of(hi)} 나와요. “${lo.text}”라고 물으면 ${lo.n ? `${of(lo)}뿐이에요` : `${lo.trials}번 물어도 한 번도 안 나와요`}. 그 자리에는 ${ga(lo.top.name)} ${lo.trials}번 중 ${lo.top.n}번 나왔어요.`,
      nums: [["첫 질문", of(hi), genrankQuestion(hi.slug)], ["바꾼 질문", of(lo), genrankQuestion(lo.slug)], ["부문 순위", `${c.label} 1위`, genrankCategory(c.cat)]],
      why: `“1위 브랜드”를 추천받고 싶어도 질문에 조건 하나를 붙이면 다른 이름이 나와서, 순위표만 믿으면 놓치게 돼요.`,
      proof: [{ label: "첫 질문의 GenRank 페이지", href: genrankQuestion(hi.slug) }, { label: "바꾼 질문의 GenRank 페이지", href: genrankQuestion(lo.slug) }, ...cats(c)], play: play(t, foe(t)), more: { label: `${ga(t.name)} 나오는 질문 모두 보기`, href: `${brandPath(t)}#words` }, teams: [t.id],
      only: `한 부문의 질문을 모두 펼쳐 같은 브랜드가 나온 횟수를 질문끼리 견줘야 보여요. 순위표 한 장에는 “${c.label} 1위”만 적혀 있어요.`, was: wasOf(c), draw: { k: "words", name: t.name, hi: { ask: hi.text, rate: hi.n / hi.trials, text: of(hi) }, lo: { ask: lo.text, rate: lo.n / lo.trials, text: of(lo) } },
    });
  }
  // 1. 1위 부문이 없는데 모두 붙여 보면 상위권인 팀
  const quiet = order.slice(0, 5).find((t) => ones(t) === 0);
  if (quiet) {
    const place = order.indexOf(quiet) + 1, best = quiet.cards[0], row = table!.rows.find((r) => r.id === quiet.id)!, below = order.slice(place).filter((t) => ones(t) >= 2).slice(0, 2);
    out.push({
      key: "quiet", title: `1위 부문이 하나도 없는 ${ga(quiet.name)} ${order.length}팀 중 ${place}위`,
      body: `${order.length}팀이 서로 ${VERSUS_GAMES}판씩 붙은 표에서 ${eun(quiet.name)} ${place}위예요. 그런데 부문 순위에서는 ${best.label} ${ga(`${best.rank}위`)} 가장 높아요.`,
      nums: [["전적", `${row.win}승 ${row.draw}무 ${row.loss}패`], ["1위 부문", "0개"], ["가장 높은 순위", `${best.label} ${best.rank}위`, genrankCategory(best.cat)]],
      why: below.length ? `1위 부문이 ${ones(below[0])}개나 있는 ${below.map((t) => t.name).join(", ")}보다 위라서 의외예요.` : "순위표 맨 위에 한 번도 없는 이름이라 의외예요.",
      proof: [...brands(quiet), ...cats(best)], play: play(quiet, below[0] ?? foe(quiet)), more: about(quiet), teams: [quiet.id], only: `${order.length}팀을 서로 ${VERSUS_GAMES}판씩 붙인 표는 이 게임에만 있어요. 부문 ${s.cats.length}개의 순위를 하나씩 봐서는 1위가 없는 이름으로만 보여요.`, was: wasOf(best), draw: { k: "table", n: order.length, at: place, name: quiet.name },
    });
  }
  // 2. AI 의견이 가장 갈린 브랜드
  const split = dividesOf(s, extra.votes)[0];
  if (split && split.d.index >= 20) {
    const { team: t, d } = split, hi = d.votes[0], lo = d.votes[d.votes.length - 1], none = d.votes.filter((x) => x.mentions === 0);
    out.push({
      key: "split", title: `AI 의견이 가장 갈린 브랜드는 ${t.name}, 갈림 지수 ${d.index}`,
      body: `${eul(d.card.label)} 물으면 ${eun(hi.name)} ${countOf(hi)}, ${eun(lo.name)} ${countOf(lo)} ${t.name} 이름을 꺼냈어요.${none.length > 1 ? ` 한 번도 꺼내지 않은 AI가 ${none.length}곳이에요.` : ""}`,
      nums: [["갈림 지수", `${d.index}`], [hi.name, countOf(hi), genrankCategory(d.card.cat)], [lo.name, countOf(lo), genrankCategory(d.card.cat)], ["부문 순위", `${d.card.label} ${d.card.rank}위`, genrankCategory(d.card.cat)]],
      why: none.length ? `${d.card.rank}위까지 오른 이름인데, 어떤 AI를 쓰느냐에 따라 추천에서 통째로 빠져서 의외예요.` : `같은 질문인데 AI를 바꾸면 이 이름을 볼 가능성이 ${d.index}%p나 달라져서 의외예요.`,
      proof: [...cats(d.card), ...brands(t)], play: play(t, foe(t)), more: { label: `${t.name}의 의견 갈림 보기`, href: `${brandPath(t)}#votes` }, teams: [t.id],
      only: `브랜드 ${teams.length}팀이 오른 모든 부문에서 AI별 언급률 차이를 재고 줄을 세워야 누가 가장 갈렸는지 나와요.`, was: wasOf(d.card), draw: { k: "lanes", hi: { name: hi.name, rate: rateOf(hi), text: countOf(hi) }, lo: { name: lo.name, rate: rateOf(lo), text: countOf(lo) } },
    });
  }
  // 3. 전력이 낮은 팀이 높은 팀을 크게 이기는 짝
  const turn = table?.upsets.find((u) => by.has(u.a) && by.has(u.b) && u.a !== quiet?.id);
  if (turn) {
    const a = by.get(turn.a)!, b = by.get(turn.b)!, v = versus(s, a, b), g = [...v.gauges].sort((p, q) => q.a - q.b - (p.a - p.b))[0];
    out.push({
      key: "upset", title: `전력 ${teamPower(a)} ${ga(a.name)} 전력 ${teamPower(b)} ${eul(b.name)} 잡아요`,
      body: `전력은 ${teamPower(b) - teamPower(a)} 낮은데 ${VERSUS_GAMES}판에 ${v.win}번 이겨요. ${g.name} ${g.a} 대 ${g.b}로 가장 크게 앞서요.`,
      nums: [[`${VERSUS_GAMES}판`, `${v.win}승 ${v.draw}무 ${v.loss}패`], ["전력", `${teamPower(a)} 대 ${teamPower(b)}`], [g.name, `${g.a} 대 ${g.b}`]],
      why: `전력은 부문 순위로만 정해지는데, ${eun(g.name)} ${g.why}에서 나와서 순위표만 보면 승부를 거꾸로 짚게 돼요.`,
      proof: brands(a, b).length ? brands(a, b) : cats(a.cards[0], b.cards[0]), play: play(a, b), more: { label: `${VERSUS_GAMES}판 결과 모두 보기`, href: `/versus?a=${a.id}&b=${b.id}` }, teams: [a.id, b.id],
      only: `두 팀을 직접 ${VERSUS_GAMES}판 붙여 봐야 나오는 결과예요. 두 브랜드의 부문 순위만 나란히 보면 거꾸로 예상하게 돼요.`, was: [a, b].map((t) => `${t.name} ${wasOf(t.cards[0])}`).join(", "), draw: { k: "upset", a: { name: a.name, power: teamPower(a) }, b: { name: b.name, power: teamPower(b) }, win: v.win },
    });
  }
  // 4. 한 부문 1위가 다른 부문에서는 맨 아래쪽
  const far = teams.filter((t) => t.cards[0].rank === 1 && t.cards.at(-1)!.trials > 0).sort((x, y) => y.cards.at(-1)!.rank - x.cards.at(-1)!.rank || y.cards.length - x.cards.length || (x.id < y.id ? -1 : 1))[0];
  if (far && far.cards.at(-1)!.rank >= 20) {
    const top = far.cards[0], low = far.cards.at(-1)!;
    out.push({
      key: "far", title: `${top.label} 1위 ${far.name}, ${low.label}에서는 ${low.rank}위`,
      body: `같은 이름인데 ${top.label} 부문에서는 맨 위, ${low.label} 부문에서는 ${low.rank}위예요. AI 답에 나온 횟수도 ${top.mentions}번과 ${low.mentions}번으로 갈려요.`,
      nums: [[`${top.label} 언급`, said(top), genrankCategory(top.cat)], [`${low.label} 언급`, said(low), genrankCategory(low.cat)], ["순위", `${top.rank}위 / ${low.rank}위`]],
      why: `한 분야에서 가장 먼저 떠오르는 이름도 분야가 바뀌면 AI가 거의 떠올리지 않는다는 뜻이라 의외예요.`,
      proof: [...cats(top, low), ...brands(far)], play: play(far, foe(far)), more: about(far), teams: [far.id], only: `부문 ${s.cats.length}개를 가로질러 같은 이름을 찾아 맞대야 보여요. ${low.label} 부문만 보면 그저 ${low.rank}위예요.`, was: wasOf(top, low), draw: { k: "ladders", left: { label: top.label, rank: top.rank }, right: { label: low.label, rank: low.rank } },
    });
  }
  // 5. 순위는 높은데 대부분의 질문에서 사라지는 브랜드
  const gone = cards.filter((c) => c.rank <= 7 && c.asked != null && c.questions >= 5 && c.asked < c.questions / 2).sort((x, y) => x.asked! / x.questions - y.asked! / y.questions || x.rank - y.rank)[0];
  if (gone)
    out.push({
      key: "gone", title: `${gone.label} ${gone.rank}위 ${gone.team}, 질문 ${gone.questions}개 중 ${gone.questions - gone.asked!}개에서는 사라져요`,
      body: `${gone.label} 부문 순위는 ${gone.rank}위인데, 이름이 나온 질문은 ${gone.questions}개 중 ${gone.asked}개뿐이에요. 나머지 ${gone.questions - gone.asked!}개에서는 나오지 않았어요.`,
      nums: [["나온 질문", `${gone.questions}개 중 ${gone.asked}개`, genrankCategory(gone.cat)], ["언급", said(gone), genrankCategory(gone.cat)], ["순위", `${gone.rank}위`, genrankCategory(gone.cat)]],
      why: "순위가 높으면 어떻게 물어도 나올 것 같지만, 몇몇 질문에서만 나오고도 이 순위라서 의외예요.",
      proof: [...cats(gone), ...brands(team(gone))], play: play(team(gone), foe(team(gone))), more: about(team(gone)), teams: [gone.teamId], only: `부문 ${s.cats.length}개의 상위권을 모두 모아, 순위와 나온 질문 수가 가장 어긋난 이름을 골랐어요. 순위만 봐서는 드러나지 않아요.`, was: wasOf(gone), draw: { k: "marks", n: gone.questions, on: gone.asked! },
    });
  // 6. 한 주 사이 가장 크게 움직인 선수
  const jump = cards.filter((c) => c.prev != null && Math.min(c.rank, c.prev) <= 15 && c.prev !== c.rank).sort((x, y) => Math.abs(y.prev! - y.rank) - Math.abs(x.prev! - x.rank) || x.rank - y.rank)[0];
  if (jump && Math.abs(jump.prev! - jump.rank) >= 3) {
    const n = Math.abs(jump.prev! - jump.rank), up = jump.prev! > jump.rank;
    out.push({
      key: "jump", title: `한 주 만에 ${n}계단 ${up ? "뛴" : "떨어진"} ${jump.team} ${jump.label}`,
      body: `지난주 ${jump.prev}위에서 이번 주 ${jump.rank}위로 ${up ? "올랐어요" : "내려갔어요"}. 게임에서는 컨디션이 ${up ? "올라" : "떨어져"} 경기력에 바로 반영돼요.`,
      nums: [["순위", `${jump.prev}위 → ${jump.rank}위`, genrankCategory(jump.cat)], ["언급", said(jump), genrankCategory(jump.cat)], ["언급한 AI", `${jump.aiTotal}곳 중 ${jump.ai}곳`]],
      why: `15위 안에 든 적 있는 이름 가운데 이번 주 가장 크게 움직였어요.`,
      proof: [...cats(jump), ...brands(team(jump))], play: play(team(jump), foe(team(jump))), more: about(team(jump)), teams: [jump.teamId], only: `부문 ${s.cats.length}개의 지난주와 이번 주를 모두 맞대어 가장 크게 움직인 하나를 골랐어요. 부문을 하나씩 열어서는 어디가 가장 컸는지 알 수 없어요.`, was: wasOf(jump), draw: { k: "jump", from: jump.prev!, to: jump.rank },
    });
  }
  // 7. 본업과 다른 분야에서 뜻밖에 순위가 높은 브랜드
  const home = LEAGUES.map((l) => l.key).filter((k): k is LeagueKey => k !== "open");
  const odd = teams.filter((t) => t.cards.length >= 4).flatMap((t) => {
    const main = home.map((k) => ({ k, n: countIn(t.cards, k) })).sort((a, b) => b.n - a.n)[0], away = t.cards.filter((c) => countIn([c], main.k) === 0);
    return main.n === t.cards.length - 1 && away[0]?.rank <= 10 ? [{ t, c: away[0], main: LEAGUES.find((l) => l.key === main.k)!.name, n: main.n }] : [];
  }).sort((a, b) => a.c.rank - b.c.rank)[0];
  if (odd)
    out.push({
      key: "odd", title: `${odd.main} 브랜드 ${ga(odd.t.name)} ${odd.c.label} ${odd.c.rank}위`,
      body: `${eun(odd.t.name)} 순위에 오른 ${odd.t.cards.length}개 부문 중 ${odd.n}개가 ${odd.main} 분야예요. 나머지 하나가 ${ieyo(odd.c.label)}.`,
      nums: [[`${odd.c.label} 순위`, `${odd.c.rank}위`, genrankCategory(odd.c.cat)], ["언급", said(odd.c), genrankCategory(odd.c.cat)], [`${odd.main} 부문`, `${odd.n}개`]],
      why: `주로 불리는 분야가 아닌 곳에서 오히려 ${odd.c.rank === odd.t.cards[0].rank ? "가장 높은 순위예요" : "10위 안에 들었어요"}.`,
      proof: [...cats(odd.c), ...brands(odd.t)], play: play(odd.t, foe(odd.t)), more: about(odd.t), teams: [odd.t.id], only: `한 브랜드가 오른 부문을 모두 모아 어느 분야의 이름인지 가려낸 뒤에야 보여요. ${odd.c.label} 부문만 보면 ${odd.c.rank}위인 이름일 뿐이에요.`, was: wasOf(odd.c), draw: { k: "away", n: odd.n, main: odd.main, other: odd.c.label, rank: odd.c.rank },
    });
  return out;
}
