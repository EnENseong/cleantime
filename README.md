# 청소때

[![세면대는 닦았는데, 기둥 뒤는요? — 청소때](web/public/og/og-landing.png)](https://cheongsottae.vercel.app)

> 세탁조, 침구, 배수구, 세면대 기둥 뒤처럼 "언제 닦았더라?" 싶은 청소를 **루틴 팩**으로 골라 내 일정에 올려 두는 웹 서비스

| | |
|---|---|
| 운영 주소 | **https://cheongsottae.vercel.app** |
| 저장소 | https://github.com/EnENseong/cleantime |
| 서버 | Vercel(Next.js 서버, 서울 `icn1`) + Supabase(PostgreSQL·Auth·Storage, 서울 `ap-northeast-2`) |
| 개인정보처리방침 | https://cheongsottae.vercel.app/privacy |
| 문의 | cheongsottae@gmail.com |

실전웹서비스개발 기말 프로젝트(2026). 포인트는 **시연용 모의 포인트**이며 실제 결제는 없습니다.

---

## 목차

1. [기획 배경과 해결하려는 문제](#기획-배경과-해결하려는-문제)
2. [화면으로 보기](#화면으로-보기)
3. [주요 기능](#주요-기능)
4. [역할별 기능](#역할별-기능)
5. [포인트 구조](#포인트-구조)
6. [기술 스택과 선택 이유](#기술-스택과-선택-이유)
7. [시스템 아키텍처](#시스템-아키텍처)
8. [데이터베이스 구조](#데이터베이스-구조)
9. [인증과 권한](#인증과-권한)
10. [3D 스크롤 인터랙션과 달력](#3d-스크롤-인터랙션과-달력)
11. [디렉터리 구조](#디렉터리-구조)
12. [로컬 실행](#로컬-실행)
13. [배포 구조](#배포-구조)
14. [제한 사항](#제한-사항)

---

## 기획 배경과 해결하려는 문제

자취를 하면 설거지나 바닥 청소는 눈에 보이니까 하게 됩니다. 놓치는 것은 **한 달에 한 번, 석 달에 한 번** 해야 하는 청소입니다.

- 세탁조 곰팡이, 이불 빨래, 배수구 거름망은 더러워진 게 보일 때쯤이면 이미 늦습니다.
- 마지막으로 언제 했는지 기억나지 않습니다.
- 막상 하려고 하면 무엇을 사야 하는지, 어떤 순서로 하는지 다시 찾아봐야 합니다.

청소때는 이 문제를 세 단계로 나눠 풉니다.

| 단계 | 질문 | 청소때가 하는 일 |
|---|---|---|
| 어디를 | 우리 집에서 놓치는 곳은? | 장소(화장실 구석·세탁기·침구·주방 배수구)와 부위를 고른다 |
| 무엇으로, 어떻게 | 뭘 사서 어떤 순서로? | 고른 부위에 맞춰 준비물을 합치고(중복 제거) 방법을 부위별로 보여 준다 |
| 언제 | 다음은 언제? | 마지막으로 한 날과 주기로 다음 청소일을 계산해 내 일정에 올리고, 완료하면 **실제로 한 날 + 주기**로 다시 계산한다 |

청소 방법을 묶은 단위를 **루틴 팩**이라고 부릅니다. 기본 팩은 청소때가 작성하고(세탁조 팩은 LG전자 고객지원 안내를 출처로 표시), 회원이 제작자로 전환해 직접 만든 팩도 운영자 심사를 거쳐 전시관에 올라갑니다.

## 화면으로 보기

| 첫 화면 | 부위 고르기 |
|---|---|
| ![첫 화면](docs/screenshots/landing.jpg) | ![화장실 부위 선택](docs/screenshots/landing-select.jpg) |
| **전시관** | **팩 상세(고른 두 곳 기준)** |
| ![전시관](docs/screenshots/catalog.jpg) | ![팩 상세](docs/screenshots/pack-detail.jpg) |
| **유료 팩 미리보기** | **내 일정 달력(공개 시연 화면)** |
| ![유료 팩 미리보기](docs/screenshots/paid-preview.jpg) | ![달력](docs/screenshots/calendar.jpg) |

달력 캡처는 실제 회원 데이터가 아닌 공개 시연 화면 `/demo/agenda`입니다.

## 주요 기능

```mermaid
flowchart LR
  U00["첫 화면 /<br/>부위 고르기"] --> U03["팩 상세 /packs/{id}<br/>?areas=고른 부위"]
  U02["전시관 /packs<br/>장소·테마"] --> U03
  U03 -->|비회원| A01["로그인·가입 /login<br/>이메일 인증번호 · Google"]
  A01 -->|같은 팩·고른 부위로 복귀| U03
  U03 -->|회원| U04["일정 설정 /packs/{id}/apply<br/>첫 날짜·주기 (유료는 포인트 확인)"]
  U04 --> U01["내 일정 /schedule<br/>대표 일정 · 달력"]
  U01 --> U05["청소하기 /schedule/{id}<br/>단계 체크 → 완료"]
  U05 -->|다음 예정일 = 완료일 + 주기| U01
```

**찾기**
- 첫 화면: 3D 욕실 장면을 스크롤하며 안 보이는 곳의 때를 발견하고, 화장실 다섯 곳 중 고른다. 고른 부위는 주소(`?areas=`)에 남아 새로 고침·뒤로 가기·로그인 뒤에도 유지된다.
- 전시관: 장소별 탐색(전체·화장실 구석·세탁기·침구·주방 배수구)과 테마 보조 필터, 묶음 팩 소개.
- 팩 상세: 고른 부위의 준비물을 합쳐 보여 주고(겹치는 것은 한 번만) 방법을 부위별로 정리한다. 준비물 구매처는 외부 새 창으로 연다.

**일정**
- 일정 담기: 마지막 청소일로 계산하거나 첫 날짜를 직접 지정하고, 주기는 7·14·30일 바로가기로 고른다. 입력란에서 Enter를 눌러도 저장되지 않고 확정 버튼으로만 저장된다.
- 내 일정: 오늘 할 일 → 가장 오래 밀린 일 → 가장 가까운 일 순서로 대표 일정 하나를 크게 보여 주고, 옆에 주간·월간 달력과 다가오는 청소 목록을 둔다.
- 청소하기: 회차마다 단계를 체크하고 "오늘 청소 완료"를 누르면 완료 이력·다음 예정일·회차가 한 번에 바뀐다. 같은 회차를 두 탭에서 눌러도 이력은 하나만 남는다.
- 날짜 변경: 일정을 다른 날로 옮기고 10초 안에 실행 취소할 수 있다.

**제작·심사·구매**
- 회원은 약관 동의만으로 제작자가 되어 자기 팩을 만들고 심사를 요청한다.
- 운영자는 검토 4항목을 확인해 승인(테마 지정)하거나 사유와 함께 반려한다. 승인된 팩은 전시관에 공개된다.
- 유료 팩·묶음 팩은 모의 포인트로 구매한다. 구매 전에는 미리보기만, 구매 뒤에는 전체 준비물·단계·출처가 열린다.

## 역할별 기능

| 역할 | 할 수 있는 일 | 주요 화면 |
|---|---|---|
| 비회원 | 첫 화면에서 부위 고르기, 전시관·무료 팩 전체 보기, 유료 팩 미리보기, 가입·로그인·비밀번호 재설정 | `/`, `/packs`, `/packs/{id}`, `/login`, `/login/reset`, `/privacy` |
| 일반 회원(user) | 팩을 일정에 담기, 단계 체크·완료, 날짜 변경, 달력, 모의 포인트 충전·구매, 지갑 보기, 제작자 전환 | `/schedule`, `/schedule/{id}`, `/packs/{id}/apply`, `/account`, `/account/points`, `/account/creator` |
| 제작자(creator) | 회원 기능 + 내 팩 작성(이름만 먼저 저장 → 준비물·단계·대표 이미지 → 심사 요청), 반려 사유 확인 후 고쳐서 재요청, 판매·적립 내역 | `/studio`, `/studio/packs/edit`, `/studio/packs/{id}`, `/studio/sales` |
| 운영자(admin) | 팩 심사(대기·승인·반려 목록, 검토 4항목, 테마, 반려 사유), 이전 제작자 신청 기록 열람 | `/admin/reviews`, `/admin/reviews/{id}`, `/admin/creators` |

- 일반 회원 → 제작자: `/account/creator`에서 제작자 약관(v2)에 동의하면 DB 함수 `become_creator()`가 동의 기록과 역할 변경을 한 트랜잭션으로 처리한다. 운영자 승인 단계는 없다.
- 운영자 역할은 앱에서 부여할 수 없고 DB 관리 작업으로만 부여한다.
- 권한이 없는 화면은 `/forbidden`, 비회원이 회원 화면을 열면 로그인 뒤 같은 주소로 돌아온다.

## 포인트 구조

포인트(P)는 **시연용 모의 포인트**입니다. 실제 결제·환전·출금이 없고 유효기간도 없습니다. 잔액이 바뀌는 모든 일은 DB 내부 함수 `point_post()` 하나를 거쳐 원장(`point_ledger`)에 한 줄씩 남고, 같은 사건은 사건 키로 한 번만 처리됩니다.

```mermaid
flowchart LR
  subgraph IN["적립"]
    S["가입 환영 500P<br/>(이메일 인증 완료 시 · Google은 가입 즉시)"]
    C["모의 충전<br/>1,000 · 3,000 · 5,000P"]
    R["제작자 보상<br/>첫 팩 승인 100P<br/>내 무료 팩 첫 등록 10P · 첫 완료 20P<br/>판매가의 80%"]
  end
  W[("회원 지갑<br/>member_wallets")]
  subgraph OUT["사용"]
    P["유료 팩 · 묶음 팩 구매<br/>(현재 각 500P)"]
  end
  S --> W
  C --> W
  R --> W
  W --> P
  P -->|"수수료 20% · 제작자 80%"| R
```

| 구분 | 규칙 |
|---|---|
| 모의 충전 | `/account/points/charge`. 1,000·3,000·5,000P 중 선택, 하루 5회, 충전 뒤 잔액 50,000P 이하. 실제 결제 없이 원장에 `charge`로 기록 |
| 구매 | `purchase_pack`·`purchase_bundle` 한 트랜잭션: 지갑 잠금 → 이미 구매했는지 → 확인 화면의 가격과 DB 가격 비교 → 잔액 → 차감·구매·일정·원장 |
| 잔액 부족 | 구매 화면 → 충전 → 입력하던 날짜·주기를 그대로 들고 돌아온다(자동 구매는 하지 않음) |
| 묶음 팩 | 이미 담아 둔 루틴은 그대로 두고 없는 일정만 추가한다 |
| 정산 표시 | 제작자는 `/studio/sales`에서 판매·적립 내역을 본다(현금 정산 없음) |

## 기술 스택과 선택 이유

| 구분 | 사용 | 선택 이유 |
|---|---|---|
| 프레임워크 | Next.js 16 (App Router, Server Actions, `cacheComponents`), React 19 | 화면과 서버 처리를 한 저장소·한 배포로 묶고, 쓰기 요청을 서버 액션으로만 보내 브라우저에 DB 접근을 노출하지 않기 위해 |
| 언어 | TypeScript | 날짜·회차·포인트처럼 틀리면 안 되는 규칙을 타입과 순수 함수로 고정 |
| 스타일 | CSS Modules | 디자인 시스템(색·간격·버튼 상태)을 컴포넌트 단위로 적용, 런타임 의존성 없음 |
| DB | Supabase PostgreSQL 17 | 행 수준 보안(RLS)과 `security definer` 함수로 "누가 무엇을 쓸 수 있는가"를 DB가 판단 |
| 인증 | Supabase Auth (이메일 + 6자리 인증번호, Google OAuth), `@supabase/ssr` | 쿠키 세션을 서버에서 검증(`getClaims`)하고 별도 인증 서버를 운영하지 않기 위해 |
| 파일 | Supabase Storage 비공개 버킷 `pack-images` | 제작자 이미지를 공개 전까지 숨기고, 공개 팩만 짧은 서명 주소로 노출 |
| 메일 | Supabase Auth + Gmail SMTP | 가입·비밀번호 재설정 인증번호 발송 |
| 3D | WebGL2 직접 구현 | 첫 화면 한 장면에만 필요해 외부 3D 라이브러리 없이 번들을 작게 유지 |
| 테스트 | Vitest(단위 테스트), SQL 회귀 시험 | 화면 규칙과 DB 함수가 같은 판정을 하는지 양쪽에서 확인 |
| 배포 | Vercel + GitHub | PR마다 미리보기 배포, `main` 병합 시 운영 자동 배포, 함수 지역을 DB와 같은 서울로 |

## 시스템 아키텍처

```mermaid
flowchart LR
  B["브라우저"] -->|"HTML · 서버 액션(POST)"| V
  subgraph V["Vercel · 서울 icn1"]
    P["proxy.ts<br/>세션 쿠키 갱신 · 보호 경로 분기"]
    S["서버 컴포넌트 · 서버 액션<br/>입력 검증(순수 함수)"]
    C["/auth/callback<br/>OAuth 코드 → 세션"]
  end
  V -->|"공개 키 + 사용자 세션"| SB
  subgraph SB["Supabase · 서울 ap-northeast-2"]
    A["Auth<br/>이메일 인증번호 · Google"]
    D[("PostgreSQL<br/>RLS · RPC 함수")]
    ST["Storage<br/>pack-images(비공개)"]
  end
  A <-->|OAuth| G["Google"]
  A -->|"인증번호 메일(SMTP)"| M["Gmail"]
```

- 브라우저는 Supabase를 직접 부르지 않습니다. 읽기·쓰기는 Next 서버가 **로그인한 사용자의 세션**으로 요청하고, 권한 판단은 DB가 합니다.
- 앱은 공개(publishable) 키만 씁니다. `service_role` 키는 앱과 저장소 어디에도 없습니다.
- 날짜·완료·부위 선택·포인트 규칙은 `web/src/lib/` 아래 순수 함수에 있고, 같은 판정을 DB 함수도 합니다.

## 데이터베이스 구조

```mermaid
erDiagram
  profiles ||--|| member_wallets : "모의 포인트 잔액"
  profiles ||--o{ point_ledger : "포인트 원장"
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
  profiles ||--o{ purchases : "구매"
  purchases ||--o{ purchase_schedules : "구매로 생긴 일정"
  profiles ||--o{ creator_packs : "제작 중인 팩"
  creator_packs ||--o{ creator_pack_reviews : "심사 기록"
  profiles ||--o{ creator_terms_agreements : "약관 동의"
```

| 영역 | 표 | 쓰기 경로(RPC 함수) |
|---|---|---|
| 공개 팩 | `packs`, `pack_areas`, `pack_steps`, `supplies`, `pack_supplies`, `pack_bundle_items`, `pack_bundle_steps` | 시드, 운영자 승인(`review_creator_pack`) |
| 회원 일정 | `member_schedules`, `member_schedule_areas`, `member_round_checks`, `member_schedule_logs` | `add_member_schedule`, `set_member_step_check`, `complete_member_schedule`, `move_member_schedule` |
| 포인트·구매 | `member_wallets`, `point_ledger`, `purchases`, `purchase_schedules` | `charge_points`, `purchase_pack`, `purchase_bundle`, `reapply_bundle` (잔액 변경은 내부 `point_post`) |
| 제작·심사 | `creator_packs`, `creator_pack_supplies`, `creator_pack_steps`, `creator_pack_reviews` | `save_creator_pack`, `submit_creator_pack`, `set_creator_pack_image`, `review_creator_pack` |
| 역할·약관 | `profiles`, `creator_terms`, `creator_terms_agreements`, `creator_applications`(이전 신청 기록 보관) | 가입 트리거, `become_creator`, `agree_creator_terms` |

- 구조·RLS·함수는 `web/supabase/migrations/`(15개), 공개 팩 시드는 `web/supabase/seed.sql`(원본 `web/src/lib/catalog/seed.ts`).
- 회차는 날짜가 아니라 `round_no`로 구별합니다(한 주기 일찍 완료하면 예정일이 반복될 수 있기 때문).
- 완료일·다음 예정일·소유자·가격은 요청 값이 아니라 DB가 정합니다. 완료·구매·심사는 대상 행을 잠그고(`for update`) 이미 처리된 요청은 `already`/`exists`로 돌려줍니다.
- SQL 회귀 시험은 `web/supabase/tests/`에 있고 끝에서 `rollback`해 데이터를 남기지 않습니다.

## 인증과 권한

**가입·로그인**
- 이메일 가입: 이메일·비밀번호 → 메일로 받은 **6자리 인증번호**를 같은 화면에서 입력(유효 10분, 다시 받기 60초) → 로그인 → 원래 보던 팩·고른 부위로 복귀.
- 비밀번호 재설정(`/login/reset`): 이메일 → 6자리 인증번호 → 새 비밀번호·확인 → 로그인 화면. 발송 안내는 가입 여부와 관계없이 같은 문구입니다.
- Google 로그인: 같은 검증된 이메일의 기존 계정과 연결됩니다.

**세션과 복귀 주소**
- `@supabase/ssr` 쿠키 세션. `proxy.ts`가 요청마다 토큰을 갱신하고, 서버는 `getClaims()`(서명 검증)로 사용자를 확인합니다.
- 로그인 뒤 돌아갈 주소는 `safeNextPath`가 허용한 앱 내부 경로만 받습니다(외부로 보내는 리디렉션 차단). 고른 부위는 서버나 쿠키에 저장하지 않고 주소로만 전달합니다.

**인증번호 용도 분리**
- 가입 확인은 `verifyOtp` type `signup`(가입 확인 토큰만), 비밀번호 재설정은 type `recovery`(복구 토큰만)로 검증해 두 번호를 서로 대신 쓸 수 없습니다.
- 재설정 인증 뒤의 세션은 일반 로그인 쿠키가 아니라 `/login/reset` 경로에만 실리는 httpOnly 쿠키에 10분 동안만 두고, 비밀번호를 바꾸면 모든 세션을 정리합니다.

**권한**
- 모든 표에 RLS가 켜져 있고 회원·제작자는 표에 직접 쓸 수 없습니다. 쓰기는 `security definer` 함수만 하며, 함수가 `auth.uid()`로 소유자·역할·상태를 다시 확인합니다.
- 제작자·운영자 화면은 서버에서 역할을 확인하고(`requireCreator`, `requireAdmin`) 같은 확인을 DB 함수도 합니다.
- 유료 본문은 `can_read_pack_body()`가 현재 사용자의 확정 구매를 확인한 뒤에만 내주고, 출처 등 일부 열은 열 단위 권한으로 숨깁니다.
- 회원 화면·로그인·시연 화면은 검색엔진 색인에서 제외(`robots.txt`, noindex)합니다.

## 3D 스크롤 인터랙션과 달력

**첫 화면 3D**
- 외부 라이브러리 없이 WebGL2로 그린 욕실 한 장면을 스크롤 위치에 따라 계산합니다. 세면대 앞모습 → 옆으로 돌려 기둥 뒤 먼지 발견 → 화장실 전체에서 다섯 곳 고르기 → 준비물·첫 방법 → 청소 뒤 일정 예시 순서입니다.
- 장면 계산(`timeline.ts`, `scenes.ts`)은 순수 함수이고, 매 프레임 바뀌는 요소는 React 상태가 아니라 `stage.ts`가 DOM을 직접 갱신합니다.
- 모션 감소 설정이거나 화면 높이가 낮으면(`prefers-reduced-motion`, 높이 500px 미만) 장면을 고정하지 않고 정지 그림과 글로 같은 내용을 보여 줍니다. 터치 기기는 스크롤 위치를 직접 반영해 튐을 줄였습니다.
- 코드: `web/src/components/landing/scene/`

**내 일정 달력**
- 넓은 화면은 왼쪽(대표 일정 → 고른 날 → 오늘·밀린 일) | 오른쪽(달력 → 다가오는 청소) 두 칸입니다.
- 주간·월간은 같은 격자를 접고 펴는 방식이라 전환해도 달력 높이만 바뀌고 화면이 저절로 스크롤되지 않습니다.
- 완료는 실제로 완료한 날에 표시합니다. "예상 일정 보기"를 켜면 다음 예정일 + 주기로 앞으로의 날짜를 화면에서만 계산해 보여 줍니다(저장하지 않음, 밀린 일정 제외).
- 규칙: `web/src/lib/member/calendar.ts`, `agenda.ts`

## 디렉터리 구조

```text
.
├── README.md
├── docs/                         기획·설계 문서(개발 초기 기준)와 README 캡처
│   ├── 01-product-plan.md        범위·정책 초안
│   ├── 02-screen-spec.md         화면 ID별 명세
│   ├── 03-wireframes.html, 04-design-directions.html, 05-design-preview.html
│   ├── 05-design-system.md       색·글자·간격·컴포넌트 규칙
│   ├── landing-scroll-v3-2.html  첫 화면 승인 시안
│   └── screenshots/
└── web/                          Next.js 앱 (Vercel Root Directory)
    ├── src/
    │   ├── app/                  라우트와 서버 액션(actions.ts)
    │   ├── components/           화면 컴포넌트 (landing/scene = 3D)
    │   ├── lib/                  순수 규칙과 DB 접근
    │   │   ├── auth/             세션·복귀 주소·인증번호·역할
    │   │   ├── catalog/          전시관·팩·부위 선택·묶음
    │   │   ├── member/           일정·달력·완료·날짜 변경·포인트·구매
    │   │   ├── studio/, admin/, creator/   제작·심사·제작자 전환
    │   │   └── supabase/         서버용 Supabase 클라이언트
    │   ├── fixtures/             검증용 대체 처리기(CHECKOUT_FIXTURES=1 빌드에서만 경로 생성)
    │   └── proxy.ts              세션 갱신·경로 분기
    ├── public/                   첫 화면 그림, 팩 대표 그림, 공유 이미지, 아이콘
    ├── brand/                    심볼 원본과 아이콘·공유 이미지 렌더 스크립트
    ├── supabase/
    │   ├── migrations/           DB 구조·RLS·함수
    │   ├── tests/                SQL 회귀 시험(끝에서 rollback)
    │   ├── templates/            인증 메일 템플릿(가입·비밀번호 재설정)
    │   └── seed.sql              공개 팩 시드(자동 생성)
    └── vercel.json               함수 실행 지역(icn1)
```

`docs/`의 기획 문서는 개발 초기 기준이라 일부 정책(예: 제작자 신청·승인, 포인트 충전)이 현재 구현과 다릅니다. 동작의 기준은 코드와 이 README입니다.

## 로컬 실행

Node.js 24 기준입니다.

```bash
cd web
npm install
cp .env.example .env.local   # 값 채우기(아래 표)
npm run dev                  # http://localhost:3000
```

Supabase 값을 넣지 않으면 전시관·팩 상세는 내장 시드로 열리고, 로그인·일정 기능은 "설정이 준비되지 않았어요"로 안내합니다. 새 Supabase 프로젝트에 같은 구성을 만드는 방법은 [`web/README.md`](web/README.md)에 있습니다.

### 환경변수

| 이름 | 필수 | 설명 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 필수 | Supabase 프로젝트 주소 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 필수 | 공개(publishable) 키. 예전 이름 `NEXT_PUBLIC_SUPABASE_ANON_KEY`도 읽습니다. **secret/service_role 키는 넣지 않습니다** |
| `NEXT_PUBLIC_DEMO_TODAY` | 선택 | `/demo/schedule` 시연의 기준일. 비우면 2026-11-26, `real`이면 오늘 |
| `NEXT_PUBLIC_REVIEW_TOOLS` | 선택 | `1`이면 운영 빌드에서도 화면 아래 검토 도구를 보입니다(개발 서버는 항상 표시). 배포에는 넣지 않습니다 |
| `CATALOG_SOURCE` | 검증용 | `seed`·`seed-empty`·`seed-error`로 전시관 데이터 출처를 강제 |
| `CHECKOUT_FIXTURES` | 검증용 | `1`로 빌드하면 `/dev-fixtures/*` 대체 처리기 경로가 생깁니다. 배포에는 넣지 않습니다 |

`NEXT_PUBLIC_*` 값은 빌드할 때 코드에 들어가므로 바꾸면 다시 빌드해야 합니다. 메일 발송(SMTP)·인증번호 길이·Google OAuth는 앱 환경변수가 아니라 Supabase 대시보드에서 설정합니다.

### 검사

```bash
cd web
npm run lint
npm run typecheck
npm test          # Vitest 단위 테스트
npm run build
```

DB 회귀 시험은 Supabase CLI로 실행합니다(시험 데이터는 마지막에 rollback).

```bash
npx supabase db query --remote -f supabase/tests/07-member-completions.sql
```

### 시연 경로

- `/demo/agenda?case=base` 외 — 내 일정·달력의 여러 상황(오늘 2건·밀림·빈 일정·조회 실패 등)을 고정 날짜 예시로 보여 줍니다. 실제 회원 데이터와 분리되어 있습니다.
- `/demo/schedule` — 초기 일정·완료 결과 예시(브라우저 메모리 데이터).

## 배포 구조

```mermaid
flowchart LR
  F["기능 브랜치"] -->|PR| PV["Vercel 미리보기 배포<br/>(Vercel 로그인 보호)"]
  PV -->|확인 후 병합| MAIN["main"]
  MAIN -->|자동 배포| PROD["운영<br/>cheongsottae.vercel.app"]
  MIG["DB 마이그레이션<br/>dry-run → 적용"] -.->|앱보다 먼저| SBP[("Supabase")]
  PROD --> SBP
```

| 대상 | 설정 |
|---|---|
| GitHub | 이 저장소. `main` = 운영. `main`에 직접 push하지 않고 PR로 병합 |
| Vercel | 프로젝트 `cleantime`, Root Directory `web`, Node 24, 함수 지역 `icn1`(`web/vercel.json`), 환경변수 필수 2개(Production·Preview), 운영 주소 `cheongsottae.vercel.app` |
| Supabase Auth | Site URL `https://cheongsottae.vercel.app`, Redirect URLs에 운영 주소와 로컬 주소, 이메일 확인 켜짐(6자리 인증번호, 10분), 사용자 지정 SMTP(Gmail) |
| Google OAuth | 리디렉션 URI는 Supabase의 `https://<project>.supabase.co/auth/v1/callback`. 그래서 Google 계정 선택 화면에 인증 서버 주소(`…supabase.co`)가 보입니다 |

미리보기 배포도 같은 Supabase를 쓰므로 DB 마이그레이션은 앱보다 먼저, 이전 앱과도 호환되게 적용합니다.

## 제한 사항

- **실제 결제 없음**: 포인트는 모의 포인트이며 충전은 실제 결제 없이 원장에만 기록됩니다. 현금 정산·출금·환전이 없습니다.
- **알림 없음**: 다음 청소일은 앱을 열어야 보입니다(푸시·메일 알림 없음).
- **인증 메일**: 새로 만든 Gmail 계정에서 보내므로 받는 메일함에 따라 스팸함으로 분류될 수 있습니다. 인증번호 화면에 스팸메일함 확인 안내가 있습니다.
- **Google 로그인**: Google Cloud OAuth 동의 화면의 게시 상태에 따라 로그인할 수 있는 Google 계정이 제한될 수 있습니다. 이메일 가입은 계정 제한 없이 가능합니다.
- **앱 안 탈퇴·이메일 변경 없음**: 계정 삭제는 개인정보처리방침의 문의 이메일로 요청합니다.
- **준비물 구매처**는 외부 링크만 제공합니다(제휴·가격 비교 없음).
- **미리보기 배포의 Google 로그인**은 Supabase 허용 주소에 없어 운영 주소로 돌아갑니다(운영 주소에서는 정상).
- 실제 휴대폰 여러 기종·Safari·스크린 리더(VoiceOver) 검증은 하지 않았습니다.
