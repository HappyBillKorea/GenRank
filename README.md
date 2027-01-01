# 랭크몬 감독

> 순위표를 읽는 대신, AI가 브랜드를 보는 눈이 선수 능력치가 되고 그 팀을 내가 직접 지휘해 승패를 바꾸는 축구 감독 게임. 점심시간에 동료와 유니클로냐 무신사냐로 갈린 30대 직장인이 폰을 꺼내 1분 만에 판가름합니다.

**플레이** https://wonkrw.com · **시연 영상** https://www.youtube.com/watch?v=p3ntx3iWAiU · **데이터** [GenRank.com](https://www.genrank.com) API v2

**이런 것도 됩니다.** AI가 "캐주얼 의류 1위"라고 답한 유니클로는 능력치 99의 공격수를 얻고, AI가 이름을 자주 꺼낼수록 그 선수는 지치지 않습니다. 순위를 표나 챗봇으로 보여 주면 같은 브랜드에 누구나 같은 답을 받지만, 여기서는 **같은 두 브랜드라도 내 지시에 따라 결과가 달라집니다.** 가만히 두면 유니클로가 0:3으로 지는 판이, 30분에 수비형으로 한 번 바꾸면 2:1 승리가 됩니다. 그래서 다른 참가작과 같은 결과를 주지 않습니다.

## 실행 방법

```bash
npm install                 # Node.js 20 이상, PostgreSQL
cp .env.example .env        # DATABASE_URL, GENRANK_API_KEY
npx prisma migrate deploy
npm run refresh             # 이번 주 자료 받기(약 10분)
npm run dev                 # http://localhost:3000
```

## 쓴 GenRank.com API 경로

기본 주소 `https://www.genrank.com/api/v2` (`src/game/server.ts`). 응답은 DB에 저장하고 3시간마다 새 측정을 확인합니다.

- `GET /runs` 새 주 측정이 끝났는지
- `GET /categories` 부문별 질문 수
- `GET /categories/{key}/rankings` 순위 → 기본 능력치, `?week=` 주별 전력 그래프
- `GET /categories/{key}/matrix` AI별 언급 수 → 체력, 의견 갈림
- `GET /categories/{key}/graph` 참고한 사이트 수 → 패스
- `GET /categories/{key}/history` 4주 전 순위 → 성장성
- `GET /categories/{key}/questions` · `GET /questions/results` 질문과 답에 나온 브랜드
- `GET /entities/{id}/overview` 나온 질문 수 → 찬스

## 비었거나 늦거나 실패했을 때 화면에 나오는 글

| 상황 | 화면에 나오는 글 | 코드 |
| --- | --- | --- |
| 답이 비어 있음 ([실제 화면](https://wonkrw.com/question/ai-live-interpretation-for-meetings)) | "이 질문의 이번 주 답을 아직 받지 못했어요" | `src/app/question/[slug]/page.tsx` |
| 같은 브랜드를 고름 ([실제 화면](https://wonkrw.com/versus?a=유니클로&b=유니클로)) | "서로 다른 두 브랜드를 골라 주세요" | `src/app/versus/page.tsx` |
| 오늘 순위가 비어 있음 | "오늘 순위에 오른 감독이 아직 없어요. 끝까지 마치면 첫 기록이 돼요." | `src/game/ui/board.tsx` |
| DB가 5초 넘게 늦음 | 마지막 자료로 계속. 없으면 "이번 주 자료를 불러오지 못했어요" | `src/site/data.ts`, `parts.tsx` |
| 순위 서버가 10초 넘게 늦거나 끊김 | "순위를 불러오지 못했어요"와 다시 불러오기 버튼 | `src/game/ui/DailyView.tsx` |
| GenRank API 오류 · 한도 초과 | 저장한 자료로 계속하고 "(새 측정 받는 중)" | `src/game/ui/bits.tsx` |
| 게임 코드를 못 받음 · 그리다 멈춤 | "게임을 불러오지 못했어요" · "화면을 불러오지 못했어요" | `Game.tsx`, `src/app/error.tsx` |

## 페이지마다 다른 제목, 설명, 공유 그림

`src/app/brand/[name]`, `category/[key]`, `versus/[a]/[b]`, `question/[slug]`에 각각 `generateMetadata`와 `opengraph-image.tsx`가 있습니다. 첫 HTML의 실제 값입니다.

- **브랜드** https://wonkrw.com/brand/유니클로
  제목 "유니클로 팀 전력 71, AI가 8개 부문에서 떠올린 브랜드" · 설명 "유니클로의 가장 높은 순위는 캐주얼 의류 1위. …" · [공유 그림](https://wonkrw.com/brand/유니클로/opengraph-image)
- **부문** https://wonkrw.com/category/products-fashion-casual
  제목 "캐주얼 의류, AI가 떠올린 브랜드 순위" · 설명 "유니클로 1위, 무신사 스탠다드 2위, 폴로 랄프 로렌 3위. …" · [공유 그림](https://wonkrw.com/category/products-fashion-casual/opengraph-image)
- **맞대결** https://wonkrw.com/versus/유니클로/무신사-스탠다드
  제목 "유니클로 대 무신사 스탠다드, 100판 붙이면 36승 20무 44패" · 설명 "AI가 추천한 순위로 만든 팀끼리 붙였어요. …" · [공유 그림](https://wonkrw.com/versus/유니클로/무신사-스탠다드/opengraph-image)

## 심사 조건별로 확인하는 곳

| 심사 조건 | 어디서 확인하나 | 주소나 파일 |
| --- | --- | --- |
| 브랜드 · 부문 · 질문별 주소 | 62개 · 50개 · 334개, 모두 [sitemap.xml](https://wonkrw.com/sitemap.xml)에 있음 | https://wonkrw.com/brand/쿠팡 |
| 출처와 측정 주 | 자료 바로 아래 "출처: GenRank.com · 12월 27일 주 측정" | `src/site/parts.tsx`의 `From` |
| 데이터 옆 GenRank 링크 | 같은 줄의 "유니클로 GenRank 페이지", "캐주얼 의류 부문 GenRank 순위" | https://wonkrw.com/brand/유니클로 |
| 발견의 근거 | 수치, 링크, "이 서비스가 아니면 알 수 없던 이유" | https://wonkrw.com/finds |
| 실제 승패 | 유니클로 36승 20무 무신사 스탠다드 44승. 가만히 두면 0:3, 30분에 수비형으로 바꾸면 2:1 | https://wonkrw.com |
| 결과 뒤 할 일 | "4위 마뗑킴에 바로 도전", "억울하면 직접 지휘해서 뒤집기", "결과 카드 공유" 버튼 | `src/game/ui/Result.tsx` |
| 다시 올 이유 | 날마다 바뀌는 경기와 전국 순위, 매주 바뀌는 능력치 | https://wonkrw.com/today |
| 반응형 코드 | `clamp`, `minmax`, 720 · 760 · 1000px 미디어 쿼리 | `src/app/styles/hero.css`, `landing.css`, `tactic.css` |
| API 키 보호 | 서버 환경변수로만 읽음 | `src/lib/genrank/client.ts` |

## 화면이 실제로 어떻게 생겼나

폭 390px, 높이 844px 휴대폰 화면을 브라우저로 잰 값입니다.

**색.** 야간 경기장 하나를 떠올리고 골랐습니다.

| 쓰임 | 값 | 까닭 |
| --- | --- | --- |
| 바탕 | `#0a120e` | 조명이 닿지 않는 밤 잔디의 검은 초록. 선수와 점수만 떠오르게 합니다 |
| 글자와 가장 중요한 버튼 | `#eef3ef` | 투광등의 흰빛. 바탕과 대비 16.9:1이고, 한 화면에 흰 버튼은 지금 할 일 하나입니다 |
| 강조 | `#e2b13c` | 우승컵의 금색. 이긴 점수, 1위, 근거 숫자처럼 꼭 봐야 할 것에만 씁니다. 대비 9.6:1 |
| 덧붙이는 글 | `#a3b3aa` | 출처와 설명. 대비 8.7:1 |
| 가는 선 | `#2b3b32` | 상자 대신 구역을 나누는 1px 선 |

**글꼴.** 제목과 숫자는 전광판 글씨처럼 굵은 Black Han Sans, 본문은 Pretendard입니다. 게임 이름 62px, 이긴 점수 64px, 맞대결 승무패 62px, 화면 제목 57px, 소제목 23px, 소개 문장 20px, 본문 16px(줄 높이 26px), 출처 12.5px입니다.

**여백.** 화면 양옆 18px, 구역과 구역 사이 40px, 구역 안의 항목 사이 12px, 붙어 있는 것끼리 8px. 주요 여백은 이 네 값에서 고릅니다(`src/app/styles/tokens.css`의 `--edge` `--section` `--in` `--near`).

**첫 화면을 위에서 아래로.** 스크롤 없이 보이는 것은 0~780px입니다.

1. 0~360px: 야간 경기장에 선 갑옷 선수 넷과, 그 앞에 등을 보이고 선 감독의 그림이 화면 폭을 꽉 채웁니다. 아래로 갈수록 바탕색에 잠깁니다.
2. 368px: 가운데에 흰 글씨로 "랭크몬 감독"(높이 62px).
3. 447px: 20px 굵은 소개 문장 네 줄.
4. 575px: 브랜드 고르는 칸 두 개가 "대"를 사이에 두고 나란히(각각 162×54px).
5. 641px: 흰 버튼 "붙여 보기"(354×64px, 글자 21px). 이 화면에서 유일한 흰 덩어리입니다.
6. 721px: 금색 글씨로 다시 올 이유 두 줄.
7. 792px부터: 실제 100판 결과. 왼쪽에 회색 40px "0 : 3 패배", 오른쪽에 금색 64px "2 : 1 승리"가 흰 선 사이에 마주 놓입니다.

**경기 화면.** 맨 위 89px가 점수판(점수 46px), 그 아래 482px가 원근감 있는 잔디 경기장입니다. 관중석 앞에서 갑옷 선수 열 명이 움직이고 선수마다 "10 청바지"처럼 등번호와 부문 이름표가 붙습니다. 우리 이름표 테두리는 금색, 상대는 흰색입니다. 엄지가 닿는 아래쪽에 46px 중계 한 줄, 58px 포메이션 버튼 셋, 58px 교체 · 배속 · 바로보기 버튼이 있습니다.

**맞대결 화면.** 두 선수가 마주 선 그림(210px) → 팀 이름 28px → 금색 62px "36승 20무 44패" → 76px 높이의 흰 버튼 "억울하면 직접 지휘해서 뒤집기" → 두 브랜드의 GenRank 링크 순서입니다. 여기까지 550px라 스크롤 없이 보입니다.

**휴대폰에서 쌓이는 방식.** 글과 그림은 모두 폭 354px 한 열입니다. 나란히 놓이는 것은 둘을 견주는 자리(브랜드 고르기, 가만히 둔 점수와 지시한 점수, 승부처의 두 선택)와 버튼 줄뿐입니다. 주요 버튼은 58~76px 높이에 글자 17~21px, 보조 버튼은 50px에 16px입니다.

**격자 카드가 아닌 이유.** 첫 화면의 팀 목록에는 상자도 배경색도 없습니다. 가는 선으로만 나눈 세 팀의 명단이고, 줄마다 다음이 다릅니다.

- 간판 선수 그림: 부문마다 다른 28종. 패션은 운동화 끈 투구, 가구는 나무 결 투구처럼 부문을 상징합니다.
- 간판 부문과 순위를 적은 문장: "간판 선수는 캐주얼 의류 1위. AI 6곳이 모두 떠올린 부문이 5개예요."
- 점: 점 하나가 실제 선수 한 명이고, 색은 그 선수의 순위 등급입니다. 팀마다 개수와 색 배열이 다릅니다.
- 전력 숫자(38px).

다른 화면도 저마다 모양이 다릅니다. 발견은 신문 1면(제호, 두 줄 선, 작전판 그림, 머리기사), AI 의견 갈림은 붉은 달리기 트랙, 감독 순위는 시상대, 기록은 전광판, 도감은 점선 빈칸이 있는 앨범입니다. 숫자는 상자에 넣지 않고 한 줄에 이어 적습니다.

## 실제 경기 결과

2026-12-27 주 자료로 게임과 같은 계산을 돌린 결과입니다. 오른쪽 세 칸은 100판 가운데 앞 팀이 홈에서 진 판을 **같은 난수로 다시 계산하면서 30분에 포메이션 하나만 바꾼** 것입니다(남은 두 포메이션 중 나은 쪽).

![첫 화면 아래의 실제 예시. 유니클로 36승, 무승부 20, 무신사 스탠다드 44승. 가만히 두면 0 대 3 패배, 30분에 수비형으로 바꾸면 2 대 1 승리](docs/screens/example-390.png)

| 대진 | 감독 없이 100판 | 한 판 평균 | 가만히 두면 | 지시 하나를 내리면 | 패배를 면한 판 |
| --- | --- | --- | --- | --- | --- |
| [유니클로 대 무신사 스탠다드](https://wonkrw.com/versus/%EC%9C%A0%EB%8B%88%ED%81%B4%EB%A1%9C/%EB%AC%B4%EC%8B%A0%EC%82%AC-%EC%8A%A4%ED%83%A0%EB%8B%A4%EB%93%9C) | 36승 20무 44패 | 2.8 : 3.1 | 0 : 3 패배 | 30분에 수비형으로 → **2 : 1 승리** | 28판 중 15판 |
| [유니클로 대 나이키](https://wonkrw.com/versus/%EC%9C%A0%EB%8B%88%ED%81%B4%EB%A1%9C/%EB%82%98%EC%9D%B4%ED%82%A4) | 44승 10무 46패 | 2.5 : 2.6 | 2 : 3 패배 | 30분에 균형형으로 → **3 : 2 승리** | 28판 중 10판 |
| [이케아 대 다이소](https://wonkrw.com/versus/%EC%9D%B4%EC%BC%80%EC%95%84/%EB%8B%A4%EC%9D%B4%EC%86%8C) | 83승 14무 3패 | 2.0 : 0.3 | - | - | 1판 중 0판 |
| [ChatGPT 대 Claude](https://wonkrw.com/versus/chatgpt-2/claude-2) | 44승 19무 37패 | 2.2 : 2.1 | 2 : 3 패배 | 30분에 수비형으로 → **3 : 2 승리** | 21판 중 3판 |
| [삼성 대 LG전자](https://wonkrw.com/versus/%EC%82%BC%EC%84%B1/lg%EC%A0%84%EC%9E%90) | 0승 18무 82패 | 0.1 : 1.8 | - | - | 40판 중 2판 |

같은 주에는 누가 계산해도 같은 숫자가 나옵니다(`src/game/versus.ts`, 확인하는 테스트 `tests/pages.test.ts`). 첫 화면 본문에는 유니클로 대 무신사 스탠다드의 숫자가 그대로 있습니다.

## 결과가 나온 뒤

단계마다 화면에 있는 버튼 하나로 이어집니다. 첫 화면, 맞대결, 경기 결과 화면에 같은 순서가 적혀 있습니다.

1. **결과 확인.** 점수, MVP, 감독 평점, 바뀐 리그 순위.
2. **바로 위 팀에 도전.** 결과 바로 아래의 흰 버튼 "4위 마뗑킴에 바로 도전". 누르면 화면을 옮기지 않고 다음 경기가 시작됩니다.
3. **억울하면 직접 지휘해 뒤집기.** 졌으면 같은 버튼이 "바로 재도전"이 됩니다. 맞대결에서는 승패 바로 아래 "억울하면 직접 지휘해서 뒤집기".
4. **결과 카드 공유.** "결과 카드 공유" 버튼이 점수와 감독 평점을 담은 1080×1350 그림을 휴대폰 공유 창으로 보냅니다.

## 누가, 언제 쓰나

- **사람:** 옷이나 앱 이야기가 나오면 꼭 한 브랜드를 편드는 30대 직장인.
- **순간:** 낮 12시 40분, 점심을 먹고 커피를 사러 가는 길. 동료와 "유니클로가 낫다", "무신사가 낫다"로 말이 갈렸을 때.
- **하는 일:** 폰을 꺼내 두 브랜드를 고르고 "붙여 보기"를 누릅니다. 100판 결과(36승 20무 44패)와 갈린 이유가 바로 나오고, 진 쪽이 커피를 삽니다. 억울하면 바로 아래 버튼으로 진 팀을 1분 동안 직접 지휘해 뒤집습니다.
- **다시 오는 이유:** 오늘의 경기는 날마다 바뀌고, 끝내면 전국 순위에 내 기록이 남고, 매주 새 측정이 나오면 선수 능력치가 바뀝니다.
- **내일 또 오면:** 새로 뽑은 두 팀의 경기와 0명에서 다시 시작하는 전국 순위표가 있고, 오늘의 1~3위는 "어제 최종 순위"로 걸려 있습니다.

## 여기서만 나오는 발견

2026-12-27 주에 [wonkrw.com/finds](https://wonkrw.com/finds)에 나온 것입니다. 부문을 가로지르고, 질문끼리 견주고, 팀끼리 붙여 봐야 나옵니다. 새 측정이 끝나면 저절로 바뀝니다.

| 발견과 수치 | 이 서비스가 아니면 알 수 없던 이유 | 근거 |
| --- | --- | --- |
| **애슬레저 1위 안다르, 묻는 말을 바꾸면 22번이 5번으로 줄어요** AI에게 “요가복이나 필라테스복 브랜드 추천해 줘”라고 물으면 안다르가 24번 중 22번 나와요. 같은 부문에서 “남자 헬스 운동복 브랜드 추천해 줘”라고 물으면 24번 중 5번뿐이고, 그 자리에는 나이키가 23번 나왔어요. | 애슬레저 부문의 질문을 모두 펼치고 같은 브랜드가 나온 횟수를 질문끼리 견줘야 보여요. 순위표에는 “애슬레저 1위” 하나만 적혀 있어요. | [첫 질문의 GenRank 페이지](https://www.genrank.com/ko-kr/q/fashion-activewear-best-yoga-pilates) · [바꾼 질문의 GenRank 페이지](https://www.genrank.com/ko-kr/q/fashion-activewear-best-gym-wear-2) · [애슬레저 부문 GenRank 순위](https://www.genrank.com/ko-kr/c/products-fashion-activewear) · [안다르 GenRank 페이지](https://www.genrank.com/ko-kr/e/%EC%95%88%EB%8B%A4%EB%A5%B4) |
| **은행 2위 토스뱅크, 묻는 말을 바꾸면 23번이 6번으로 줄어요** AI에게 “모임통장 만들기 좋은 은행 추천해 줘”라고 물으면 토스뱅크가 24번 중 23번 나와요. 같은 부문에서 “예적금 금리 높은 은행 추천해 줘”라고 물으면 24번 중 6번뿐이고, 그 자리에는 전북은행이 18번 나왔어요. | 은행 부문의 질문을 모두 펼치고 같은 브랜드가 나온 횟수를 질문끼리 견줘야 보여요. 순위표에는 “은행 2위” 하나만 적혀 있어요. | [첫 질문의 GenRank 페이지](https://www.genrank.com/ko-kr/q/financial-banks-best-general-3) · [바꾼 질문의 GenRank 페이지](https://www.genrank.com/ko-kr/q/financial-banks-transactional-general) · [은행 부문 GenRank 순위](https://www.genrank.com/ko-kr/c/services-financial-banks) · [토스뱅크 GenRank 페이지](https://www.genrank.com/ko-kr/e/%ED%86%A0%EC%8A%A4%EB%B1%85%ED%81%AC) |
| **1위 부문이 하나도 없는 Claude가 24팀 중 2위** 24팀이 서로 100판씩 붙은 표에서 Claude는 2위예요. 그런데 부문 순위에서는 AI 어시스턴트 2위가 가장 높아요. | 24팀을 서로 100판씩 붙인 표는 이 게임에만 있어요. 부문 50개의 순위를 하나씩 봐서는 1위가 없는 이름으로만 보여요. | [Claude GenRank 페이지](https://www.genrank.com/ko-kr/e/claude-2) · [AI 어시스턴트 부문 GenRank 순위](https://www.genrank.com/ko-kr/c/software-ai-assistants) |
| **AI 의견이 가장 갈린 브랜드는 Claude, 갈림 지수 75** AI 글쓰기 도구를 물으면 Gemini 3.5 Flash-Lite는 20번 중 20번, GPT-6 Luna는 20번 중 5번 Claude 이름을 꺼냈어요. | 브랜드 62팀이 오른 모든 부문에서 AI별 언급률 차이를 재고 줄을 세워야 누가 가장 갈렸는지 나와요. | [AI 글쓰기 도구 부문 GenRank 순위](https://www.genrank.com/ko-kr/c/software-ai-writing) · [Claude GenRank 페이지](https://www.genrank.com/ko-kr/e/claude-2) |

나머지 5개도 같은 주소에 있습니다. 고르는 조건은 `src/game/facts.ts`에 있고, 조건에 맞는 것이 없으면 그 발견은 빠집니다.

## 화면 사진과 반응형

| ![첫 화면. 감독의 뒷모습 아래에 브랜드 고르는 칸 두 개와 붙여 보기 버튼 하나](docs/screens/landing-390.png) | ![맞대결. 36승 20무 44패 바로 아래에 억울하면 직접 지휘해서 뒤집기 버튼과 두 브랜드의 GenRank 페이지 링크](docs/screens/versus-390.png) | ![이번 주 발견. 신문 1면 같은 제호와 작전판 그림](docs/screens/finds-390.png) |
| --- | --- | --- |
| **첫 화면** | **맞대결** | **이번 주 발견** |

| ![경기 화면. 야간 경기장 위에 부문 이름표를 단 선수 열 명](docs/screens/match-390.png) | ![브랜드 화면의 주별 팀 전력 그래프. 79, 81, 81, 79](docs/screens/power-390.png) | ![오늘의 경기 전국 순위. 순위는 자동 검사가 만든 시험 참가자](docs/screens/today-390.png) |
| --- | --- | --- |
| **경기** | **주별 팀 전력** | **오늘의 전국 순위**(사진은 시험 참가자) |

색, 글꼴, 여백, 배치는 위의 [화면이 실제로 어떻게 생겼나](#화면이-실제로-어떻게-생겼나)에 적었습니다. 작전판과 그래프는 코드로 그린 SVG입니다(`src/game/ui/draw.tsx`).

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
