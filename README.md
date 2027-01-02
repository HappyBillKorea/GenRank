# 랭크몬 감독

**AI 추천 순위가 선수 능력치가 되고, 감독인 내가 작전을 바꿔 승패를 뒤집는, 세상에 없던 감독 게임**

점심시간에 동료와 유니클로냐 무신사냐로 말이 갈린 30대 직장인이 폰을 꺼내 두 브랜드를 붙입니다. 유니클로 36승 20무 무신사 스탠다드 44승. 가만히 두면 0:3으로 지는 판이 30분에 수비형으로 바꾸면 2:1이 됩니다.

플레이 https://wonkrw.com · 영상 https://www.youtube.com/watch?v=p3ntx3iWAiU · 데이터 [GenRank.com](https://www.genrank.com) API v2

## 심사 조건 8개, 확인하는 곳

| 조건 | 어디서 확인하나 |
| --- | --- |
| 독창성 | 결과마다 도전 주소가 생겨 친구가 같은 선수 · 상대 · 난수로 붙습니다. 실제 예시 https://wonkrw.com/c/example |
| 데이터의 새 쓰임 | 순위 · 언급률 · 출처 수가 능력치가 됩니다. 안다르는 "요가복"에 24번 중 22번, "남자 헬스 운동복"에 5번 https://wonkrw.com/finds |
| 사용자와 문제 | 내일 대진 예고, 어제 결과, 연속 출석과 전적이 첫 화면에 있습니다 https://wonkrw.com/today |
| 핵심 기능 | 결과 바로 아래 버튼 셋 "직접 지휘해 뒤집기 / 상대 바꿔 다시 붙이기 / 리그 시작하기"와 진 이유 한 줄 https://wonkrw.com/versus/유니클로/무신사-스탠다드 |
| 디자인 | 390px 한 열, 가로 스크롤 없음, 버튼 48px 이상, 본문 16px. [잰 값](#화면이-실제로-어떻게-생겼나) |
| 검색 노출 | 브랜드 62 · 부문 50 · 질문 334개가 모두 https://wonkrw.com/sitemap.xml 에 있고 제목이 저마다 다릅니다 |
| GenRank 연결 | 순위 옆 브랜드명을 누르면 GenRank.com의 그 브랜드 페이지로 갑니다. 자료마다 "12월 27일 주 측정" https://wonkrw.com/category/products-fashion-casual |
| 안정성 · 빈 결과 | https://wonkrw.com/?state=empty "아직 보여 줄 자료가 없어요" |
| 안정성 · 느린 응답 | https://wonkrw.com/?state=loading "자료를 불러오는 중이에요. 10초 뒤에 저절로 다시 불러와요" |
| 안정성 · API 오류 | https://wonkrw.com/?state=error "자료를 불러오지 못했어요"와 다시 불러오기 버튼 |

## 실행 방법

| 순서 | 명령 | 하는 일 |
| --- | --- | --- |
| 1 | `npm install` | Node.js 20 이상, PostgreSQL 필요 |
| 2 | `cp .env.example .env` | `DATABASE_URL`, `GENRANK_API_KEY`(서버에서만 읽음) 채우기 |
| 3 | `npx prisma migrate deploy` | 표 만들기 |
| 4 | `npm run refresh` | 이번 주 자료 받기(약 10분) |
| 5 | `npm run dev` | http://localhost:3000 |

## 쓴 GenRank.com API 경로

기본 주소 `https://www.genrank.com/api/v2`, 부르는 코드 `src/game/server.ts`. DB에 저장해 쓰고 3시간마다 새 측정을 확인합니다.

| 경로 | 쓰는 곳 |
| --- | --- |
| `GET /runs` | 새 주 측정이 끝났는지 |
| `GET /categories` | 부문별 질문 수 |
| `GET /categories/{key}/rankings` | 순위 → 기본 능력치, `?week=` → 주별 전력 |
| `GET /categories/{key}/matrix` | 언급 수 → 체력, AI 의견 갈림 |
| `GET /categories/{key}/graph` | 참고한 사이트 수 → 패스 |
| `GET /categories/{key}/history` | 4주 전 순위 → 성장성 |
| `GET /categories/{key}/questions` | 질문 화면의 주소 |
| `GET /questions/results` | 질문마다 AI가 꺼낸 브랜드 |
| `GET /entities/{id}/overview` | 나온 질문 수 → 찬스 |

## 페이지마다 다른 제목, 설명, 공유 그림

각 폴더의 `generateMetadata`와 `opengraph-image.tsx`가 만듭니다(`src/app/brand/[name]`, `category/[key]`, `question/[slug]`, `versus/[a]/[b]`, `c/[id]`). 첫 HTML의 실제 값입니다.

| 화면 | 제목 | 설명 | 공유 그림 |
| --- | --- | --- | --- |
| https://wonkrw.com/brand/유니클로 | 유니클로 팀 전력 71, AI가 8개 부문에서 떠올린 브랜드 | 유니클로의 가장 높은 순위는 캐주얼 의류 1위. … | [그림](https://wonkrw.com/brand/유니클로/opengraph-image) |
| https://wonkrw.com/category/products-fashion-casual | 캐주얼 의류, AI가 떠올린 브랜드 순위 | 유니클로 1위, 무신사 스탠다드 2위, 폴로 랄프 로렌 3위. … | [그림](https://wonkrw.com/category/products-fashion-casual/opengraph-image) |
| https://wonkrw.com/question/basics-brands-offer-great-quality-affordable-prices-ko | "합리적인 가격에 품질 좋은 베이직 브랜드는?" AI의 답에 나온 브랜드 | 무신사 스탠다드 24번 중 20번, 유니클로 24번 중 17번, 탑텐 24번 중 12번. … | [그림](https://wonkrw.com/question/basics-brands-offer-great-quality-affordable-prices-ko/opengraph-image) |

## 상태별 안내가 나오는 코드

`src/site/data.ts`가 5초를 넘기면 `loading`, 오류면 `error`, 자료가 없으면 `empty`로 나누고, `src/game/ui/StateScreen.tsx`가 `src/game/states.ts`의 글을 그립니다. 위의 `?state=` 주소는 같은 화면을 그대로 엽니다. 질문의 답이 비었으면 "이 질문의 이번 주 답을 아직 받지 못했어요", 오늘 순위가 비었으면 "오늘 순위에 오른 감독이 아직 없어요", 순위 서버가 끊기면 "순위를 불러오지 못했어요"가 나옵니다.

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

1. 0~390px: 야간 경기장에 선 갑옷 선수 넷과, 그 앞에 등을 보이고 선 감독의 그림이 화면 폭을 꽉 채웁니다. 아래로 갈수록 바탕색에 잠깁니다.
2. 396px: 가운데에 흰 글씨로 "랭크몬 감독"(높이 62px).
3. 475px: 20px 굵은 소개 문장 세 줄.
4. 575px: 브랜드 고르는 칸 두 개가 "대"를 사이에 두고 나란히(각각 162×54px).
5. 641px: 흰 버튼 "붙여 보기"(354×64px, 글자 21px). 이 화면에서 유일한 흰 덩어리입니다.
6. 721px: 금색 글씨로 다시 올 이유 두 줄.
7. 792px부터: 실제 100판 결과 "유니클로 36승, 무승부 20, 무신사 스탠다드 44승", 이어지는 버튼 세 개, 진 이유 한 줄. 그 아래에 회색 40px "0 : 3 패배"와 금색 64px "2 : 1 승리"가 마주 놓입니다.

**경기 화면.** 맨 위 89px가 점수판(점수 46px), 그 아래 482px가 원근감 있는 잔디 경기장입니다. 관중석 앞에서 갑옷 선수 열 명이 움직이고 선수마다 "10 청바지"처럼 등번호와 부문 이름표가 붙습니다. 우리 이름표 테두리는 금색, 상대는 흰색입니다. 엄지가 닿는 아래쪽에 48px 중계 한 줄, 58px 포메이션 버튼 셋, 58px 교체 · 배속 · 바로보기 버튼이 있습니다.

**맞대결 화면.** 두 선수가 마주 선 그림(210px) → 팀 이름 28px → 금색 62px "36승 20무 44패" → 76px 높이의 흰 버튼 "직접 지휘해 뒤집기" → 50px 버튼 둘 "상대 바꿔 다시 붙이기", "리그 시작하기" → 진 이유 순서입니다. 버튼 셋이 546px 안에 있어 스크롤 없이 보입니다.

**휴대폰에서 쌓이는 방식.** 글과 그림은 모두 폭 354px 한 열이고, 320px부터 430px까지 어느 폭에서도 가로 스크롤이 없습니다. 나란히 놓이는 것은 둘을 견주는 자리(브랜드 고르기, 가만히 둔 점수와 지시한 점수, 승부처의 두 선택)와 버튼 줄뿐입니다. 모든 버튼은 48px 이상입니다. 주요 버튼은 58~76px에 글자 17~21px, 보조 버튼은 50px에 16px입니다.

**격자 카드가 아닌 이유.** 첫 화면의 팀 목록에는 상자도 배경색도 없습니다. 가는 선으로만 나눈 세 팀의 명단이고, 줄마다 다음이 다릅니다.

- 간판 선수 그림: 부문마다 다른 28종. 패션은 운동화 끈 투구, 가구는 나무 결 투구처럼 부문을 상징합니다.
- 간판 부문과 순위를 적은 문장: "간판 선수는 캐주얼 의류 1위. AI 6곳이 모두 떠올린 부문이 5개예요."
- 점: 점 하나가 실제 선수 한 명이고, 색은 그 선수의 순위 등급입니다. 팀마다 개수와 색 배열이 다릅니다.
- 전력 숫자(38px).

다른 화면도 저마다 모양이 다릅니다. 발견은 신문 1면(제호, 두 줄 선, 작전판 그림, 머리기사), AI 의견 갈림은 붉은 달리기 트랙, 감독 순위는 시상대, 기록은 전광판, 도감은 점선 빈칸이 있는 앨범입니다. 숫자는 상자에 넣지 않고 한 줄에 이어 적습니다.

## 도전 링크와 결과 카드

- **주소:** 친선경기, 리그, 오늘의 경기가 끝날 때마다 `wonkrw.com/c/` 뒤에 아홉 글자인 주소가 하나 생깁니다. 두 팀의 선수와 자리, 난수를 서버에 그대로 두므로 새 측정이 나와도 조건이 바뀌지 않습니다. 90일 동안 열립니다.
- **받은 사람:** 주소를 열면 보낸 사람의 점수와 평점이 보이고, "같은 조건으로 도전하기"를 누르면 같은 선수 · 같은 상대 · 같은 난수로 경기가 시작됩니다. 끝나면 두 사람의 기록을 견줘 줍니다.
- **속임 막기:** 서버가 감독의 지시 기록으로 경기를 다시 계산해 점수가 맞을 때만 주소를 만듭니다. 능력치는 기기가 보낸 값이 아니라 서버의 자료를 씁니다(`src/game/challenge.ts`, `src/lib/challenge.ts`, `tests/challenge.test.ts`). 누구의 경기인지는 저장하지 않습니다.
- **카드에 적히는 글:** "유니클로 36승 20무 44패 무신사 스탠다드", 갈린 이유 한 줄, `wonkrw.com`, "데이터 출처: GenRank.com · 12월 27일 주 측정". 그림은 결과 숫자로 자동으로 만들어집니다(`opengraph-image.tsx`, `src/game/ui/card.ts`).

## 다시 오면 이어지는 것

- **오늘의 경기:** 날짜마다 대진을 미리 정해 저장합니다. 자정에 예고한 대진이 그대로 열리고, 낮에 새 측정이 나와도 상대가 바뀌지 않습니다(`src/game/daily.ts`의 `pinDays`).
- **어제와 내일:** 첫 화면에 내일의 두 팀 이름, 어제의 경기 점수와 1위 감독, "어제의 감독으로 복수전" 버튼이 있습니다.
- **내 기록:** 연속 출석 일수와 오늘의 경기 전적을 브라우저(`rankmon.days`)에 저장합니다. 다시 오면 "5일 연속 출석, 3승 1무 1패"처럼 이어지고, 어제 졌으면 "어제 진 팀 감독으로 복수전"이 나옵니다(`src/game/ui/days.ts`).

## 진 이유 한 줄

결과 바로 아래에 진 팀이 가장 크게 밀린 GenRank 변수를 적고, 그 변수가 나온 GenRank.com 부문으로 링크를 답니다. 예: "유니클로는 공격 자리의 부문 순위(공격 79 대 81)에서 가장 크게 밀렸어요." 체력은 언급률, 패스는 참고한 사이트 수, 찬스는 질문 등장률입니다(`src/game/reason.ts`).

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

| ![첫 화면. 감독의 뒷모습 아래에 브랜드 고르는 칸 두 개와 붙여 보기 버튼 하나](docs/screens/landing-390.png) | ![맞대결. 36승 20무 44패 바로 아래에 직접 지휘해 뒤집기, 상대 바꿔 다시 붙이기, 리그 시작하기 버튼](docs/screens/versus-390.png) | ![이번 주 발견. 신문 1면 같은 제호와 작전판 그림](docs/screens/finds-390.png) |
| --- | --- | --- |
| **첫 화면** | **맞대결** | **이번 주 발견** |

| ![도전 화면. 보낸 사람의 0 대 3과 평점 4.1, 같은 조건으로 도전하기 버튼, 진 이유](docs/screens/challenge-390.png) | ![경기 화면. 야간 경기장 위에 부문 이름표를 단 선수 열 명](docs/screens/match-390.png) | ![브랜드 화면의 주별 팀 전력 그래프. 79, 81, 81, 79](docs/screens/power-390.png) | ![오늘의 경기 전국 순위. 순위는 자동 검사가 만든 시험 참가자](docs/screens/today-390.png) |
| --- | --- | --- | --- |
| **도전 링크를 연 화면** | **경기** | **주별 팀 전력** | **오늘의 전국 순위**(사진은 시험 참가자) |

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

**잰 값:** 다섯 휴대폰 폭에서 가로 넘침 0, 글자 대비 최저 6.8:1, 버튼 높이 48px 이상(`npm run e2e:design`). Lighthouse(2026-12-30, 휴대폰) 속도 88~99, 접근성 100, 검색 100. PC 속도 100.

## 자세한 설명

능력치 공식, 경기 계산, 순위 규칙, 읽는 API 필드, 계정과 저장, 조작 방지, 전체 검사 명령은 [docs/DETAILS.md](docs/DETAILS.md)에 있습니다. 작품 설명은 [docs/about.md](docs/about.md)입니다.

- **능력치 요약:** 기본 = `100 - (순위-1)*4`(55~99), 체력 = `50 + 언급률*50`, 패스 = 참고한 사이트 수, 찬스 = 나온 질문 비율, 컨디션 = 지난주와의 순위 차이. 없는 값은 지어내지 않고 뺍니다(`src/game/stats.ts`).
- **AI 도구:** 코드와 문서는 Claude Code(Anthropic)로, 선수와 경기장 그림은 CellCog로 만들었습니다. 게임이 실행되는 동안에는 AI 모델을 부르지 않습니다.
- 브랜드와 무관한 비공식 게임입니다. 능력치와 승패는 게임 규칙으로 계산한 값이며 브랜드의 품질을 뜻하지 않습니다.
