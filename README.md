# 랭크몬 감독

> 브랜드 팀의 감독이 되는 게임

**플레이:** https://genrank-production.up.railway.app · **데이터 출처:** [GenRank.com](https://www.genrank.com) API v2

브랜드가 축구팀이 되는 모바일 웹 감독 게임입니다. GenRank.com의 AI 추천 순위에 오른 카테고리 하나하나가 그 팀의 선수가 됩니다. 팀을 맡아 선수단을 짜고, 60초 동안 자동으로 진행되는 경기에 **선수 교체**와 **포메이션 변경**으로만 개입합니다. 로그인은 없습니다.

브랜드와 무관한 비공식 게임입니다. 능력치는 이 게임의 규칙으로 계산한 값이며 GenRank.com의 평가나 브랜드의 품질을 뜻하지 않습니다.

## 작품 설명 문구 (제출용 초안)

- **한 줄:** AI가 추천한 기록이 선수가 된다. 브랜드 팀을 맡아 60초 승부를 지휘하는 감독 게임.
- **짧은 소개:** 랭크몬 감독은 GenRank.com의 주간 측정 자료를 축구팀으로 바꾼 게임입니다. 한 브랜드가 순위에 오른 카테고리마다 선수가 한 명씩 생기므로, 여러 분야에서 AI가 떠올리는 브랜드일수록 선수층이 두껍습니다. 얼마나 자주 언급되는지는 체력, 얼마나 다양한 질문에 나오는지는 찬스 메이킹, 얼마나 여러 사이트가 근거로 쓰였는지는 패스가 됩니다. 매주 새 측정이 나오면 내 팀의 전력도 달라집니다.

## 팀원 구성 방식

- **브랜드 = 팀, 선수 = 카테고리 등장 기록입니다.** 한 브랜드가 50개 카테고리 중 어느 카테고리의 순위(상위 50곳)에 오르면 "○○ 부문" 선수 카드가 한 장 생깁니다. 제품명이나 사람 이름으로 선수를 만들지 않습니다.
- 여러 카테고리에 오른 브랜드일수록 선수층이 두껍습니다. 팀 선택 · 뽑기 · 도감 · 홈에서 점(카드 한 장이 점 하나)과 "선수 N명"으로 보여 줍니다.
- 같은 브랜드인지는 GenRank의 브랜드 `id`로만 판단합니다. 이름이 비슷해도(예: "삼성"과 "Samsung Electronics") GenRank가 따로 측정하면 다른 팀입니다.
- 처음 고를 수 있는 팀은 실제 카드가 8장 이상(`MIN_START_CARDS`), 뽑기 · 상대 · 도감에는 3장 이상(`MIN_TEAM_CARDS`)인 브랜드가 나옵니다.
- 모자란 자리는 **유소년**으로 채웁니다. 이름은 "수비수 31번"처럼 포지션과 번호이고, 기본 능력치는 48~52, 카드는 회색 점선 테두리에 "유소년"이라고 적습니다. 변수 능력치와 특성은 없습니다.
- 임대 영입은 2명까지(`MAX_LOANS`)이고 카드에 원래 팀을 적습니다.

## 능력치 공식

코드 `src/game/stats.ts`, 상수 `src/game/config.ts`. 모든 능력치는 50~99로 맞춥니다.

| 능력치 | 공식 | 쓴 변수 (GenRank 필드) |
| --- | --- | --- |
| 기본 능력치 | `clamp(100 - (순위-1)*4, 55, 99)` | 그 카테고리의 브랜드 순위 (`rankings[].rank`) |
| 공격력 / 수비력 | 기본 능력치 + 포지션 보정. 공격수 +6/-6 · 수비수 -6/+6 · 미드필더 +2/+2 · 골키퍼 0/+8 | 위와 같음 |
| 체력 | `50 + 언급률 * 50`. 언급률이 없으면 `50 + (언급한 AI 수 / 전체 AI 수) * 50` | 최근 4주 언급 수 / 답변 수 (`matrix.rows[].cells[].mentions`, `.trials`) |
| 컨디션 | `clamp((지난주 순위 - 순위) * 2, -10, +10)`, 지난주 순위가 없으면 0 | `rankings[].previous_rank` |
| 찬스 메이킹 | `50 + 질문 등장률 * 49` | 이 브랜드가 나온 질문 수 (`overview.categories[].questions`) / 부문 질문 수 (`categories[].questions`) |
| 패스 | `50 + min(출처 수, 20) / 20 * 49` (`SOURCES_FULL` = 20) | 그 부문에서 이 브랜드를 말한 답이 인용한 서로 다른 사이트 수 (`graph.sources.links[].domain`, 부문 상위 30개 사이트 중) |
| 성장성 | `clamp(70 + (4주 전 순위 - 현재 순위) * 3, 50, 99)` | `history.points[].rank`, `history.weeks[].methodology_version` |
| 희귀도 | 1위 전설 · 2~3위 영웅 · 4~6위 희귀 · 7위 이하 일반 | `rankings[].rank` |
| 팀 전력 | 선발 5명의 기본 능력치 평균 | |

**없는 값은 지어내지 않습니다.** 어떤 선수에게 변수가 없으면 그 능력치는 카드와 근거 문장에서 빠지고 경기 계산에서도 빠집니다.

- **성장성은 지금 쉬고 있습니다.** GenRank 문서는 측정 방식의 큰 버전이 다른 주(4.x와 7.x)는 비교할 수 없다고 정합니다. 2026-12-20 주의 4주 전은 4.3판이라 비교하지 않습니다. 7.x판이 4주 쌓이는 주부터 코드 수정 없이 자동으로 켜집니다.
- 패스는 GenRank가 출처를 세어 주는 부문 상위 브랜드에게만 있습니다.

### 특성

| 특성 | 조건 | 경기에서 |
| --- | --- | --- |
| 올라운더 | 전체 AI가 모두 언급 | 체력 소모 ×0.75 |
| 스페셜리스트 | AI 한 곳만 언급 | 이 선수가 슛할 때 득점 확률 +4%p |
| 케미 좋음 | 함께 자주 언급되는 브랜드(`overview.co_mentions[].id`)에 동료의 원래 팀이 있음 | 공격력 · 수비력 +3 |

## 경기 계산

코드 `src/game/engine.ts`, 크기는 `EFFECT` 상수. 경기 시간은 `MATCH_SECONDS`(60초)입니다.

| 요소 | 반영 방식 | 크기 |
| --- | --- | --- |
| 지금 경기력 | (공격력 또는 수비력 + 컨디션 + 성장성 보정 + 케미) × (0.45 + 0.55 × 남은 체력/100) | 성장성 70에서 10 오를 때마다 +1, 케미 +3 |
| 팀 공격력 / 수비력 | Σ(경기력 × 자리 비중) ÷ 8 | 공격 비중 3·2·1·0, 수비 비중 0.5·1·2.5·3 (공격수·미드필더·수비수·골키퍼) |
| **득점 확률** | 0.24 + (공격 팀 공격력 − 수비 팀 수비력) × 0.007 + 찬스 + 특성, 4~65% | 찬스 메이킹 평균이 75에서 1 오를 때마다 +0.25%p |
| 공격권 | 50% + 중원 장악 차이 × 0.6%p + 패스 평균 차이 × 0.6%p, 25~75% | |
| 공격 간격 | 5초 − (두 팀 패스 평균 − 75) × 0.03초, ±0.8초까지 | 여기에 ±0.5초 무작위 |
| 체력 소모 | 공격이 한 번 끝날 때마다 미드 4 · 공격 3.6 · 수비 3 · 골키퍼 1 | 공격형 ×1.2, 수비형 ×0.9, 올라운더 ×0.75 |

- **감독 개입:** 교체 3회, 포메이션 변경(쿨다운 10초). 공격형 2·1·1, 균형형 1·2·1, 수비형 1·1·2. 바뀐 득점 · 실점 확률과 공격권을 화면에 숫자로 보여 줍니다. 슛마다 "득점 확률 = 공격·수비 + 찬스 + 특성" 내역도 나옵니다.
- **상대:** 실제 브랜드 팀입니다. 리그 등급마다 전력 구간(전력 + 선수층)을 정하고, 그 안에서 같은 카테고리에 오른 팀을 먼저 골라 더비로 붙입니다.
- **감독 평점:** 6 + 결과 + 골 차 + 개입으로 좋아진 확률(1~10)
- `npm test`가 변수마다 "올리면 확률이 얼마나 바뀌는지"를 출력합니다.

### 뽑기와 리그

| 선수층 | 실제 카드 | 확률 |
| --- | --- | --- |
| 초호화 | 8장 이상 | 3% |
| 두꺼움 | 6~7장 | 12% |
| 보통 | 4~5장 | 30% |
| 얇음 | 3장 | 55% |

하루 한 번 무료(한국 시간 자정), 그다음은 100코인. 동네리그 → 시티리그 → 내셔널리그 → 챔피언스리그이며, 이기면 승격 +3(9점이면 승격), 비기면 +1, 지면 강등 +1(4점이면 강등)입니다.

## 카테고리와 포지션

622개 카테고리 중 267개의 실제 순위를 받아, 여러 카테고리에 오르는 브랜드가 많고 포지션이 고르게 섞이는 50개를 골랐습니다. 키 앞부분이 가장 길게 맞는 규칙을 쓰고, 없으면 미드필더입니다(`POSITION_MAP`).

| 포지션 | 쓰는 카테고리 | 매핑 규칙(키 앞부분) |
| --- | --- | --- |
| 공격수 (16) | 카페 및 베이커리, 메이크업, 패션 잡화, 애슬레저 및 운동복, 핸드백 및 지갑, 캐주얼 의류, 청바지 및 데님, 선글라스 및 안경, 캐리어 및 여행가방, 아우터 및 재킷, 정장 및 와이셔츠, 언더웨어 및 베이직, 조리도구 및 베이킹용품, 식기 및 드링크웨어, 외식 프랜차이즈, 쇼핑 앱 및 오픈마켓 | `services-restaurant` `services-food` `services-retail` `places-dining` `places-cafes` `places-shopping` `products-food` `products-fashion` `products-beauty` `software-ecommerce` `products-home-cookware` `products-home-tableware` `products-home-coffee-machines` `products-home-appliances-small` |
| 미드필더 (16) | 브랜드, 유아 가구 및 아기침대, 장난감, 홈 데코 및 인테리어 소품, 구기 및 팀 스포츠 장비, 여행사 및 예약 플랫폼, AI 어시스턴트 및 챗봇, AI 이미지 생성기, AI 회의 어시스턴트, AI 글쓰기 도구, 언어 학습 앱, 공부 및 시험 준비 도구, 라이브 스트리밍 플랫폼, 음악 스트리밍 앱, 영상 스트리밍 앱, 번역 앱 | `content` `events` `places` `services-travel` `software-entertainment` `software-social` + 나머지 전부 |
| 수비수 (10) | 대형 가전, 재무설계 및 자산관리, 은행 및 뱅킹, 보험, 대출 서비스, 결제 서비스, 가전 렌탈, 이동통신, 가계부 및 개인 재무 앱, 세금 신고 소프트웨어 | `services-financial` `software-finance` `services-telecom` `services-auto` `products-vehicles` `services-rental` `products-home-appliances-major` `products-home-vacuums` |
| 골키퍼 (8) | 정부 및 공공 부문, 스마트홈 기기, 공기청정기 및 냉난방 가전, 수납 및 정리용품, 호스팅, 클라우드 및 도메인, 택배 및 퀵서비스, 검색 엔진, 스팸 및 피싱 차단 | `orgs-government` `orgs-nonprofit` `services-logistics` `services-auto-ev-charging` `services-home-security` `services-hosting` `software-security` `software-productivity-storage` `software-lifestyle-search` `software-lifestyle-navigation` `products-electronics-smarthome` `products-electronics-networking` `products-home-air` `products-home-storage` `products-home-lighting` |

## 쓰는 API 필드

문서: https://www.genrank.com/api/v2/docs.md (모든 요청에 `language=ko`)

| 엔드포인트 | 필드 |
| --- | --- |
| `GET /categories` | `categories[].key` `.questions` |
| `GET /categories/{key}/rankings` | `week_start` · `category.name_ko` · `rankings[].id` `.name` `.rank` `.previous_rank` |
| `GET /categories/{key}/matrix` | `surfaces[].model_id` `.role` · `rows[].id` · `rows[].cells[].model_id` `.mentions` `.trials` |
| `GET /categories/{key}/graph` | `sources.entities[].id` · `sources.links[].domain` `.entity_id` |
| `GET /categories/{key}/history` | `weeks[].week_start` `.methodology_version` · `points[].week_start` `.entity_id` `.rank` |
| `GET /entities/{id}/overview` | `categories[].key` `.questions` · `co_mentions[].id` |
| `GET /runs` | `runs[].week_start` `.scope` `.status` `.completed_at` |

### 뺀 변수

| 변수 | 이유 |
| --- | --- |
| 원정 적응력(지역 순위) | `overview.regions` 필드는 있지만, 확인한 전국 브랜드 5곳 중 1곳에만 지역 기록이 한 건 있어 특성으로 쓸 만큼 확인되지 않았습니다. |
| 성장성(4주 추세) | 측정 방식의 큰 버전이 달라 지금은 비교할 수 없습니다. 비교할 수 있게 되면 자동으로 켜집니다. |
| 브랜드 전체 인용 출처 수 | `overview.sources`는 10개, `entities/{id}/graph`는 100개까지만 와서 유명 브랜드가 모두 같은 값이 됩니다. 부문별 출처 수로 대신했습니다. |
| 가격 | API에 없습니다. |

### 호출과 캐시

- 화면은 GenRank를 부르지 않고 DB에 저장한 한 주치 자료만 읽습니다.
- 서버가 3시간마다 `/runs`를 확인하고, 새 주 측정이 끝났을 때만 받습니다. 카테고리마다 3건, 게임에 나오는 브랜드마다 1건으로 모두 약 220건입니다. 선수마다 부르지 않습니다.
- 한도는 응답 헤더로 확인합니다. 일요일(분당 10 · 하루 100)에 다 못 받으면 다음 날 이어서 받고, 그동안은 지난주 자료로 플레이합니다.
- API가 멈추면 마지막 자료로 계속하고, 서버 자료도 없으면 브라우저에 남은 마지막 자료를 씁니다. 둘 다 없으면 오류 화면을 보여 줍니다. 가짜 브랜드는 만들지 않습니다.
- API 키는 서버 환경변수 `GENRANK_API_KEY`로만 읽습니다.

## 저장

로그인과 계정이 없고, 모든 기록은 브라우저 `localStorage`에만 있습니다. 서버로 보내지 않으며, 브라우저 데이터를 지우면 사라집니다.

| 키 | 내용 |
| --- | --- |
| `rankmon.save` | 내 팀 · 해금한 팀 · 임대 · 코인 · 리그 · 경기 기록. 스키마 번호 `v`(현재 3) |
| `rankmon.profile` | 익명 ID(UUID) · 닉네임(선택) · 시작일. 개인정보는 받지 않습니다. |
| `rankmon.snapshot.v3` | 서버가 응답하지 않을 때 쓰는 마지막 팀 자료 |

- 경기마다 ID · 시각 · 내 팀 · 상대 팀 · 스코어 · 결과 · 리그 등급 · 더비 · 득점 선수 · 감독 평점 · 쓴 포메이션 · 교체 횟수를 남깁니다. 승률과 연승은 저장하지 않고 이 기록에서 셉니다(`src/game/records.ts`). 3,000경기가 넘으면 가장 오래된 경기를 합계로 접습니다.
- **마이그레이션:** 예전 저장본(`rankmon.team.v3`, 스키마 2)은 처음 열 때 옮기고 원본도 남겨 둡니다. 예전에 저장하지 않던 값(득점 선수 등)은 비워 두고 화면에 그렇게 적습니다.
- **손상:** 저장 데이터를 읽지 못하면 아무것도 덮어쓰지 않고 먼저 알립니다. 파일로 받아 두거나, 확인을 거쳐 새로 시작할 수 있습니다.
- **초기화:** 기록 탭에서 "경기 기록만"과 "처음부터 다시"를 고르고, 지워지는 것과 남는 것을 확인한 뒤 지웁니다.
- 전체 감독 랭킹은 설계만 했고 붙이지 않았습니다: [docs/ranking-sync.md](docs/ranking-sync.md)

## 이름 바꾸기

`src/game/config.ts`의 `GAME_NAME` 하나만 바꾸면 화면 · 메타 태그 · 공유 카드 · 앱 이름 · 대표 이미지가 함께 바뀝니다.

## 실행

Node.js 20 이상, PostgreSQL이 필요합니다.

```bash
npm install
cp .env.example .env   # DATABASE_URL, GENRANK_API_KEY 를 채웁니다
npx prisma migrate deploy
npm run refresh        # 이번 주 팀 자료 받기(약 8분)
npm run dev
```

| 명령 | 하는 일 |
| --- | --- |
| `npm test` | 공식 · 변수 반영 · 교체 · 더비 · 뽑기 · 임대 · 리그 · 저장 · 장면 테스트 |
| `npm run e2e` | 390px 브라우저로 팀 선택부터 첫 경기 완주, 임대, 저장 유지까지(약 2분, `BASE` `OUT`) |
| `npm run e2e:records` | 전적: 3판 · 새로고침 · 초기화 · 옮기기 · 손상 안내(약 1분) |
| `npm run build` / `npm start` | 운영 빌드 / 실행 |

## AI 도구 사용

- **코딩: Claude Code (Anthropic).** 게임 컨셉 · 능력치 공식 · 규칙 · 화면 구성은 개발자가 정했고, 그 요구사항에 따라 코드 · 테스트 · 이 문서를 Claude Code로 작성했습니다.
- **이미지: CellCog.** 카테고리를 상징하는 선수 28종(카드 그림과 달리기 · 슛 · 선방 동작), 첫 화면, 카드 팩, 카드 뒷면, 앱 아이콘, 대표 이미지 배경입니다. 비슷한 카테고리는 같은 그림을 쓰고 아이콘과 이름으로 구분합니다. 실존 인물, 브랜드 로고, 실제 제품 모습은 넣지 않았습니다.
- 게임 실행 중에는 AI 모델을 부르지 않습니다. 중계 문구는 정해 둔 문장입니다.

> 이 저장소에 있던 이전 서비스의 코드는 지웠습니다. 운영 DB의 표 `checks`, `check_votes`는 남아 있지만 이 게임은 쓰지 않습니다.
