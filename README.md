# 구매 후회 방지 시뮬레이터

> 사기 전에, 후회할 장면을 먼저 본다.

**배포 주소:** https://genrank-production.up.railway.app · **출처:** [GenRank.com](https://www.genrank.com) API v2

부모님 선물, 유모차, 무선 이어폰처럼 큰돈 쓰는 구매를 앞둔 사람이 전날 밤 두 제품을 견줄 때 여는 서비스입니다.
"AI가 추천했다"는 그 추천이 몇 곳의 AI에게서, 어떤 질문에서 나왔는지를 GenRank.com 측정 자료로 따져 후보마다 **후회 위험도**(점수·등급·이유 문장)를 보여 주고, 산 뒤에 후회할 수 있는 장면과 구매 전 체크리스트로 마무리합니다.

> **AI 추천 순위는 품질 순위가 아닙니다. 이 서비스는 추천의 근거가 얼마나 단단한지를 검증합니다.**
> 점수는 이 서비스가 GenRank 측정 자료로 계산한 값이며, GenRank.com이 발표한 평가가 아닙니다.

## 쓰는 흐름 (처음 온 사람 기준, 약 3분)

1. **제품 링크 붙여넣기** (`/`): 입력은 링크 하나입니다. 서버가 상품 페이지에서 제품 이름·브랜드·가격·분류를 읽어 제품군과 후보를 자동으로 채웁니다(`src/lib/product/`). 쇼핑몰이 자동 읽기를 막으면 우회하지 않고, 쇼핑 앱의 공유 문구나 제품 이름을 대신 받습니다. 안드로이드는 홈 화면에 추가하면 공유 목록에서 바로(`share_target` → `/add`), PC 는 북마크 버튼(`bookmarklet.ts`)으로 사용자가 보고 있는 페이지의 이름·가격을 넘겨받습니다.
2. **가까운 질문 자동 선택**: 그 제품군에서 GenRank가 매주 AI 서비스들에게 실제로 묻는 질문 중 제품 이름·가격대와 낱말이 겹치는 것을 골라 둡니다. 겹치는 질문이 없으면 고르지 않고 목적 일치를 빼고 계산합니다. 사용자가 결과에서 바꿀 수 있고, 이 선택이 조건 변경 시뮬레이션의 중심입니다.
3. **후보별 후회 위험도**: 이번 주 순위 상위 5곳과 입력한 후보마다 점수(0~100)·등급(낮음/보통/높음)·이유 문장. "계산 근거 보기"를 누르면 AI별 언급 수, 고른 질문에서의 기록, 순위 변동이 숫자로 보입니다.
4. **조건 바꾸기**: 질문을 바꾸면 위험도와 후보 순서가 그 자리에서 다시 계산되고, 후보마다 "35점 보통 → 5점 낮음 · 3→1번째"처럼 바뀐 결과와 "되돌리기"가 뜹니다. 예산·쓰는 사람을 바꾸면 점수는 그대로이고 후회 장면과 체크리스트만 바뀐다고 알려 줍니다.
5. **후회 장면**: 후보를 고르면 데이터 근거가 약한 지점을 "이 제품을 산 뒤 후회할 수 있는 장면"으로 풀어 줍니다(장면마다 데이터 근거와 피하는 법).
6. **체크리스트**: 실제 후기, 가격 비교, 반품·A/S, 내 사용 환경 등. 다 체크하면 "구매 준비 완료" 카드가 나옵니다.
7. **공유와 투표**: 검증 결과를 링크(`/v/{id}`)로 저장하고 "이 제품, 사도 될까?" 투표와 한 줄 의견을 받습니다.
8. **다시 찾아오기**: 저장한 검증(`/saved`)을 열면 다음 주 GenRank 측정으로 위험도가 어떻게 달라졌는지 "저장 때 → 지금"으로 다시 계산해 보여 줍니다.

## 화면

| 경로 | 내용 |
| --- | --- |
| `/` | 첫 화면. "사기 전에 3분, 후회할 장면을 먼저 보세요" + 제품 링크 입력 + 저장한 검증 미리보기 + 제품군 바로 열기 |
| `/category/{이름}` | 제품군마다 따로 열리는 주소. 주소는 GenRank 제품군 이름에서 띄어쓰기를 뺀 것입니다(예: `/category/유모차및카시트`, `/category/오디오및헤드폰`). 서버에서 첫 HTML에 후보·점수까지 그려서 보냅니다. 조건은 주소 뒤에 붙습니다(`?q=질문&b=10-30&who=parents&gift=1&c=QCY\|소니&pr=QCY~3`). |
| `/category/유모차`, `/category/무선이어폰` 등 | 흔히 부르는 이름은 GenRank 제품군 주소로 보냅니다. 이름의 한 부분이 같으면(유모차 → 유모차 및 카시트, 로봇청소기 → 청소기 및 로봇청소기) 그대로, GenRank에 따로 없는 이름(무선 이어폰 → 오디오 및 헤드폰, 안마의자 → 마사지 및 리커버리 기기)은 "GenRank에 따로 없어서 ‘오디오 및 헤드폰’ 제품군 자료로 보여 드려요"라고 알립니다. 없는 제품군을 만들지 않습니다(`src/lib/catalog.ts`). |
| `/add` | 쇼핑 앱의 공유와 PC 북마크 버튼이 들어오는 곳. 바로 읽어서 결과로 보냅니다 |
| `/v/{id}` | 공유한 검증 결과 + 투표 |
| `/saved` | 이 기기에 저장한 검증과 지금 자료로 다시 계산한 위험도 |
| `/how` | 후회 위험도 계산 방식(아래 표와 같은 내용) |
| `/privacy` | 저장하는 정보 |
| `/robots.txt`, `/sitemap.xml` | 검색 노출(차단 없음, 모든 제품군 주소 포함). `/api/`만 막습니다. |

페이지마다 제목, meta description, og:image(1200×630, "출처: GenRank.com" 포함)를 답니다. 데이터를 보여 주는 곳마다 GenRank.com의 제품군 페이지(`https://www.genrank.com/ko-kr/c/{key}`)나 브랜드 페이지(`https://www.genrank.com/ko-kr/e/{slug}`)로 가는 링크와 측정 주를 적습니다.

## 후회 위험도 계산 방식

API 문서([`https://www.genrank.com/api/v2/docs.md`](https://www.genrank.com/api/v2/docs.md), 2.13.1)에 있는 필드만 씁니다. 응답은 zod 스키마(`src/lib/genrank/schemas.ts`)로 문서 필드를 검증한 뒤에만 씁니다. 계산 코드는 `src/lib/sim/risk.ts` 한 곳이며, 서버(첫 화면)와 브라우저(조건을 바꿀 때)가 같은 함수로 같은 값을 냅니다.

### 계산에 쓴 엔드포인트와 필드

| 요소 (비중) | 엔드포인트 | 쓴 필드 | 계산 |
| --- | --- | --- | --- |
| **추천한 AI 수** (30) | `GET /categories/{key}/matrix` | `surfaces[].model_id`, `surfaces[].name`, `surfaces[].role`(=`scored`만), `rows[].id`, `rows[].cells[].model_id`, `rows[].cells[].mentions` | k = `mentions > 0`인 AI 수, n = AI 수(한국 지수 6곳). k ≤ 1이면 1, 아니면 (n − k) / (n − 1) |
| **목적 일치** (30) | `GET /categories/{key}/questions` | `questions[].slug`, `questions[].text`, `questions[].status` | 실제 질문 문장 중 하나를 고릅니다. 제품 링크로 들어오면 제품 이름·가격대와 낱말이 겹치는 질문을 **자동으로 골라 두고** 사용자가 바꿀 수 있습니다(겹친 정도는 점수에 넣지 않음) |
|  | `GET /questions/{slug}/results` | `question.text`, `week_start`, `cells_4w.from_week`, `cells_4w.to_week`, `cells_4w.cells[].entity_id`, `.model_id`, `.mentions`, `.trials`, `.mean_rank` | kq = 고른 질문에서 이 후보를 언급한 AI 수. kq = 0이면 1, 아니면 0.8 × (n − kq) / (n − 1). 질문을 고르지 않으면 이 요소는 빼고 남은 비중으로 평균(이유 표시) |
| **순위 변동** (20) | `GET /categories/{key}/rankings` | `week_start`, `previous_week`, `total`, `rankings[].id`, `.slug`, `.name`, `.rank`, `.previous_rank` | d = rank − previous_rank. 오름 0 · 그대로 0.15 · 1~2계단 내림 0.55 · 3계단 이상 내림 0.7 + 0.05 × (d − 3)(최대 1) · 지난주 순위 없음 0.5 · 상위 50곳 밖 0.8 |
| **AI마다 갈림** (20) | `GET /categories/{key}/matrix` | `rows[].cells[].mentions`, `rows[].cells[].trials`, `rows[].total.mentions`, `rows[].total.trials`, `window.from_week`, `window.to_week` | 언급률 r_i = mentions_i / trials_i, 전체 R = total.mentions / total.trials. 평균 \|r_i − R\| ÷ R (최대 1) |
| 후보를 특정했을 때만 | `GET /entities/{id}` | `entity.name`, `entity.slug`, `questions[].slug`, `.text`, `.inclusion_rate_4w`, `.mean_rank`, `.from_week`, `.to_week`, `.models[].model_id`, `.mentions`, `.trials`, `.mean_rank` | 계산 근거와 후회 장면에 "대신 ‘가성비…’ 질문에서 추천됐어요(4주 언급률 17%)"처럼 씁니다. 상위 50곳 밖이라 matrix에 행이 없는 후보는 이 제품군 질문의 `models[]`를 더해 cells·total 대신 씁니다. |
| 이름으로 후보 찾기 | `GET /entities/search` | `entities[].id`, `.slug`, `.name`, `.aliases`, `.match.kind`, `.categories[].key` | 입력한 후보가 이번 주 순위에 없을 때만. 못 찾으면 점수를 매기지 않고 "아직 측정 데이터가 없어요" |
| 제품군 목록 | `GET /categories` | `categories[].key`, `.name_ko`, `.level`, `.parent_key` | 제품군 검색·주소 |
| 새 측정 확인 | `GET /runs` | `runs[].week_start`, `.status`, `.completed_at` | 저장본이 최신 측정보다 오래됐는지 판단 |

모든 데이터 요청에 `language=ko`를 붙입니다(문서 규칙).

- 요소마다 0(위험 없음)~1(위험 큼)을 내고 비중으로 평균해 0~100점으로 바꿉니다.
- **등급:** 0~34 낮음 · 35~59 보통 · 60~100 높음. 색(강조색 한 가지의 진하기)과 아이콘·문장으로 구분하고 빨간색은 쓰지 않습니다.
- **이유 문장 예:** "고른 질문 ‘부모님 선물용 무선 이어폰 추천’에서는 AI 6곳 모두 언급하지 않았어요. 대신 ‘가성비 좋은 무선 이어폰 추천’ 질문에서 추천됐어요(4주 언급률 17%). AI 6곳 중 2곳이 추천했어요. 6곳 합계 168번 물어 6번 언급(4%). 후회 위험 높음."
- GenRank에서 찾지 못한 후보는 점수를 매기지 않고 "아직 측정 데이터가 없어요"라고 보여 줍니다. 순위·브랜드 정보를 지어내지 않습니다.

### 점수에 넣지 않는 것

| 입력 | 쓰는 곳 | 점수에 넣지 않는 이유 |
| --- | --- | --- |
| 예산 | 체크리스트 "가격 비교" 항목 | GenRank API에는 가격 데이터가 없습니다. 예산으로 후보를 거르지 않습니다. |
| 후보 가격(링크에서 읽었거나 사용자가 입력했을 때만) | "예산 대비 가격"으로 체크리스트와 후회 장면 | 상품 페이지나 사용자가 준 값이지 GenRank 데이터가 아닙니다. 가격을 넣지 않으면 예산은 체크리스트 항목으로만 씁니다. |
| 누가 쓰는지·선물 여부·상황 메모 | 후회 장면 문장, 체크리스트(선물이면 교환 방법 등) | 자유 입력과 질문의 일치도를 임의로 점수화하지 않습니다. 입력한 낱말이 들어 있는 질문에 "입력한 낱말이 들어 있는 질문" 표시만 붙이고, 순서·점수는 바꾸지 않습니다. |

### GenRank 호출 방식과 캐시

- API 호출은 서버에서만 합니다. 키는 환경변수 `GENRANK_API_KEY`로만 읽고 화면·브라우저 번들·응답에 내보내지 않습니다.
- **제품군 단위로 주 1번:** 한 제품군을 처음 열면 rankings(상위 50) · matrix(상위 50) · questions 3건만 부릅니다. 후보가 몇 개든 후보마다 부르지 않습니다.
- **질문 단위:** 사용자가 질문을 고를 때 `/questions/{slug}/results` 1건. 응답 중 계산에 쓰는 부분(`question`, `week_start`, `cells_4w`, `entities`)만 저장합니다.
- **후보 단위:** 사용자가 이름을 넣었거나 "후회 장면 보기"로 고른 후보만 `/entities/{id}` 1건.
- 응답은 DB(`gr_cache`)에 저장해 두고, `/runs`의 최신 측정 완료 시각보다 오래됐을 때만 다시 받습니다(확인이 안 되면 7일). 3시간마다 새 측정 주를 확인해 먼저 보여 줄 제품군을 미리 받아 둡니다.
- 자동 수집기(검색 로봇 등)의 방문은 저장본만 보여 주고 GenRank를 부르지 않습니다. 사람 방문도 접속 주소당 하루 12번까지만 새로 받아 옵니다. 429를 받으면 재시도하지 않고, 모든 호출을 `api_call_log`에 남깁니다.
- 빈 결과("아직 측정 데이터가 없어요"), 느린 응답(먼저 "측정 자료를 불러오는 중이에요", 시간이 지나면 "GenRank 응답이 늦어서…"), API 오류(빠진 자료를 문장으로 알리고 지어내지 않음)를 화면에 그대로 알립니다.

## 실행 방법

필요한 것: Node.js 20 이상, PostgreSQL.

```bash
npm install
cp .env.example .env   # DATABASE_URL 과 GENRANK_API_KEY 를 채웁니다 (.env 는 저장소에 올라가지 않습니다)
npx prisma migrate deploy
npm run dev            # http://localhost:3000
```

키 없이 화면만 확인하려면 모의 서버를 씁니다(숫자는 지어낸 값이며 화면 검증용입니다).

```bash
npm run mock           # http://localhost:4010/api/v2, .env 에 GENRANK_BASE_URL 과 GENRANK_API_KEY="grk_mock"
```

| 명령 | 하는 일 |
| --- | --- |
| `npm run build` / `npm start` | 운영 빌드 / 실행(시작할 때 `prisma migrate deploy`) |
| `npm run refresh` | 먼저 보여 줄 제품군 자료를 지금 받아 둠 |
| `npm test` | 위험도·조건·정규화·후회 장면 단위 테스트 |
| `npm run e2e` | 브라우저로 제품 링크 입력 → 위험도 → 질문 바꾸기(다시 계산 확인) → 예산 바꾸기(점수 그대로 확인) → 후회 장면 → 가격 → 체크리스트 완료 → 저장·투표 → 저장한 검증까지 따라가고 휴대폰·데스크톱 화면을 찍음(`BASE`, `OUT` 환경변수) |
| `npm run lint`, `npm run typecheck` | 검사 |

### 환경변수

| 이름 | 필수 | 설명 |
| --- | --- | --- |
| `DATABASE_URL` | 예 | PostgreSQL |
| `GENRANK_API_KEY` | 예 | GenRank API v2 키. 서버 전용 |
| `SESSION_SECRET` | 아니오 | 방문자 IP 해시에 섞는 값 |
| `SITE_URL` | 아니오 | 공개 주소(없으면 `RAILWAY_PUBLIC_DOMAIN`) |
| `GENRANK_PER_MINUTE`, `GENRANK_DAILY_LIMIT`, `GENRANK_MONTHLY_LIMIT` | 아니오 | 키 등급이 무료 키와 다를 때 |
| `VISITOR_FETCH_PER_DAY` | 아니오 | 접속 주소당 하루 새 조회 횟수(기본 12) |
| `GENRANK_BASE_URL` | 아니오 | 로컬 모의 서버용 |
| `PRODUCT_LINK_DEV_HOST` | 아니오 | 로컬 모의 상품 페이지용(예: `localhost:4010`). 운영에서는 넣지 않습니다(서버 안쪽 주소 접근을 막는 검사를 이 주소만 건너뜀) |

## 공모전 제출 조건 (GenRank.com 공모전 개발 트랙)

- **제출물:** 배포 주소 + 공개 GitHub 저장소의 커밋 주소
  - 배포 주소: https://genrank-production.up.railway.app
  - 저장소: https://github.com/HappyBillKorea/GenRank (공개)
  - 커밋 주소: 제출 시점 `main`의 커밋 `https://github.com/HappyBillKorea/GenRank/commit/{커밋 해시}`
- **결과 발표일(2027-01-19)까지 배포와 저장소를 공개로 유지합니다.** 배포를 내리거나 저장소를 비공개로 돌리지 않습니다.
- **GenRank.com 출처와 측정 주 표시:** 모든 화면 아래와 공유 그림에 "출처: GenRank.com", 데이터 옆에 "2026-12-20 주 측정"처럼 측정 주와 GenRank.com 제품군·브랜드 페이지 링크를 표시합니다.
- **AI 코딩 도구 사용 범위 명시:** 아래 [AI 코딩 도구 사용](#ai-코딩-도구-사용).
- **API 키:** 환경변수로만 씁니다. `.env`는 `.gitignore`에 들어 있고 저장소에 커밋하지 않습니다. 배포 환경(Railway)의 환경변수에만 넣습니다. 브라우저 번들과 화면 응답에 키 이름·값이 없는지 확인했습니다.

## AI 코딩 도구 사용

- **사용한 도구:** Claude Code (Anthropic의 AI 코딩 도구).
- **사용 범위:** 서비스 기획 요구사항·디자인 규칙·계산 원칙(문서에 있는 필드만, 가격·예산은 점수에 넣지 않음 등)은 개발자가 정했습니다. 그 요구사항에 따라 코드 전체(화면, 위험도 계산, GenRank API 연동과 캐시, DB 스키마), 테스트(단위·브라우저), 모의 API 서버, 이 README, 배포 설정을 Claude Code로 작성했고, 개발자가 결과를 확인한 뒤 병합·배포했습니다.
- **서비스 실행 중에는 AI 모델을 부르지 않습니다.** 화면의 이유 문장·후회 장면·체크리스트는 생성형 AI가 쓴 글이 아니라, GenRank 응답의 숫자에서 정해 둔 규칙(`src/lib/sim/risk.ts`, `scenes.ts`, `checklist.ts`)으로 만든 문장입니다.

## 알려진 한계

- GenRank.com의 **질문 페이지 주소**는 확인하지 못해, 질문 근거는 브랜드 페이지(질문별 결과가 있는 곳)로 연결합니다.
- AI별 추천 수(matrix)는 제품군 상위 50곳까지만 한 번에 받습니다. 그 밖의 후보는 사용자가 이름을 넣었을 때 `/entities/{id}`로 따로 받습니다.
- 4주 창(`window`, `cells_4w`)과 이번 주 순위(`week_start`)는 기간이 다릅니다. 화면에 두 기간을 모두 적습니다.

## 구조

```
src/lib/genrank/   API 클라이언트(언어·키·호출 기록), 응답 스키마(zod), 저장·갱신(gr_cache), 호출 한도
src/lib/sim/       위험도 계산(risk.ts), 응답 정리(normalize.ts), 조건(conditions.ts), 후회 장면, 체크리스트
src/lib/product/   제품 링크 열기(내부망 주소 차단), 제품 정보 읽기, 제품군·브랜드·질문 맞추기
src/lib/bundle.ts  제품군 자료 묶음: 어떤 엔드포인트를 언제 부를지
src/app/           화면(서버 렌더링), /api/sim/question · /api/sim/entity(브라우저가 질문·후보를 고를 때)
prisma/            gr_cache · checks · check_votes · api_call_log
scripts/           모의 GenRank 서버, 수동 갱신, 브라우저 검증
```

> 이 저장소에 예전에 있던 서비스(단골집 지도)의 코드는 지웠습니다. 그 서비스가 운영 DB에 만든 표 16개도 마이그레이션 `20261222120000_drop_dangol_tables`로 지웠습니다(지우기 전 운영 DB 볼륨 백업을 만들어 둠). 남은 표는 `app_state`, `api_call_log`, `gr_cache`, `checks`, `check_votes`입니다.
