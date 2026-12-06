# 청소때 웹 앱 (`web/`)

서비스 소개·기능·구조는 저장소 첫 화면의 [README](../README.md)에 있습니다. 이 문서는 앱을 직접 실행하거나 새 Supabase 프로젝트에 같은 구성을 만들 때 필요한 내용만 담습니다.

## 실행

```bash
npm install
cp .env.example .env.local   # Supabase 값을 넣을 때만. 없으면 전시관은 내장 시드로 동작
npm run dev                  # http://localhost:3000
```

| 명령 | 용도 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run build` / `npm run start` | 운영 빌드와 실행 |
| `npm run lint` / `npm run typecheck` | 린트 / 타입 검사 |
| `npm test` / `npm run test:coverage` | 단위 테스트 / 커버리지 |
| `npm run db:seed-sql` | `src/lib/catalog/seed.ts` → `supabase/seed.sql` 다시 생성(테스트가 두 파일의 일치를 확인) |

## 전시 데이터 출처

1. `NEXT_PUBLIC_SUPABASE_URL`(https)과 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`(또는 `NEXT_PUBLIC_SUPABASE_ANON_KEY`)가 있으면 Supabase에서 읽습니다.
2. 없으면 같은 내용의 로컬 시드(`src/lib/catalog/seed.ts`)를 씁니다. 로그인·일정 기능은 쓸 수 없습니다.
3. 검증용으로 서버 전용 `CATALOG_SOURCE=seed-empty`(공개 팩 0건) 또는 `seed-error`(조회 실패)를 줄 수 있습니다.

## 새 Supabase 프로젝트에 같은 구성 만들기

1. Supabase CLI를 설치합니다(`brew install supabase/tap/supabase`, 설정 파일 `supabase/config.jsonc`).
2. 대시보드에서 프로젝트를 만듭니다. Data API는 켜고, ‘새 테이블에 API 권한 자동 부여’는 끄고(마이그레이션이 `grant`를 직접 적음), ‘새 테이블 RLS 자동’은 켭니다.
3. `supabase login`, `supabase link --project-ref <ref>`를 실행합니다.
4. `supabase db push --remote --include-seed --dry-run`으로 적용 내용을 확인한 뒤 `--yes`로 마이그레이션과 시드를 적용합니다.
5. 프로젝트 설정 → API Keys의 Project URL과 **publishable 키**를 `.env.local`에 넣습니다. **secret(service_role) 키는 넣지 않습니다.**
6. Authentication 설정
   - Sign In / Providers → Email: Confirm email 켜기, Email OTP length `6`, Email OTP expiration `600`
   - Emails → SMTP Settings: 메일 발송 서버 연결(기본 발송은 프로젝트 팀원 주소로만 보냄)
   - Emails → Templates: Confirm sign up·Reset password에 `supabase/templates/confirm-signup.html`·`recovery.html` 내용과 제목을 넣기(본문의 `{{ .Token }}`이 6자리 인증번호)
   - URL Configuration: Site URL과 Redirect URLs에 앱 주소(`http://localhost:3000/**`, 배포 주소)를 추가
   - Google을 쓰려면 Google Cloud OAuth 클라이언트(리디렉션 URI `https://<ref>.supabase.co/auth/v1/callback`)를 만들고 Providers → Google에 Client ID·Secret 입력(Secret은 저장소에 넣지 않음)
7. 운영자 역할은 앱에서 줄 수 없습니다. SQL Editor에서 대상 회원의 `public.profiles.role`을 `'admin'`으로 바꿉니다.

## DB 회귀 시험

`supabase/tests/*.sql`은 트랜잭션 안에서 시험 사용자를 만들고 끝에서 `rollback`합니다.

```bash
npx supabase db query --remote --yes -f supabase/tests/12l-signup-bonus.sql
```

`11-2c-expected-price.sql`은 승인된 유료 팩이 하나 이상 있는 DB를 전제로 합니다(시드만 적용한 빈 DB에는 유료 팩이 없어 `pack_unavailable`로 실패). `11-1-creator-applications.sql`은 제작자 신청 심사 함수가 폐지되기 전(12-J 이전) 구조용입니다.

## 개발할 때 참고

- Next.js 16은 이전 버전과 다른 점이 있어 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 해당 문서를 확인합니다(`AGENTS.md`).
- 날짜·완료·선택·포인트 규칙은 `src/lib/` 아래 순수 함수에 두고, 같은 판정을 하는 DB 함수와 함께 바꿉니다.
- 저장은 반드시 DB 함수(RPC)로 합니다. 회원·제작자에게는 표 직접 쓰기 권한이 없습니다.
