// 이번 주 발견: 50개 부문을 가로질러 모아야 보이는 사실. 모두 저장한 측정값에서 세고, 조건에 맞는 것이 없으면 그 항목은 뺀다.
import { eun, ga, ieyo, wa } from "./ko";
import { LEAGUES, countIn, type LeagueKey } from "./leagues";
import { brandPath, categoryPath, genrankBrand, genrankCategory, versusPath } from "./links";
import { collectable, risersOf } from "./save";
import { teamsOf, type BrandTeam, type CardData, type Snapshot } from "./stats";

export type Fact = {
  key: string; title: string; body: string;
  /** 근거가 된 GenRank 페이지 */
  proof: { label: string; href: string }[];
  /** 이 사실을 보고 바로 할 일 */
  act: { label: string; href: string };
};
const cat = (c: CardData) => ({ label: `${c.label} 부문 순위`, href: genrankCategory(c.cat) });
const brand = (t: Pick<BrandTeam, "name" | "slug">) => { const href = genrankBrand(t.slug); return href ? [{ label: t.name, href }] : []; };
const per = (c: CardData) => Math.round((c.mentions / c.trials) * 100);
const names = (ts: BrandTeam[]) => (ts.length > 4 ? `${ts.slice(0, 4).map((t) => t.name).join(", ")} 등 ${ts.length}팀` : ts.map((t) => t.name).join(", "));

export function factsOf(s: Snapshot): Fact[] {
  const teams = collectable(s), by = teamsOf(s), out: Fact[] = [], cards = teams.flatMap((t) => t.cards).filter((c) => c.trials > 0);
  const team = (c: CardData) => by.get(c.teamId)!;

  // 1. 더 자주 불렸는데 순위는 낮은 짝
  const flips = cards.flatMap((a) => cards.filter((b) => b.cat === a.cat && a.rank < b.rank && b.rank <= 10 && b.mentions > a.mentions).map((b) => ({ a, b, gap: (b.mentions - a.mentions) / a.trials })));
  const flip = flips.sort((x, y) => y.gap - x.gap || x.a.rank - y.a.rank)[0];
  if (flip) {
    const { a, b } = flip;
    out.push({
      key: "flip", title: `더 자주 불린 건 ${b.team}, 순위가 높은 건 ${a.team}`,
      body: `${a.label} 부문에서 AI 답 ${a.trials}번 중 ${eun(b.team)} ${b.mentions}번, ${eun(a.team)} ${a.mentions}번 나왔어요. 그런데 순위는 ${a.team} ${a.rank}위, ${b.team} ${b.rank}위예요. 많이 불린 이름이 꼭 위에 있지는 않아요.`,
      proof: [cat(a), ...brand(team(a)), ...brand(team(b))], act: { label: `${a.team} 대 ${b.team} 붙여 보기`, href: versusPath(team(a), team(b)) },
    });
  }
  // 2. AI 끼리 의견이 가장 갈린 선수
  const split = cards.filter((c) => c.rank <= 15 && c.ai < c.aiTotal / 2 + 0.5).sort((x, y) => x.ai / x.aiTotal - y.ai / y.aiTotal || x.rank - y.rank)[0];
  if (split)
    out.push({
      key: "split", title: `AI ${split.aiTotal}곳 중 ${split.ai}곳만 아는 ${split.rank}위`,
      body: `${split.team}의 ${eun(`${split.label} 부문`)} ${split.rank}위인데, 이름을 꺼낸 AI는 ${split.aiTotal}곳 중 ${split.ai}곳뿐이에요. 어떤 AI에게 묻느냐에 따라 아예 못 볼 수도 있는 이름이에요.`,
      proof: [cat(split), ...brand(team(split))], act: { label: `${split.team} 선수단 보기`, href: brandPath(team(split)) },
    });
  // 3. 가장 여러 부문에 오른 브랜드와 1위가 가장 많은 브랜드
  const most = Math.max(...teams.map((t) => t.cards.length)), wide = teams.filter((t) => t.cards.length === most);
  const ones = (t: BrandTeam) => t.cards.filter((c) => c.rank === 1).length, top = Math.max(...teams.map(ones)), first = teams.filter((t) => ones(t) === top);
  if (top > 0)
    out.push({
      key: "wide", title: `많이 오른다고 1위가 많은 건 아니에요`,
      body: `${s.cats.length}개 부문 중 가장 많은 ${most}개에 오른 팀은 ${ieyo(names(wide))}. 1위가 가장 많은 팀은 ${names(first)}이고 ${top}개예요.${wide.some((t) => ones(t) === 0) ? ` ${eun(wide.find((t) => ones(t) === 0)!.name)} ${most}개 부문에 오르고도 1위가 없어요.` : ""}`,
      proof: [...new Map([...first, ...wide].map((t) => [t.id, t])).values()].slice(0, 4).flatMap(brand), act: { label: `${first[0].name} 선수단 보기`, href: brandPath(first[0]) },
    });
  // 4. 본업과 다른 분야에서 뜻밖에 이름이 나온 브랜드
  const home = LEAGUES.map((l) => l.key).filter((k): k is LeagueKey => k !== "open");
  const odd = teams.filter((t) => t.cards.length >= 4).flatMap((t) => {
    const main = home.map((k) => ({ k, n: countIn(t.cards, k) })).sort((a, b) => b.n - a.n)[0], away = t.cards.filter((c) => countIn([c], main.k) === 0);
    return main.n >= t.cards.length - 1 && away.length === 1 ? [{ t, c: away[0], main: LEAGUES.find((l) => l.key === main.k)!.name, n: main.n }] : [];
  }).sort((a, b) => a.c.rank - b.c.rank)[0];
  if (odd)
    out.push({
      key: "odd", title: `${odd.main} 브랜드 ${ga(odd.t.name)} ${odd.c.label} ${odd.c.rank}위`,
      body: `${eun(odd.t.name)} ${odd.t.cards.length}개 부문 중 ${odd.n}개가 ${odd.main} 분야예요. 그런데 AI는 ${odd.c.label} 질문에서도 이 이름을 꺼냈어요. 100번 물으면 ${Math.max(1, per(odd.c))}번쯤이에요.`,
      proof: [cat(odd.c), ...brand(odd.t)], act: { label: `${odd.t.name} 선수단 보기`, href: brandPath(odd.t) },
    });
  // 5. 한 주 사이 가장 많이 오른 선수
  const up = risersOf(s)[0];
  if (up)
    out.push({
      key: "up", title: `한 주 만에 ${up.prev! - up.rank}계단, ${up.team} ${up.label} 부문`,
      body: `지난주 ${up.prev}위에서 이번 주 ${up.rank}위로 올랐어요. 게임에서는 컨디션이 오른 급상승 선수로 나오고, 이번 주 동안 임대료가 반값이에요.`,
      proof: [cat(up), ...brand(team(up))], act: { label: `${up.label} 부문 순위 보기`, href: categoryPath(up.cat) },
    });
  // 6. 여러 부문에서 순위가 엇갈리는 라이벌
  const pairs = teams.flatMap((a, i) => teams.slice(i + 1).map((b) => {
    const other = new Map(b.cards.map((c) => [c.cat, c])), both = a.cards.filter((c) => other.has(c.cat)), ahead = both.filter((c) => c.rank < other.get(c.cat)!.rank).length;
    return { a, b, n: both.length, ahead, even: Math.min(ahead, both.length - ahead) };
  })).filter((p) => p.n >= 4 && p.even > 0).sort((x, y) => y.even / y.n - x.even / x.n || y.n - x.n)[0];
  if (pairs)
    out.push({
      key: "rival", title: `${pairs.n}개 부문에서 맞붙는 ${wa(pairs.a.name)} ${pairs.b.name}`,
      body: `두 브랜드가 함께 오른 ${pairs.n}개 부문에서 ${pairs.a.name}이(가) 앞선 곳은 ${pairs.ahead}개, ${pairs.b.name}이(가) 앞선 곳은 ${pairs.n - pairs.ahead}개예요. 한 부문만 봐서는 누가 위인지 말할 수 없는 사이예요.`.replaceAll(`${pairs.a.name}이(가)`, ga(pairs.a.name)).replaceAll(`${pairs.b.name}이(가)`, ga(pairs.b.name)),
      proof: [...brand(pairs.a), ...brand(pairs.b)], act: { label: `${pairs.a.name} 대 ${pairs.b.name} 붙여 보기`, href: versusPath(pairs.a, pairs.b) },
    });
  return out.map((f) => (f.proof.length ? f : { ...f, proof: [{ label: "GenRank.com", href: "https://www.genrank.com/ko-kr" }] }));
}
