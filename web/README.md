# 청소때 웹 앱

- **4회차 공개 영역**: `/` → `/packs` 공개 무료 루틴 전시관, `/packs/[id]` 공개 팩 상세(화장실 부위 선택, 외부 구매처 링크). 로그인 없이 볼 수 있습니다.
- **3회차 일정 시연**: `/demo/schedule`(U01), `/demo/schedule/[id]`(U05)를 예시 데이터로 보여 줍니다. 공개 메뉴와 분리되어, 화면 아래 ‘검토 도구’에서 엽니다.
- **5회차 회원 영역**: `/login`, `/account`, 회원 `/schedule`(일정 저장 전이라 빈 상태).

화면 기준은 `../docs/05-design-preview.html`과 `../docs/05-design-system.md`, 동작 기준은 `../docs/01-product-plan.md`(R01–R04, R07·R08·R11), 화면 명세는 `../docs/02-screen-spec.md`입니다.

## 5회차 로그인 (Supabase Auth)

- `/login`(로그인·가입), `/account`(내 계정·로그아웃), `/auth/callback`(가입 확인 메일 링크).
- `src/proxy.ts`가 요청마다 세션을 갱신하고 `/`(회원 → `/schedule`, 비회원 → `/packs`)와 보호 경로(`/schedule…`, `/account`)를 분기합니다.
- 팩 상세에서 비회원이 담기를 누르면 `/login?next=/packs/{id}?areas=…`로 가고, 로그인하면 같은 팩과 선택으로 돌아옵니다.
- 3회차 예시 일정은 `/demo/schedule`(화면 아래 ‘검토 도구’)로 옮겼습니다.
- Supabase 대시보드 → Authentication → URL Configuration → Redirect URLs에 `http://localhost:3000/**`(검증 서버는 `http://localhost:3100/**`, 배포 시 배포 주소도)이 있어야 가입 확인 링크와 Google 로그인이 `?next=…&flow=` 쿼리를 단 채 앱으로 돌아옵니다.

## 6회차 내 일정에 저장하기

- 회원이 팩 상세에서 담기를 누르면 `/packs/{id}/apply?areas=…`(U04)에서 첫 예정일·반복 주기를 정해 저장합니다. 저장 후 `/schedule`(U01), 카드 → `/schedule/{id}`(U05).
- DB: 마이그레이션 `20261127090000_member_schedules.sql`(`member_schedules`, `member_schedule_areas`, 저장 함수 `add_member_schedule`, 본인만 읽는 RLS). 같은 루틴은 회원당 하나라 다시 담으면 저장된 구성을 보여 줍니다.
- 회원 화면의 오늘은 실제 한국 날짜, 3회차 시연(`/demo/schedule`)은 고정 기준일 그대로입니다.

## 11-1회차 제작자 신청·심사·약관 동의

- 일반 사용자: `/account`(A02) → ‘제작자 신청하기’ → `/account/creator`(A04)에서 한 문장 + 제작자 약관 v1 동의. 상태(검토 중·반려·제작자)는 A02에서 본다. 반려되면 ‘고쳐서 다시 신청’.
- 운영자: ‘심사’ → ‘제작자 신청’ 탭 `/admin/creators`(M03) → `/admin/creators/{id}`(M04)에서 확인 두 가지로 승인하거나 사유를 적어 반려.
- 제작자: 현재 약관 동의가 없으면 `/studio`·`/studio/packs/edit`에서 한 번 동의(판매 내역은 동의 전에도 열림).
- DB: 마이그레이션 `20261130150000_creator_applications.sql`(`creator_terms`, `creator_applications`, `creator_terms_agreements`, `apply_creator`, `review_creator_application`, `agree_creator_terms`, `creator_pack_lock`에 약관 확인). 역할은 승인 함수로만 바뀐다.
- DB 검증: `supabase db query --remote --yes -f supabase/tests/11-1-creator-applications.sql`(29개 항목, 끝에 rollback). 07–11도 함께.

## 11회차 첫 자취 주말 청소 팩(묶음)

- `/packs/bundle-first-weekend`에서 드럼/통돌이를 고르면(`?device=`) 세탁조 루틴이 정해지고 침구·배수구와 함께 세 루틴이 묶인다. 구매 전에는 구성·개수만, 구매 후에는 통합 장보기·주말 작업 순서·각 일정 링크를 본다.
- U04 `/packs/bundle-first-weekend/apply?device=…`: 새로 추가 / 이미 있는 일정을 나누고 루틴마다 날짜·주기를 정한다. 전부 있으면 0P로 ‘내 일정 보기’, 구매한 묶음은 `&reapply=1`로 무료 재적용.
- DB: 마이그레이션 `20261130100000_bundle_packs.sql`(`pack_bundle_items`, `pack_bundle_steps`, `purchase_schedules`, `purchase_bundle`, `reapply_bundle`). 묶음 내용은 운영 SQL `supabase/ops/11-publish-bundle.sql`(다시 실행해도 중복 없음). 검증용 지급 `supabase/ops/11-grant-test-member.sql`.
- DB 검증: `supabase db query --remote --yes -f supabase/tests/11-bundle-purchases.sql`(27개 항목, 끝에 rollback). 07–10도 함께.

## 10회차 유료 팩 미리보기·모의 구매·정산

- 유료 팩 상세(`/packs/{id}`)는 구매 전에는 미리보기(준비물 예시 2개·개수·단계 수·가격)만 보여 줍니다. 전체 준비물·단계·출처는 현재 회원이 그 팩을 확정 구매했을 때만 DB가 내줍니다(`can_read_pack_body`, `pack_source`).
- 구매는 U04 `/packs/{id}/apply`에서 첫 예정일·주기와 잔액(보유 → 사용 → 남는 값)을 확인한 뒤 ‘500P로 구매하고 일정에 추가’. DB 함수 `purchase_pack` 한 트랜잭션이 차감·일정·구매·원장·정산(수수료 20%, 수익 80%)을 함께 처리합니다. 이미 구매했으면 재차감 없이 기존 구매를 돌려줍니다.
- 잔액은 `/account`(A02), 제작자 정산은 `/studio/sales`(C04, `my_sales`).
- 모의 포인트 지급은 앱에 없습니다. 운영 SQL `supabase/ops/10-grant-demo-points.sql`(지정 UID에 1회)로만, dry-run과 승인 뒤 실행합니다.
- DB: 마이그레이션 `20261129100000_paid_access_purchases.sql`, `20261129180000_open_paid_approval.sql`(유료 승인 보류 해제).
- DB 검증: `supabase db query --remote --yes -f supabase/tests/10-paid-purchases.sql`(21개 항목, 끝에 rollback). 07–09도 함께 다시 돌립니다.

## 9회차 운영자 심사·반려 재신청·공개

- 운영자 계정(`profiles.role = 'admin'`, 대상 UID·현재 역할을 조건으로 한 1행 변경으로만 부여)에게 메뉴 ‘심사’: `/admin/reviews`(M01) → `/admin/reviews/{id}`(M02). 다른 역할은 A03, 비회원은 로그인 후 같은 주소로.
- 반려된 팩은 제작자가 C03 → ‘수정하고 다시 신청’ → C02에서 고쳐 재신청(신청 차수 +1). 승인하면 공개 `packs`에 `creator-{원본 ID}`로 한 번만 발행되고 U02 테마 필터(`?theme=starter|overdue`)에 나옵니다. 유료 팩 승인은 10회차 D14 뒤 열림.
- DB: 마이그레이션 `20261128150000_pack_reviews.sql`(`creator_pack_reviews`, 함수 `review_creator_pack`, `is_admin()`, 운영자 열람 RLS, 공개 이미지 읽기 정책). 이미지는 경로만 저장하고 서명 주소는 요청마다 만듭니다.
- DB 검증: `supabase db query --remote --yes -f supabase/tests/09-pack-reviews.sql`(17개 항목, 끝에 rollback). 07·08도 함께 다시 돌립니다.

## 8회차 제작자 팩 작성·전시 신청

- 제작자 계정(`profiles.role = 'creator'`, 운영 작업으로만 부여)에게 메뉴 ‘제작 공간’: `/studio`(C01) → `/studio/packs/edit[?id=]`(C02) → `/studio/packs/{id}`(C03). 다른 역할은 `/forbidden`(A03), 비회원은 로그인 후 같은 주소로.
- DB: 마이그레이션 `20261128120000_creator_packs.sql`(`creator_packs`·준비물·방법, 함수 `save_creator_pack`·`submit_creator_pack`·`set_creator_pack_image`, 비공개 버킷 `pack-images`와 Storage 정책). 공개 `packs`는 그대로.
- DB 검증: `supabase db query --remote --yes -f supabase/tests/08-creator-packs.sql`(트랜잭션 안의 제작자 A·B·일반 회원으로 10개 항목, 끝에 rollback).

## 7회차 완료와 다음 예정일

- 회원 `/schedule/{id}`(U05): 현재 회차의 방법 단계 체크(누를 때 저장), ‘오늘 청소 완료’ → 같은 주소가 완료 결과로 바뀜. 오늘(한국 날짜) 완료 이력이 있으면 다시 열어도 결과 화면.
- DB: 마이그레이션 `20261128090000_member_completions.sql`(`round_no`·`last_done_date`, `member_schedule_logs`, `member_round_checks`, 함수 `complete_member_schedule`·`set_member_step_check`). 회차는 번호로 구별하고 같은 회차·같은 날 완료는 한 번.
- DB 검증: `supabase db query --remote --yes -f supabase/tests/07-member-completions.sql`(트랜잭션 안의 테스트 사용자로 13개 항목, 끝에 rollback이라 아무것도 남지 않음).

## 5-1회차 Google로 계속하기

- `/login`의 ‘Google로 계속하기’는 `signInWithGoogleAction`(서버 액션)이 같은 복귀 주소를 `/auth/callback?next=…&flow=google`로 보냅니다. 콜백은 이메일 확인 링크와 공통이고 판정 규칙은 `src/lib/auth/oauth.ts`에 있습니다.
- 설정: Google Cloud 프로젝트 `cleantime`의 웹 OAuth 클라이언트(리디렉션 URI = `https://<project-ref>.supabase.co/auth/v1/callback`) → Supabase Authentication → Sign In / Providers → Google에 Client ID·Secret 입력(Secret은 프로젝트 소유자만, 저장소에 넣지 않음).
- 동의 화면이 ‘테스트 중’이라 Google Cloud → Google 인증 플랫폼 → 대상 → 테스트 사용자에 등록한 계정만 로그인할 수 있습니다.
- 역할은 `public.profiles`(마이그레이션 `20261126120000_profiles_role.sql`, 가입 트리거로 일반 사용자). 같은 검증된 이메일의 Google 로그인은 기존 계정에 연결됩니다.

## 실행

```bash
npm install
cp .env.example .env.local   # Supabase를 연결할 때만. 없으면 로컬 시드로 동작
npm run dev                  # http://localhost:3000 → 비회원 /packs, 회원 /schedule
```

| 명령 | 용도 |
|---|---|
| `npm run build` / `npm run start` | 프로덕션 빌드와 실행 |
| `npm test` / `npm run test:coverage` | 단위 테스트 / 커버리지 |
| `npm run lint` / `npm run typecheck` | 린트 / 타입 체크 |
| `npm run db:seed-sql` | `src/lib/catalog/seed.ts` → `supabase/seed.sql` 다시 생성 (테스트가 두 파일의 일치를 확인) |

## Supabase 연결 (공개 무료 팩)

전시 데이터는 아래 순서로 정합니다. 어떤 출처를 쓰는지는 화면 아래 ‘검토 정보’에 항상 표시합니다.

1. `NEXT_PUBLIC_SUPABASE_URL`(https)과 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`(또는 `NEXT_PUBLIC_SUPABASE_ANON_KEY`)가 있으면 **Supabase**에서 읽습니다.
2. 없으면 같은 내용의 **로컬 시드**(`src/lib/catalog/seed.ts`)를 씁니다. 화면에는 ‘Supabase 미연결’로 표시됩니다.
3. 검증용으로 서버 전용 `CATALOG_SOURCE=seed-empty`(공개 팩 0건) 또는 `seed-error`(조회 실패)를 줄 수 있습니다.

처음 연결하는 절차:

현재 연결된 프로젝트는 `cleantime`(`dvzqiddplmkrbtliytgn`)이고, 마이그레이션과 시드가 적용되어 있습니다(2026-11-26). 새 환경에서 같은 구성을 만들 때는 아래 순서를 따릅니다.

1. Supabase CLI를 설치합니다(`brew install supabase/tap/supabase`, 이 프로젝트는 3.4.0 기준이며 설정 파일은 `supabase/config.jsonc`).
2. 대시보드에서 프로젝트를 만듭니다. Data API는 켜고, ‘새 테이블에 API 권한 자동 부여’는 끄고, ‘새 테이블 RLS 자동’은 켭니다.
3. 터미널에서 `supabase login`과 `supabase link --project-ref <ref>`를 실행합니다(브라우저 인증·DB 비밀번호는 본인이 입력).
4. `supabase db push --remote --include-seed --dry-run`으로 적용될 내용을 확인한 뒤, `supabase db push --remote --include-seed --yes`로 마이그레이션과 시드를 적용합니다. 원격 production이므로 dry-run 결과를 보고 적용합니다.
   CLI 없이 할 때는 SQL Editor에서 `supabase/migrations/…sql`, `supabase/seed.sql` 순서로 실행합니다.
5. 프로젝트 설정 → API Keys에서 Project URL과 **publishable 키**를 `.env.local`에 넣습니다. **secret(service_role) 키는 넣지 않습니다.**
6. 앱을 다시 실행해 ‘검토 정보’가 `Supabase 연결 (<ref>.supabase.co)`로 바뀌는지 확인합니다. 프로덕션 빌드는 `npm run build`를 다시 해야 합니다.

RLS는 `status = 'approved'`인 팩과 그 하위 데이터(부위·준비물·방법)만 `anon`·`authenticated`에게 읽기로 허용합니다. 쓰기 정책은 없습니다. 앱 조회에도 `status=approved`, `price_points=0` 조건을 명시합니다.

## 확인 순서 (예)

공개 전시관(4회차):
1. 로그아웃 상태로 `/`를 엽니다. 첫 화면에서 ‘청소할 곳 고르기’를 누릅니다.
2. ‘세면대 기둥 뒤’와 ‘수전 주변’을 고르면 준비물 6가지가 나옵니다. 고무장갑과 칫솔은 한 번만 나옵니다. 주소는 `?areas=sink-pedestal,faucet`이 됩니다.
3. ‘수전 주변’을 해제하면 1곳, 준비물 4가지가 되고, 수전 주변 방법이 빠집니다. 모두 해제하면 선택 안내가 나옵니다.
4. 전시관의 ‘세탁조’ 필터 → ‘드럼 세탁조·고무패킹 관리’ → ‘구매처 보기 ↗’를 누르면 외부 판매처(네이버쇼핑 검색 결과)가 새 창으로 열립니다.
5. `/packs/window-frame`(초안), `/packs/nope`는 ‘찾을 수 없는 팩이에요’가 나옵니다.

일정 시연(3회차, 화면 아래 ‘검토 도구 → 3회차 일정 시연 열기’):
1. 드럼 세탁조 → 준비물 일부 체크 → ‘오늘 청소 완료’ → 완료 결과 → ‘내 일정으로’ → 다른 일정을 열었다가 드럼을 다시 열어도 같은 결과
2. ‘이불 빨래’ 완료 → ‘7일 일찍 완료’, 다음 청소 2027.2.24 (수)

## 구조

```
src/
  app/packs/                 U02 전시관(/packs), U03 팩 상세(/packs/[id]), not-found
  app/schedule/              3회차 U01·U05 (예시 데이터 시연)
  components/catalog/        PublicHero, PackList, PackDetailView, AreaSelector, AddToSchedule, PackGuide
  components/schedule/       U01·U05 화면
  components/demo/           검토 도구(시연 입구·시연 데이터 전환)
  lib/catalog/               types, rows(행 검증·변환), selection(부위 선택 계산), labels,
                             catalog(출처 결정·조회), supabase-source, seed(시드 원본), seed-source
  lib/                       date.ts, schedule.ts, clock.ts
  data/, state/              3회차 예시 일정과 상태
supabase/
  migrations/                테이블·제약·RLS
  seed.sql                   자동 생성 시드 (직접 고치지 않음)
scripts/generate-seed-sql.mjs
```

구현 방식과 검증 결과는 `../docs/06-project-report.md`(3회차 8절, 4회차 9절 … 10회차 16절, 11회차 17절, 11-1회차 18절)에 있습니다.
