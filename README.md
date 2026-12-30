# 랭크몬 감독

> 점심시간에 동료와 유니클로냐 무신사냐로 말이 갈린 30대 직장인이, 폰을 꺼내 두 브랜드를 고르고 100판 결과로 바로 판가름하는 축구 감독 게임

**플레이:** https://wonkrw.com · **시연 영상:** https://www.youtube.com/watch?v=p3ntx3iWAiU · **데이터:** [GenRank.com](https://www.genrank.com) API v2

브랜드가 축구팀이 됩니다. AI 추천 순위에 오른 부문 하나가 선수 한 명이고, 순위 · 언급 수 · 참고한 사이트 수가 능력치입니다.

## 심사 조건별로 확인하는 곳

| 심사 조건 | 어디서 확인하나 | 주소나 파일 |
| --- | --- | --- |
| 출처 표시 | 모든 화면의 자료 옆과 맨 아래에 "출처: GenRank.com" | [wonkrw.com/brand/유니클로](https://wonkrw.com/brand/%EC%9C%A0%EB%8B%88%ED%81%B4%EB%A1%9C) · `src/site/parts.tsx`의 `From` |
| 측정 주 | 출처와 같은 줄에 "12월 27일 주 측정" | [wonkrw.com/finds](https://wonkrw.com/finds) · `src/game/ui/text.ts`의 `weekText` |
| 데이터 옆 GenRank 링크 | 자료 바로 아래에 "유니클로 GenRank 페이지", "캐주얼 의류 부문 GenRank 순위", "이 질문의 GenRank 페이지". 발견은 숫자 자체도 링크 | [wonkrw.com/category/products-fashion-casual](https://wonkrw.com/category/products-fashion-casual) · 주소를 만드는 곳 `src/game/links.ts` |
| 페이지별 제목 · 설명 · 공유 그림 | [아래 표](#페이지마다-다른-제목-설명-공유-그림)의 실제 값 | `generateMetadata`와 `opengraph-image.tsx`가 `src/app/brand/[name]/`, `category/[key]/`, `versus/[a]/[b]/`, `question/[slug]/`에 있음 |
| 브랜드별 주소 | `/brand/{브랜드}` 62개 | [wonkrw.com/brand/쿠팡](https://wonkrw.com/brand/%EC%BF%A0%ED%8C%A1) · `src/app/brand/[name]/page.tsx` |
| 부문별 주소 | `/category/{부문}` 50개 | [wonkrw.com/category/places-cafes](https://wonkrw.com/category/places-cafes) · `src/app/category/[key]/page.tsx` |
| 질문별 주소 | `/question/{질문}` 334개. 모두 [sitemap.xml](https://wonkrw.com/sitemap.xml)에 있음 | [wonkrw.com/question/basics-brands-offer-great-quality-affordable-prices-ko](https://wonkrw.com/question/basics-brands-offer-great-quality-affordable-prices-ko) · `src/app/question/[slug]/page.tsx` |
| 빈 결과 · 느린 응답 · API 오류 안내 | [아래 표](#비었거나-늦거나-실패했을-때-화면에-나오는-글)의 실제 문구 | `src/site/data.ts`의 `soon`, `src/site/parts.tsx`의 `Waiting`, `src/game/ui/DailyView.tsx`, `src/app/error.tsx` |
| 실행 방법 | [바로 아래](#실행-방법) | `package.json`, `.env.example` |
| 쓴 API 경로 | [아래 표](#쓴-genrankcom-api-경로) | `src/lib/genrank/client.ts`, `src/game/server.ts` |
| 반응형 코드 | [아래 표](#화면-폭마다-바뀌는-것) | `src/app/styles/hero.css` · `landing.css` · `tactic.css` |
| 발견의 근거 | 발견마다 수치, GenRank 링크, "이 서비스가 아니면 알 수 없던 이유" | [wonkrw.com/finds](https://wonkrw.com/finds) · `src/game/facts.ts` |
| 저장과 매주 갱신 | 응답을 PostgreSQL에 저장, 3시간마다 새 측정 확인 | `src/lib/genrank/cache.ts`, `src/lib/scheduler.ts` |
| API 키 보호 | 서버 환경변수 `GENRANK_API_KEY`로만 읽음 | `src/lib/genrank/client.ts` |

## 실행 방법

Node.js 20 이상과 PostgreSQL이 필요합니다.

```bash
npm install
cp .env.example .env        # DATABASE_URL, GENRANK_API_KEY 를 채웁니다
npx prisma migrate deploy
npm run refresh             # 이번 주 자료 받기(약 10분)
npm run dev                 # http://localhost:3000
```

운영은 `npm run build` 뒤 `npm start`, 검사는 `npm test`입니다.

## 쓴 GenRank.com API 경로

기본 주소 `https://www.genrank.com/api/v2`, 모든 요청에 `language=ko`.

| 경로 | 쓰는 곳 |
| --- | --- |
| `GET /runs` | 새 주 측정이 끝났는지 3시간마다 확인 |
| `GET /categories` | 부문마다 질문이 몇 개인지 |
| `GET /categories/{key}/rankings` | 순위 → 기본 능력치, 지난주 순위 → 컨디션 |
| `GET /categories/{key}/rankings?week=` | 지난 주들의 순위 → 주별 팀 전력 그래프 |
| `GET /categories/{key}/matrix` | AI별 언급 수 → 체력, AI 의견 갈림 지수 |
| `GET /categories/{key}/graph` | 참고한 사이트 수 → 패스 |
| `GET /categories/{key}/history` | 4주 전 순위 → 성장성(측정 방식이 같은 주만) |
| `GET /categories/{key}/questions` | AI에게 물은 질문 → 질문 화면의 주소 |
| `GET /questions/results` | 질문마다 AI가 꺼낸 브랜드와 횟수 |
| `GET /entities/{id}/overview` | 나온 질문 수 → 찬스, 함께 언급된 브랜드 → 케미 |

화면은 저장한 자료만 읽고 GenRank를 직접 부르지 않습니다. 지어낸 자료나 코드에 적어 둔 숫자는 없습니다.

## 누가, 언제 쓰나

- **사람:** 옷이나 앱 이야기가 나오면 꼭 한 브랜드를 편드는 30대 직장인.
- **순간:** 낮 12시 40분, 점심을 먹고 커피를 사러 가는 길. 동료와 "유니클로가 낫다", "무신사가 낫다"로 말이 갈렸을 때.
- **하는 일:** 폰을 꺼내 두 브랜드를 고르고 "붙여 보기"를 누릅니다. 100판 결과(36승 20무 44패)와 갈린 이유가 바로 나오고, 진 쪽이 커피를 삽니다. 억울하면 바로 아래 버튼으로 진 팀을 1분 동안 직접 지휘해 뒤집습니다.
- **다시 오는 이유:** 오늘의 경기와 전국 순위는 자정에, 팀 전력과 발견은 매주 바뀝니다.

## 여기서만 나오는 발견

2026-12-27 주에 [wonkrw.com/finds](https://wonkrw.com/finds)에 나온 것입니다. 부문을 가로지르고, 질문끼리 견주고, 팀끼리 붙여 봐야 나옵니다. 새 측정이 끝나면 저절로 바뀝니다.

| 발견과 수치 | 이 서비스가 아니면 알 수 없던 이유 | 근거 |
| --- | --- | --- |
| **애슬레저 1위 안다르, 묻는 말을 바꾸면 22번이 5번으로 줄어요** AI에게 “요가복이나 필라테스복 브랜드 추천해 줘”라고 물으면 안다르가 24번 중 22번 나와요. 같은 부문에서 “남자 헬스 운동복 브랜드 추천해 줘”라고 물으면 24번 중 5번뿐이고, 그 자리에는 나이키가 23번 나왔어요. | 애슬레저 부문의 질문을 모두 펼치고 같은 브랜드가 나온 횟수를 질문끼리 견줘야 보여요. 순위표에는 “애슬레저 1위” 하나만 적혀 있어요. | [첫 질문의 GenRank 페이지](https://www.genrank.com/ko-kr/q/fashion-activewear-best-yoga-pilates) · [바꾼 질문의 GenRank 페이지](https://www.genrank.com/ko-kr/q/fashion-activewear-best-gym-wear-2) · [애슬레저 부문 GenRank 순위](https://www.genrank.com/ko-kr/c/products-fashion-activewear) · [안다르 GenRank 페이지](https://www.genrank.com/ko-kr/e/%EC%95%88%EB%8B%A4%EB%A5%B4) |
| **은행 2위 토스뱅크, 묻는 말을 바꾸면 23번이 6번으로 줄어요** AI에게 “모임통장 만들기 좋은 은행 추천해 줘”라고 물으면 토스뱅크가 24번 중 23번 나와요. 같은 부문에서 “예적금 금리 높은 은행 추천해 줘”라고 물으면 24번 중 6번뿐이고, 그 자리에는 전북은행이 18번 나왔어요. | 은행 부문의 질문을 모두 펼치고 같은 브랜드가 나온 횟수를 질문끼리 견줘야 보여요. 순위표에는 “은행 2위” 하나만 적혀 있어요. | [첫 질문의 GenRank 페이지](https://www.genrank.com/ko-kr/q/financial-banks-best-general-3) · [바꾼 질문의 GenRank 페이지](https://www.genrank.com/ko-kr/q/financial-banks-transactional-general) · [은행 부문 GenRank 순위](https://www.genrank.com/ko-kr/c/services-financial-banks) · [토스뱅크 GenRank 페이지](https://www.genrank.com/ko-kr/e/%ED%86%A0%EC%8A%A4%EB%B1%85%ED%81%AC) |
| **1위 부문이 하나도 없는 Claude가 24팀 중 2위** 24팀이 서로 100판씩 붙은 표에서 Claude는 2위예요. 그런데 부문 순위에서는 AI 어시스턴트 2위가 가장 높아요. | 24팀을 서로 100판씩 붙인 표는 이 게임에만 있어요. 부문 50개의 순위를 하나씩 봐서는 1위가 없는 이름으로만 보여요. | [Claude GenRank 페이지](https://www.genrank.com/ko-kr/e/claude-2) · [AI 어시스턴트 부문 GenRank 순위](https://www.genrank.com/ko-kr/c/software-ai-assistants) |
| **AI 의견이 가장 갈린 브랜드는 Claude, 갈림 지수 75** AI 글쓰기 도구를 물으면 Gemini 3.5 Flash-Lite는 20번 중 20번, GPT-6 Luna는 20번 중 5번 Claude 이름을 꺼냈어요. | 브랜드 62팀이 오른 모든 부문에서 AI별 언급률 차이를 재고 줄을 세워야 누가 가장 갈렸는지 나와요. | [AI 글쓰기 도구 부문 GenRank 순위](https://www.genrank.com/ko-kr/c/software-ai-writing) · [Claude GenRank 페이지](https://www.genrank.com/ko-kr/e/claude-2) |
| **전력 71 ChatGPT가 전력 77 무신사 스탠다드를 잡아요** 전력은 6 낮은데 100판에 82번 이겨요. 찬스 96 대 85로 가장 크게 앞서요. | 두 팀을 직접 100판 붙여 봐야 나오는 결과예요. 두 브랜드의 부문 순위만 나란히 보면 거꾸로 예상하게 돼요. | [ChatGPT GenRank 페이지](https://www.genrank.com/ko-kr/e/chatgpt-2) · [무신사 스탠다드 GenRank 페이지](https://www.genrank.com/ko-kr/e/%EB%AC%B4%EC%8B%A0%EC%82%AC-%EC%8A%A4%ED%83%A0%EB%8B%A4%EB%93%9C) |
| **쇼핑 앱 1위 쿠팡, 택배에서는 49위** 같은 이름인데 쇼핑 앱 부문에서는 맨 위, 택배 부문에서는 49위예요. AI 답에 나온 횟수도 58번과 3번으로 갈려요. | 부문 50개를 가로질러 같은 이름을 찾아 맞대야 보여요. 택배 부문만 보면 그저 49위예요. | [쇼핑 앱 부문 GenRank 순위](https://www.genrank.com/ko-kr/c/software-ecommerce-shopping) · [택배 부문 GenRank 순위](https://www.genrank.com/ko-kr/c/services-logistics-courier) · [쿠팡 GenRank 페이지](https://www.genrank.com/ko-kr/e/%EC%BF%A0%ED%8C%A1) |

나머지 3개도 같은 주소에 있습니다. 고르는 조건은 `src/game/facts.ts`에 있고, 조건에 맞는 것이 없으면 그 발견은 빠집니다.

## 페이지마다 다른 제목, 설명, 공유 그림

서버가 그린 첫 HTML의 `<title>`, `<meta name="description">`, `og:image`에 들어 있는 실제 값입니다.

| 화면 | 주소 | 제목 | 설명 | 공유 그림 |
| --- | --- | --- | --- | --- |
| 브랜드 | [wonkrw.com/brand/유니클로](https://wonkrw.com/brand/%EC%9C%A0%EB%8B%88%ED%81%B4%EB%A1%9C) | 유니클로 팀 전력 71, AI가 8개 부문에서 떠올린 브랜드 \| 랭크몬 감독 | 유니클로의 가장 높은 순위는 캐주얼 의류 1위. 부문별 순위와 AI 언급 수로 만든 선수단을 보고 바로 붙여 보세요. 출처: GenRank.com | [그림](https://wonkrw.com/brand/%EC%9C%A0%EB%8B%88%ED%81%B4%EB%A1%9C/opengraph-image) |
| 부문 | [wonkrw.com/category/products-fashion-casual](https://wonkrw.com/category/products-fashion-casual) | 캐주얼 의류, AI가 떠올린 브랜드 순위 \| 랭크몬 감독 | 유니클로 1위, 무신사 스탠다드 2위, 폴로 랄프 로렌 3위. AI 6곳에 180번 물은 결과로 만든 선수 능력치를 비교해 보세요. 출처: GenRank.com | [그림](https://wonkrw.com/category/products-fashion-casual/opengraph-image) |
| 맞대결 | [wonkrw.com/versus/유니클로/무신사-스탠다드](https://wonkrw.com/versus/%EC%9C%A0%EB%8B%88%ED%81%B4%EB%A1%9C/%EB%AC%B4%EC%8B%A0%EC%82%AC-%EC%8A%A4%ED%83%A0%EB%8B%A4%EB%93%9C) | 유니클로 대 무신사 스탠다드, 100판 붙이면 36승 20무 44패 \| 랭크몬 감독 | AI가 추천한 순위로 만든 팀끼리 붙였어요. 함께 오른 부문 8개의 순위와 승부가 갈린 이유까지. 출처: GenRank.com | [그림](https://wonkrw.com/versus/%EC%9C%A0%EB%8B%88%ED%81%B4%EB%A1%9C/%EB%AC%B4%EC%8B%A0%EC%82%AC-%EC%8A%A4%ED%83%A0%EB%8B%A4%EB%93%9C/opengraph-image) |
| 질문 | [wonkrw.com/question/basics-brands-offer-great-quality-affordable-prices-ko](https://wonkrw.com/question/basics-brands-offer-great-quality-affordable-prices-ko) | "합리적인 가격에 품질 좋은 베이직 브랜드는?" AI의 답에 나온 브랜드 \| 랭크몬 감독 | 무신사 스탠다드 24번 중 20번, 유니클로 24번 중 17번, 탑텐 24번 중 12번. AI에게 실제로 물은 질문과 자주 나온 브랜드를 보고, 팀으로 붙여 보세요. 출처: GenRank.com | [그림](https://wonkrw.com/question/basics-brands-offer-great-quality-affordable-prices-ko/opengraph-image) |
| 오늘의 경기 | [wonkrw.com/today](https://wonkrw.com/today) | 오늘의 경기 유니클로 대 나이키, 전국 감독 순위 \| 랭크몬 감독 | 누구나 같은 팀으로 같은 상대와 하루 한 판. 감독의 지휘만으로 갈리는 오늘의 순위를 보고, 계정 없이 바로 도전해 보세요. 출처: GenRank.com | [그림](https://wonkrw.com/today/opengraph-image) |

462개 주소를 모두 열어 제목이 하나도 겹치지 않는 것을 확인했습니다(`npm run audit`).

```tsx
// src/app/brand/[name]/page.tsx
export async function generateMetadata({ params }: PageProps<"/brand/[name]">) {
  …
  return meta(`${t.name} 팀 전력 ${teamPower(t)}, AI가 ${t.cards.length}개 부문에서 떠올린 브랜드`, `${t.name}의 가장 높은 순위는 ${c.catName} ${c.rank}위. …`, brandPath(t));
}
```

## 비었거나 늦거나 실패했을 때 화면에 나오는 글

| 상황 | 화면에 나오는 글 그대로 | 코드 |
| --- | --- | --- |
| DB 응답이 5초 넘게 늦거나 멈춤 | 마지막으로 읽은 자료로 계속 보여 주고, 그것도 없으면 "이번 주 자료를 불러오지 못했어요. 서버가 늦거나 GenRank.com 측정 자료를 아직 받지 못했어요. 잠시 뒤 새로고침하면 다시 읽어요." | `src/site/data.ts` `soon` · `kept`, `src/site/parts.tsx` `Waiting` |
| 처음 여는데 이번 주 자료가 없음 | "이번 주 팀 자료를 불러오고 있어요" | `src/game/ui/Game.tsx` |
| GenRank API가 멈추거나 한도를 넘음 | 저장한 자료로 계속하고 출처 줄에 "(새 측정 받는 중)" | `src/game/ui/bits.tsx` `Source` |
| 질문의 이번 주 답이 비어 있음 | "이 질문의 이번 주 답을 아직 받지 못했어요. 위의 GenRank.com 링크에서 볼 수 있어요." | `src/app/question/[slug]/page.tsx` |
| AI별 언급 수가 비어 있음 | "이번 주 AI별 언급 수를 아직 받지 못했어요. 자료가 오면 여기에 나와요." | `src/app/split/page.tsx` |
| 두 브랜드가 함께 오른 부문이 없음 | "두 브랜드가 함께 순위에 오른 부문은 없어요. 서로 다른 분야의 팀이 맞붙는 경기예요." | `src/app/versus/[a]/[b]/page.tsx` |
| 오늘의 순위에 아무도 없음 | "오늘 순위에 오른 감독이 아직 없어요. 끝까지 마치면 첫 기록이 돼요." | `src/game/ui/board.tsx` |
| 순위 서버가 10초 넘게 늦거나 끊김 | "순위를 불러오지 못했어요. 경기와 결과는 그대로예요."와 다시 불러오기 버튼 | `src/game/ui/DailyView.tsx` |
| 게임 코드를 받지 못함 | "게임을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 불러와 주세요. 저장된 기록은 그대로예요." | `src/game/ui/Game.tsx` |
| 화면을 그리다 멈춤 | "화면을 불러오지 못했어요. 잠시 문제가 생겼어요. 저장된 게임 기록은 그대로예요." | `src/app/error.tsx` |

```tsx
// src/site/parts.tsx: 자료를 읽지 못하면 화면 본문 대신 이것을 그립니다
<main …>{snap ? children : <Waiting />}</main>

export function Waiting() {
  return (
    <section role="alert" data-waiting>
      <h1 className="title-s">이번 주 자료를 불러오지 못했어요</h1>
      <p>서버가 늦거나 GenRank.com 측정 자료를 아직 받지 못했어요. 잠시 뒤 새로고침하면 다시 읽어요.</p>
      <Link className="btn" href="/">첫 화면으로</Link>
```

## 디자인

| ![첫 화면. 감독의 뒷모습 아래에 브랜드 고르는 칸 두 개와 붙여 보기 버튼 하나](docs/screens/landing-390.png) | ![맞대결. 36승 20무 44패 바로 아래에 억울하면 직접 지휘해서 뒤집기 버튼과 두 브랜드의 GenRank 페이지 링크](docs/screens/versus-390.png) | ![이번 주 발견. 신문 1면 같은 제호와 작전판 그림](docs/screens/finds-390.png) |
| --- | --- | --- |
| **첫 화면** | **맞대결** | **이번 주 발견** |

| ![경기 화면. 야간 경기장 위에 부문 이름표를 단 선수 열 명](docs/screens/match-390.png) | ![브랜드 화면의 주별 팀 전력 그래프. 79, 81, 81, 79](docs/screens/power-390.png) | ![오늘의 경기 전국 순위. 순위는 자동 검사가 만든 시험 참가자](docs/screens/today-390.png) |
| --- | --- | --- |
| **경기** | **주별 팀 전력** | **오늘의 전국 순위**(사진은 시험 참가자) |

- **색:** 야간 경기장의 검은 초록 바탕에, 금색은 이야기의 주인공 하나에만 씁니다. 그라데이션 배경, 이모지 아이콘, 유리 상자, 색 띠 카드는 없습니다.
- **모양:** 화면마다 실제로 있는 것 하나를 빌렸습니다. 발견은 신문 1면, 의견 갈림은 달리기 트랙, 순위는 전광판, 선발은 작전판입니다. 작전판과 그래프는 코드로 그린 SVG입니다(`src/game/ui/draw.tsx`).
- **순서:** 결과 → 바로 할 일 → 출처 → 이유. 맞대결은 승패 바로 아래에 다음 버튼이 있습니다.

### 화면 폭마다 바뀌는 것

브라우저에서 폭을 바꿔 가며 실제로 잰 값입니다. 휴대폰 폭에서는 `clamp`와 `minmax`로 글자와 칸이 이어서 커지고, 720 · 760 · 1000px에서 배치가 바뀝니다.

| 폭 | 첫 화면 이름 글자 | 브랜드 고르는 칸(2개 나란히) | 붙여 보기 버튼 | 발견 제호 글자 | 배치 |
| --- | --- | --- | --- | --- | --- |
| 320px | 51px | 127px씩 | 284×64px | 46px | 1단, 가로 넘침 없음 |
| 360px | 58px | 147px씩 | 324×64px | 52px | 1단 |
| 390px | 62px | 162px씩 | 354×64px | 57px | 1단 |
| 430px | 69px | 182px씩 | 394×64px | 62px | 1단 |
| 768px | 74px | 287px씩 | 604×64px | 104px | 본문 640px로 가운데, 경기 그림 430px, 게임 화면 520px와 양옆 흐린 경기장 |
| 1366px | 104px | 235px씩 | 500×64px | 104px | 첫 화면은 왼쪽 할 일 · 오른쪽 그림, 발견 2단, 맞대결은 결과를 왼쪽에 고정한 2단 |

```css
/* src/app/styles/tactic.css */
.masthead h1 { font: 400 clamp(46px, 14.5vw, 104px) / 1 var(--big); }
@media (min-width: 1000px) { .look-sheet { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); } }
/* src/app/styles/hero.css */
.picker { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); }
@media (min-width: 1000px) { .hero { grid-template-columns: minmax(0, 500px); text-align: left; } }
/* src/app/styles/landing.css */
@media (min-width: 720px) { .landing, .site { max-width: 640px; } }
```

**잰 값:** 다섯 휴대폰 폭에서 가로 넘침 0, 글자 대비 최저 6.8:1, 누르는 높이 44px 이상(`npm run e2e:design`). Lighthouse(2026-12-30, 휴대폰) 속도 88~99, 접근성 100, 검색 100. PC 속도 100.

## 자세한 설명

능력치 공식, 경기 계산, 순위 규칙, 읽는 API 필드, 계정과 저장, 조작 방지, 전체 검사 명령은 [docs/DETAILS.md](docs/DETAILS.md)에 있습니다. 작품 설명은 [docs/about.md](docs/about.md)입니다.

- **능력치 요약:** 기본 = `100 - (순위-1)*4`(55~99), 체력 = `50 + 언급률*50`, 패스 = 참고한 사이트 수, 찬스 = 나온 질문 비율, 컨디션 = 지난주와의 순위 차이. 없는 값은 지어내지 않고 뺍니다(`src/game/stats.ts`).
- **AI 도구:** 코드와 문서는 Claude Code(Anthropic)로, 선수와 경기장 그림은 CellCog로 만들었습니다. 게임이 실행되는 동안에는 AI 모델을 부르지 않습니다.
- 브랜드와 무관한 비공식 게임입니다. 능력치와 승패는 게임 규칙으로 계산한 값이며 브랜드의 품질을 뜻하지 않습니다.
