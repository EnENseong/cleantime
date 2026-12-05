# 청소때

[![세면대는 닦았는데, 기둥 뒤는요? — 청소때](web/public/og/og-landing.png)](https://cheongsottae.vercel.app)

> 세탁조, 침구, 배수구, 세면대 기둥 뒤처럼 "언제 닦았더라?" 싶은 청소를 루틴 팩으로 일정에 올려 두는 웹 서비스

- 배포 주소: https://cheongsottae.vercel.app
- 개인정보처리방침: https://cheongsottae.vercel.app/privacy
- 서버: Vercel(Next.js 서버 액션·라우트 핸들러, 서울 `icn1`) + Supabase(PostgreSQL·Auth·Storage, 서울 `ap-northeast-2`)
- 실전웹서비스개발 기말 프로젝트 (2026)

## 왜 만들었나

자취를 하면 설거지나 바닥 청소는 눈에 보이니까 하게 됩니다. 문제는 한 달에 한 번, 석 달에 한 번 해야 하는 청소입니다. 세탁조 곰팡이, 이불 빨래, 배수구 거름망은 더러워진 게 보일 때쯤이면 이미 늦었고, 마지막으로 언제 했는지도 기억나지 않습니다. 막상 하려고 해도 무엇을 사야 하는지, 어떤 순서로 해야 하는지 다시 찾아봐야 합니다.

청소때는 이 문제를 세 가지로 나눠 풉니다.

1. **어디를** — 화장실 구석, 세탁기, 침구, 주방 배수구처럼 장소와 부위를 고르면
2. **무엇으로, 어떻게** — 겹치는 준비물은 한 번만, 방법은 부위별로 정리된 "루틴 팩"을 보여 주고
3. **언제** — 마지막으로 한 날과 주기로 다음 청소일을 계산해 내 일정에 올립니다. 늦게 해도 다음 예정일은 실제로 한 날부터 다시 셉니다.

## 누가 쓰나

| 역할 | 하는 일 | 주요 화면 |
|---|---|---|
| 비회원 | 첫 화면에서 청소 부위를 고르고, 전시관에서 팩을 비교한다 | `/`, `/packs`, `/packs/{id}` |
| 회원(user) | 팩을 일정에 담고, 단계를 체크하고, 완료를 기록한다. 날짜를 옮긴다 | `/packs/{id}/apply`, `/schedule`, `/schedule/{id}`, `/account` |
| 제작자(creator) | 자기 팩을 만들고 심사를 신청한다. 판매 내역을 본다 | `/studio`, `/studio/packs/edit`, `/studio/sales` |
| 운영자(admin) | 팩 심사(승인·반려·테마), 제작자 신청 심사 | `/admin/reviews`, `/admin/creators` |

회원은 `/account/creator`에서 제작자를 신청할 수 있고, 운영자가 승인하면 역할이 바뀝니다. 역할은 DB 함수로만 바뀌며 앱이 직접 쓰지 않습니다.

## 이용 흐름

```mermaid
flowchart LR
  U00["첫 화면 /<br/>부위 고르기"] --> U03["팩 상세 /packs/{id}<br/>?areas=선택 부위"]
  U02["전시관 /packs<br/>장소·테마 필터"] --> U03
  U03 -->|비회원| A01["로그인 /login<br/>이메일 · Google"]
  A01 -->|같은 팩·선택 복원| U03
  U03 -->|회원| U04["일정 설정 /packs/{id}/apply<br/>첫 날짜·주기"]
  U04 --> U01["내 일정 /schedule<br/>대표 일정 · 달력"]
  U01 --> U05["청소하기 /schedule/{id}<br/>단계 체크 → 완료"]
  U05 -->|다음 예정일 = 완료일 + 주기| U01
```

## 핵심 기능

**찾기**
- 첫 화면: 3D 욕실 장면을 스크롤하며 청소 부위를 발견하고 다섯 곳 중 고른다. 선택은 주소(`?areas=`)에 남아 새로 고침·뒤로 가기·로그인 왕복 뒤에도 유지된다.
- 전시관: 장소별 탐색(전체·화장실 구석·세탁기·침구·주방 배수구), 테마 보조 필터, 묶음 팩 소개.
- 팩 상세: 고른 부위에 맞춰 준비물을 합치고(중복 제거) 방법을 부위별로 보여 준다. 구매처는 외부 새 창으로 연다.

**일정**
- 일정 담기: 마지막 청소일로 계산하거나 첫 날짜를 직접 지정, 주기 7·14·30일 바로가기. 입력란에서 Enter를 눌러도 저장되지 않고, 확정 버튼으로만 저장된다.
- 내 일정: 오늘 할 일 → 가장 오래 밀린 일 → 가장 가까운 일 순서로 대표 일정 하나를 고르고, 옆에 주간·월간 달력을 둔다. "예상 일정 보기"를 켜면 다음 예정일 + 주기로 앞으로의 날짜를 화면에서만 계산해 보여 준다(저장하지 않음).
- 청소하기: 단계 체크는 한 번에 하나씩 서버에 저장되고, 응답을 잃으면 다시 쓰지 않고 저장된 값을 읽어 비교한다. "오늘 청소 완료"는 한 트랜잭션으로 이력과 다음 예정일을 함께 바꾼다. 같은 회차를 두 탭에서 눌러도 이력은 하나만 남는다.
- 날짜 변경: 일정을 다른 날로 옮기고 10초 안에 되돌릴 수 있다(서버는 10분까지 직전 하나만 취소).

**제작·운영**
- 제작자 팩: 이름만 먼저 저장 → 준비물·단계·대표 이미지 채우기 → 심사 신청. 반려되면 사유를 보고 고쳐서 다시 신청한다(신청 차수 증가).
- 운영자 심사: 검토 4항목 확인 후 승인(테마 지정) 또는 반려(사유). 승인하면 공개 전시관에 발행된다. 오래된 화면에서 보낸 심사는 차수로 걸러진다.

**모의 포인트 구매**
- **실제 결제는 없다.** 유료 팩과 묶음 팩은 모의 포인트(P)로 "구매"한다. 포인트는 앱에서 충전할 수 없고, 운영자가 시연용으로 DB에서 지급한다.
- 구매 전에는 미리보기(이름·가격·소개, 준비물 예시 2개와 개수, 단계 수)만 보이고, 전체 준비물·단계는 구매한 회원에게만 DB가 내준다.
- 수수료 20%, 제작자 몫 80%로 원장에 기록하고 제작자는 판매 내역에서 확인한다.
- 묶음 팩(첫 자취 주말 청소 팩)은 이미 담아 둔 루틴은 그대로 두고 없는 일정만 추가한다.

## 기술 스택

| 구분 | 사용 |
|---|---|
| 프런트엔드 | Next.js 16 (App Router, `cacheComponents`), React 19, TypeScript, CSS Modules |
| 백엔드 | Next.js Server Actions · Route Handler, `src/proxy.ts`(세션 갱신·경로 분기) |
| DB | Supabase PostgreSQL 17 — RLS, `security definer` 함수(RPC) |
| 인증 | Supabase Auth — 이메일·비밀번호(메일 확인), Google OAuth, `@supabase/ssr` 쿠키 세션 |
| 파일 | Supabase Storage 비공개 버킷 `pack-images`, 요청마다 서명 주소 |
| 3D | WebGL2 직접 구현(외부 3D 라이브러리 없음) |
| 테스트 | Vitest(단위), SQL 회귀 시험(`web/supabase/tests`, 끝에서 rollback) |
| 배포 | Vercel(Root Directory `web`), GitHub |

## 시스템 구조

```mermaid
flowchart LR
  B["브라우저"] -->|HTML · 서버 액션| V
  subgraph V["Vercel (icn1)"]
    P["proxy.ts<br/>세션 쿠키 갱신 · 보호 경로"]
    S["서버 컴포넌트 · 서버 액션<br/>입력 검증(순수 함수)"]
    C["/auth/callback<br/>코드 → 세션"]
  end
  V -->|publishable 키 + 사용자 세션| SB
  subgraph SB["Supabase (ap-northeast-2)"]
    A["Auth<br/>이메일 · Google"]
    D["PostgreSQL<br/>RLS · RPC 함수"]
    ST["Storage<br/>pack-images (비공개)"]
  end
  A <-->|OAuth| G["Google"]
```

- 브라우저는 Supabase를 직접 부르지 않는다. 모든 읽기·쓰기는 Next 서버가 사용자 세션으로 요청하고, 권한 판단은 DB가 한다.
- 앱은 공개(publishable) 키만 쓴다. `service_role` 키는 앱 어디에도 없다.
- 날짜·완료·선택 계산 규칙은 `web/src/lib/` 아래 순수 함수에 있고, 같은 판정을 DB 함수도 한다(화면 판정과 DB 판정이 같은지 단위 테스트·SQL 시험으로 확인).

## 데이터 구조

```mermaid
erDiagram
  profiles ||--o{ member_schedules : "회원 일정"
  packs ||--o{ pack_areas : "부위"
  packs ||--o{ pack_steps : "단계"
  packs ||--o{ pack_supplies : "준비물 연결"
  supplies ||--o{ pack_supplies : ""
  packs ||--o{ pack_bundle_items : "묶음 구성"
  packs ||--o{ member_schedules : ""
  member_schedules ||--o{ member_schedule_areas : "고른 부위"
  member_schedules ||--o{ member_round_checks : "회차별 체크"
  member_schedules ||--o{ member_schedule_logs : "완료 이력"
  profiles ||--|| member_wallets : "모의 포인트"
  profiles ||--o{ purchases : ""
  purchases ||--o{ purchase_schedules : "구매로 생긴 일정"
  purchases ||--o{ point_ledger : "차감·수수료·수익"
  profiles ||--o{ creator_packs : "제작 초안"
  creator_packs ||--o{ creator_pack_reviews : "심사 기록"
  profiles ||--o{ creator_applications : "제작자 신청"
```

| 묶음 | 표 | 쓰기 방법 |
|---|---|---|
| 공개 팩 | `packs`, `pack_areas`, `pack_steps`, `supplies`, `pack_supplies`, `pack_bundle_items`, `pack_bundle_steps` | 시드 · 운영자 승인 함수 |
| 회원 일정 | `member_schedules`, `member_schedule_areas`, `member_round_checks`, `member_schedule_logs` | `add_member_schedule`, `set_member_step_check`, `complete_member_schedule`, `move_member_schedule` |
| 모의 구매 | `member_wallets`, `purchases`, `purchase_schedules`, `point_ledger` | `purchase_pack`, `purchase_bundle`, `reapply_bundle` |
| 제작·심사 | `creator_packs`, `creator_pack_supplies`, `creator_pack_steps`, `creator_pack_reviews` | `save_creator_pack`, `submit_creator_pack`, `review_creator_pack` |
| 역할 | `profiles`, `creator_applications`, `creator_terms`, `creator_terms_agreements` | 가입 트리거, `apply_creator`, `review_creator_application` |

마이그레이션은 `web/supabase/migrations/`, 공개 팩 시드는 `web/supabase/seed.sql`(원본 `web/src/lib/catalog/seed.ts`).

## 인증·권한·보안

- **세션**: `@supabase/ssr` 쿠키. `proxy.ts`가 매 요청 토큰을 갱신하고, 서버는 `getClaims()`(서명 검증)로 사용자를 확인한다.
- **로그인 복귀**: 복귀 주소는 `safeNextPath`가 허용한 앱 내부 경로만 받는다(외부 주소로 보내는 리디렉션 차단). 고른 부위는 서버나 쿠키에 저장하지 않고 주소로만 전달한다.
- **표 권한**: 모든 표에 RLS가 켜져 있고, 회원·제작자는 표에 직접 쓸 수 없다. 쓰기는 `security definer` 함수만 하며, 함수가 `auth.uid()`로 소유자·역할·상태를 다시 확인한다. 요청에는 회차 번호 같은 최소 값만 보내고, 완료일·다음 예정일·소유자는 DB가 정한다.
- **역할 분리**: 제작자·운영자 화면은 서버에서 역할을 확인하고(`requireCreator`, `requireAdmin`), 아니면 `/forbidden`으로 보낸다. 같은 확인을 DB 함수도 한다.
- **유료 본문**: `can_read_pack_body()`가 현재 사용자의 확정 구매를 확인한 뒤에만 준비물·단계 행을 내준다. 출처 등 일부 열은 열 단위 권한으로 숨긴다.
- **이미지**: `pack-images`는 비공개 버킷이고 제작자는 자기 초안에만 올릴 수 있다. 공개 팩 이미지는 서버가 요청마다 짧은 서명 주소를 만든다.
- **동시 요청**: 완료·구매·심사는 대상 행을 잠그고(`for update`) 이미 처리된 요청은 `already`/`exists`로 돌려준다.

## 인터랙션과 디자인

- 노란색은 누를 수 있는 것에만, 형광펜은 고른 것에만 쓴다. 기록이 바뀌는 버튼은 테두리가 더 두껍고, 처리 중에는 `disabled`와 `aria-busy`를 함께 준다.
- 완료하면 먼지 진행 줄이 끝까지 차고 결과 카드에 확인 도장과 다음 청소일 형광펜이 찍힌다. 연출은 방금 완료한 응답에서 한 번만 나온다.
- 주간·월간 달력 전환은 달력 높이만 바뀌고 화면이 저절로 스크롤되지 않는다.
- 첫 화면 3D는 스크롤 위치로 장면을 계산한다. 모션 감소 설정이거나 화면이 낮으면 장면을 고정하지 않고 정지 그림과 글로 같은 내용을 보여 준다.
- 심볼은 랜딩의 먼지를 단순화한 ‘노란 바탕 + 검은 먼지 방석 + 흰 눈’이다. 16·32px은 16 픽셀 격자에 맞춘 작은 형태를 따로 그려 탭에서도 두 눈이 보인다. 원본과 다시 뽑는 방법은 `web/brand/`(`symbol.js`, `render.sh`).
- 외부 노출: 탭 아이콘·Apple Touch Icon·manifest(홈 화면 바로가기는 브라우저에서 열림), 1200×630 공유 이미지(첫 화면은 욕실 장면, 나머지는 심볼), 팩 상세는 팩 이름·공개 소개로 제목과 공유 카드를 만든다. 회원 일정·유료 본문·고른 부위는 메타데이터에 넣지 않는다. 회원·제작자·운영자·로그인·시연 화면은 검색에서 뺀다(`robots.txt`·noindex).
- 색·글자·간격·컴포넌트 규칙은 [`docs/05-design-system.md`](docs/05-design-system.md).

## 폴더 구조

```text
.
├── README.md
├── docs/                       기획·화면 명세·디자인 시스템·와이어프레임
│   ├── 01-product-plan.md      범위, 정책 R01–R10, 데이터 경계
│   ├── 02-screen-spec.md       화면 ID(U·A·C·M)별 순서·문구·상태
│   ├── 03-wireframes.html
│   ├── 04-design-directions.html, 05-design-preview.html
│   ├── 05-design-system.md
│   └── landing-scroll-v3-2.html   첫 화면 승인 시안
└── web/                        Next.js 앱 (Vercel Root Directory)
    ├── src/
    │   ├── app/                라우트, 서버 액션(actions.ts)
    │   ├── components/         화면 컴포넌트 (landing/scene = 3D)
    │   ├── lib/                순수 규칙 함수와 DB 접근 (auth, catalog, member, studio, admin, creator)
    │   ├── fixtures/           검증용 대체 처리기 (CHECKOUT_FIXTURES=1 빌드에서만 경로 생성)
    │   └── proxy.ts            세션 갱신·경로 분기
    ├── public/landing/         첫 화면 그림
    ├── public/og/, public/brand/  공유 이미지, 앱 아이콘(512·maskable)·심볼 SVG
    ├── brand/                  심볼 원본(symbol.js)과 아이콘·공유 이미지 렌더(render.sh)
    ├── supabase/
    │   ├── migrations/         DB 구조·RLS·함수
    │   ├── tests/              SQL 회귀 시험 (끝에서 rollback)
    │   └── seed.sql
    └── vercel.json             함수 실행 지역(icn1)
```

## 로컬 실행

Node.js 24 기준.

```bash
cd web
npm install
cp .env.example .env.local   # 값 채우기 (아래)
npm run dev                  # http://localhost:3000
```

Supabase 값이 없으면 전시관은 내장 시드로 열리고 로그인·일정 기능은 "설정이 준비되지 않았어요"로 안내한다. 새 Supabase 프로젝트에 같은 구성을 만드는 순서는 [`web/README.md`](web/README.md)의 Supabase 절에 있다.

### 환경변수

| 이름 | 필수 | 설명 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 필수 | Supabase 프로젝트 주소 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 필수 | 공개(publishable) 키. 예전 이름 `NEXT_PUBLIC_SUPABASE_ANON_KEY`도 읽는다. **secret/service_role 키는 넣지 않는다** |
| `NEXT_PUBLIC_DEMO_TODAY` | 선택 | `/demo/schedule` 시연의 기준일. 비우면 2026-11-26, `real`이면 오늘 |
| `NEXT_PUBLIC_REVIEW_TOOLS` | 선택 | `1`이면 운영 빌드에서도 화면 아래 검토 도구를 보인다(개발 서버에서는 항상 보임). 배포에는 넣지 않는다 |
| `CATALOG_SOURCE` | 검증용 | `seed`·`seed-empty`·`seed-error`로 전시관 데이터 출처를 강제. 배포에는 넣지 않는다 |
| `CHECKOUT_FIXTURES` | 검증용 | `1`로 빌드하면 `/dev-fixtures/*` 대체 처리기 경로가 생긴다. 배포에는 넣지 않는다 |

`NEXT_PUBLIC_*` 값은 빌드할 때 코드에 들어가므로 바꾸면 다시 빌드·배포해야 한다.

### 테스트·빌드

```bash
cd web
npm run lint
npm run typecheck
npm test          # Vitest 단위 테스트
npm run build
```

DB 회귀 시험은 Supabase CLI로 실행한다(시험 데이터는 마지막에 rollback).

```bash
npx supabase db query --remote -f supabase/tests/07-member-completions.sql
```

### 시연 경로

- `/demo/schedule` — 3회차 일정·완료 결과 예시(고정 기준일, 브라우저 메모리 데이터)
- `/demo/agenda?case=base` 등 11가지 상황(오늘 2건·밀림·빈 일정·조회 실패 등) — 내 일정·달력 예시(고정 날짜, 화면 위 링크로 전환)

## 배포

| 대상 | 설정 |
|---|---|
| GitHub | 이 저장소. `main` = 운영 배포 |
| Vercel | 프로젝트 `cleantime`, Root Directory `web`, Next.js, Node 24, 환경변수 필수 2개(Production·Preview), 함수 지역 `icn1`(`web/vercel.json`), 운영 주소 `cheongsottae.vercel.app`(미리보기 배포는 Vercel 로그인 보호) |
| Supabase Auth | Site URL = `https://cheongsottae.vercel.app`, Redirect URLs에 `https://cheongsottae.vercel.app/**`(로컬 주소 유지) |
| Google OAuth | 승인된 리디렉션 URI는 Supabase의 `https://<project>.supabase.co/auth/v1/callback` 그대로. 그래서 Google 계정 선택 화면에는 이 인증 서버 주소(`…supabase.co`)가 보인다(커스텀 도메인·브랜드 인증은 하지 않음) |

배포 뒤 작업 흐름: 기능 브랜치 → PR → Vercel 미리보기 확인 → `main`에 병합하면 자동 배포(`main` 직접 push는 하지 않는다). 미리보기 배포도 같은 Supabase를 쓰므로 DB 마이그레이션은 앱보다 먼저, 이전 앱과도 호환되게 적용한다(`supabase db push --dry-run`으로 먼저 확인).

## 현재 범위와 남은 일

**구현됨**: 위 핵심 기능 전부(첫 화면·전시관·상세·일정 담기·내 일정·달력·청소 완료·날짜 변경·이메일/Google 로그인·제작자 팩·운영자 심사·제작자 신청·모의 포인트 구매·묶음 팩).

**하지 않은 것 / 남은 일**
- 실제 결제와 포인트 충전 없음(모의 포인트, 운영자 지급)
- 비밀번호 재설정, 이메일 변경 화면 없음
- 알림(푸시·메일) 없음 — 다음 청소일은 앱을 열어야 보인다
- 준비물 구매처는 외부 링크만, 제휴·가격 비교 없음
- 회원 가입 확인 메일은 Supabase 기본 발송을 쓴다(외부 SMTP 미연결). 기본 발송은 프로젝트 팀원 주소로만 가므로 외부 이메일 가입은 SMTP 연결 전까지 제한된다
- 달력에서 끌어서 날짜 옮기기, 포인트 체계 개편은 다음 단계
- 실기기·Safari·스크린 리더(VoiceOver) 검증은 아직 하지 않았다
