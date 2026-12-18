# AI 추천 점검 + 홈페이지 제작

> "AI에게 추천을 물으면, 사장님 가게 대신 다른 가게 이름이 나옵니다."

소상공인 사장님이 **AI가 지금 추천하는 가게 이름**을 확인하고, 자기 가게 홈페이지 시안을 받아 제작을 신청하는 서비스입니다.
운영자 1명이 쓰는 영업 도구(`/admin`)가 함께 들어 있습니다.

- **메인** (로그인 없음): 무료 확인 → 내 가게 확인(연락처 입력 후) → 홈페이지 시안 → 제작 신청
- **관리자** (`/admin`, 비밀번호 로그인): 영업 대상 관리, 시안 제작·링크 복사·열람 확인, 신청 관리, 홈페이지 전환, 호출 예산 확인

순위·질문·참고 사이트 자료의 출처는 [GenRank.com](https://www.genrank.com) API v2 이며, 화면의 모든 수치 옆에 출처와 기준 주차를 표시합니다.

## 화면

| 경로 | 내용 |
| --- | --- |
| `/` | 랜딩. 업종을 고르면 그 업종의 AI 추천 상위 3곳 실명이 바로 나온다 (API 호출 없음, 캐시 조회) |
| `/diagnosis/{id}` | 결과. 다른 가게 상위 3곳 → 손님들이 묻는 질문 5개 → AI가 참고하는 사이트 → 사장님 가게 |
| `/draft/new` | 시안 만들기. 블로그·홈페이지 링크로 자동 작성하거나 직접 입력 |
| `/draft/{slug}` | 시안 페이지 (noindex). 위는 가게 홈페이지, 아래는 점검 결과·가격·제작 신청 |
| `/site/{slug}` | 계약 후 전환된 실제 홈페이지 (검색 노출 허용, FAQ 구조화 데이터 포함) |
| `/admin` | 영업 대상(B1) · 시안(B2) · 신청·리드(B3) · 전환·운영(B4) |

## 기술 구성

Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · PostgreSQL + Prisma · Claude API(`@anthropic-ai/sdk`) · Railway 배포

- 화면은 **항상 DB에 저장된 데이터로** 그립니다. 방문이 GenRank 호출로 이어지지 않습니다.
- `GENRANK_API_KEY`, `ANTHROPIC_API_KEY` 는 서버 코드(`import "server-only"`)에서만 읽습니다.

```
src/app            화면 · 서버 액션 · API 라우트
src/components     공통 컴포넌트 (시상대 순위 카드, 가격 블록, 하단 고정 버튼 등)
src/lib/genrank    GenRank 클라이언트 · 호출 예산 · 응답 정규화
src/lib            캐시(categories) · 확인(diagnosis) · 링크 추출(extract) · 문구 생성(generate)
src/config         가격 · 한도 · 프리페치 초기 업종 목록
prisma             스키마 · 마이그레이션
scripts            프리페치 배치 · 모의 서버 · E2E
tests              단위 테스트
```

## 로컬 실행

```bash
npm install
```

```bash
cp .env.example .env
```

`.env` 에 `DATABASE_URL`, `ADMIN_PASSWORD`, `SESSION_SECRET` 을 채우고, 실제 키가 없으면 파일 아래쪽의 "로컬 개발 전용" 값을 켭니다.

```bash
npx prisma migrate deploy
```

```bash
npm run mock
```

```bash
npm run prefetch
```

```bash
npm run dev
```

- `npm run mock` 은 GenRank v2 와 Claude Messages API 를 흉내 내는 모의 서버(포트 4010)입니다. 상호와 수치는 모두 가짜입니다.
- 셸에 이미 `ANTHROPIC_BASE_URL` 같은 변수가 잡혀 있으면 `.env` 보다 그 값이 우선합니다. 모의 서버를 쓸 때는 `ANTHROPIC_BASE_URL=http://localhost:4010 npm run dev` 처럼 직접 지정하세요.

## 환경변수

| 이름 | 필수 | 설명 |
| --- | --- | --- |
| `DATABASE_URL` | ✓ | PostgreSQL 연결 문자열 |
| `GENRANK_API_KEY` | ✓ | GenRank API v2 키 (서버 전용) |
| `ANTHROPIC_API_KEY` | ✓ | Claude API 키 (서버 전용). 없으면 링크 자동 작성만 꺼지고 직접 입력은 동작 |
| `ADMIN_PASSWORD` | ✓ | 관리자 로그인 비밀번호 |
| `SESSION_SECRET` | ✓ | 쿠키·폼 토큰 서명과 IP 해시에 쓰는 임의 문자열 |
| `CRON_SECRET` |  | `POST /api/cron/prefetch` 호출용 Bearer 값 |
| `CLAUDE_MODEL` |  | 문구 생성 모델. 기본 `claude-sonnet-5-5` |
| `SITE_NAME`, `SITE_CONTACT` |  | 화면에 표시할 서비스 이름, 문의 연락처 |
| `GENRANK_DAILY_LIMIT` 등 |  | 키 등급이 무료 키와 다를 때 한도 조정 (`.env.example` 참고) |

## GenRank API 사용 원칙

무료 키 한도는 분당 10회 · 하루 100회 · 월 1,000회입니다. 그래서 호출을 이렇게 나눕니다.

| 구분 | 하루 몫 | 내용 |
| --- | --- | --- |
| 배치 | 약 15건 | 대표 업종의 순위·질문·참고 사이트를 주 1회 미리 수집 (`category_cache`) |
| 사용자 | 약 80건 | 연락처를 남긴 뒤의 가게 검색(2단계), 캐시에 없는 업종의 1회 수집 |

- **1단계 확인은 API 호출 0건**입니다. 캐시만 읽습니다.
- **2단계(내 가게 확인)는 연락처 입력 후에만** 실행하고, 같은 가게·업종은 7일간 `entity_search_cache` 를 다시 씁니다.
- 모든 호출은 `api_call_log` 에 남기고, 호출 전에 남은 예산을 확인합니다. 예산이 없으면 호출하지 않고 "신청하시면 상세 결과지를 보내드립니다"로 안내합니다.
- **429 를 받으면 재시도하지 않습니다.** 캐시로 화면을 그립니다. 키를 여러 개 돌려 쓰지도 않습니다.
- 업종 순위는 **전국 기준**으로만 표기합니다. 지역 순위는 가게 조회 결과에 들어 있을 때만 보여 줍니다.
- 응답은 문서에 있는 필드만 읽습니다 (`src/lib/genrank/normalize.ts`). 형식이 다르면 빈 값으로 처리합니다.
- IP당 하루 확인 5회, 내 가게 확인 3회로 제한합니다. IP 는 복원할 수 없는 해시로만 저장합니다.

대표 업종 초기 목록은 `src/config/categories.ts` 에 있고, 운영 중 추가·제외는 `/admin/operations` 에서 합니다.

## 링크 → 시안 문구 생성

1. 링크 페이지를 가져옵니다. 10초 제한, 크기 제한, HTML 만, `robots.txt` 준수, 로그인 페이지는 실패 처리, 내부망 주소 차단.
2. 본문을 잘라 Claude 에 보내고, 정해진 JSON 형식으로만 받습니다.
3. 원문에 없는 메뉴 이름·가격·전화번호는 서버가 한 번 더 걸러 지웁니다.
4. 결과는 링크별로 `extracted_pages` 에 저장해 다시 쓰지 않습니다.

실패하면 직접 입력으로 넘어갑니다. 신청을 막지 않습니다.

## 배포 (Railway)

1. 프로젝트에 **PostgreSQL** 을 추가하고, 이 저장소를 서비스로 연결합니다.
2. 서비스 변수에 위 표의 필수 값을 넣습니다. `DATABASE_URL` 은 Postgres 서비스의 값을 참조 변수로 연결합니다.
3. 빌드·시작 명령은 기본값 그대로입니다. `npm run build` 가 Prisma 클라이언트를 만들고, `npm start` 가 마이그레이션을 적용한 뒤 서버를 띄웁니다.
4. **프리페치용 크론 서비스**를 하나 더 만듭니다. 같은 저장소·같은 변수에 시작 명령을 `npm run prefetch`, 크론 일정을 하루 1회로 둡니다. 하루 배치 몫 안에서 가장 오래된 업종부터 갱신하므로 업종마다 주 1회 새로고침됩니다.
5. 첫 배포 뒤 크론을 한 번 실행하면 업종·지역 목록을 동기화하고 대표 업종 캐시를 채우기 시작합니다 (하루 배치 몫 때문에 7개 업종을 다 채우는 데 이틀이 걸립니다). 바로 채우려면 `/admin/operations` 에서 "카테고리·지역 목록 동기화"를 누른 뒤 업종별 "새로고침"을 누르세요.

크론 서비스 대신 외부 스케줄러를 쓰려면 `CRON_SECRET` 을 정하고 `POST /api/cron/prefetch` 를 `Authorization: Bearer <값>` 으로 호출합니다.

## 테스트

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run lint
```

E2E 는 모의 서버와 로컬 DB 를 상대로만 돕니다. 모의 서버·프리페치·개발 서버를 띄운 뒤 실행합니다 (Playwright 필요).

```bash
npm run e2e
```

완료 기준(1단계 호출 0건, 연락처 입력 후에만 2단계, 예산 소진·429 시 동작, 원문에 없는 가격·메뉴 미생성, 동의 없이는 접수 불가, 시안 noindex → 전환 시 해제 → 삭제 시 비공개 등)과 화면 기준(390px 첫 화면, 주 버튼 56px, 쉬운 말)을 함께 확인합니다.

## 운영자가 정할 것

- **서비스 이름·문의 연락처**: `SITE_NAME`, `SITE_CONTACT` 로 바꿉니다.
- **개인정보 보유 기간**: 지금은 "상담 종료 후 1년 또는 삭제 요청 시까지"로 적혀 있습니다 (`src/components/Consent.tsx`, `src/app/privacy/page.tsx`). 실제 운영 방침에 맞게 고치세요.
- **가격**: `src/config/site.ts` 의 `PRICING`.

## 이 서비스가 하지 않는 것

대량 메일·문자 발송, 순위 상승 보장 문구, 입력·추출되지 않은 가게 정보 생성, 출처 없는 수치 표시, 전국 순위의 지역 순위 표기, API 제한 우회(재시도·키 다중화), 온라인 결제.
