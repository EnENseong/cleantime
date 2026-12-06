import type { Metadata } from 'next';
import { shareMetadata } from '@/lib/site';
import Link from 'next/link';
import ui from '@/components/ui.module.css';
import { CATALOG_HOME } from '@/lib/routes';
import { PRIVACY_CONTACT_EMAIL, PRIVACY_DELETE_DAYS, PRIVACY_EFFECTIVE_DATE, PRIVACY_OPERATOR } from '@/lib/privacy';
import styles from './privacy.module.css';

const PRIVACY_DESCRIPTION = '청소때가 어떤 정보를 왜 모으고 얼마나 보관하는지 안내해요.';

export const metadata: Metadata = {
  title: '개인정보처리방침',
  description: PRIVACY_DESCRIPTION,
  ...shareMetadata({ title: '개인정보처리방침 | 청소때', description: PRIVACY_DESCRIPTION, path: '/privacy' }),
};

/** 처리하는 정보: 실제 화면·DB에 있는 것만 적는다(12-D). 바꾸면 이 표도 함께 고친다 */
const COLLECTED: { when: string; items: string }[] = [
  { when: '이메일로 가입·로그인', items: '이메일 주소, 비밀번호(Supabase Auth가 암호화해 보관하며 운영자도 원문을 볼 수 없어요)' },
  { when: 'Google로 로그인', items: 'Google이 알려 주는 이메일 주소, 이름, 프로필 사진 주소, Google 계정 식별값. 요청 범위는 이메일·기본 프로필뿐이에요' },
  { when: '계정', items: '역할(일반 사용자·제작자·운영자), 로그인 방식, 가입 시각, 최근 로그인 시각' },
  { when: '청소 일정', items: '담은 팩, 고른 청소 부위, 첫 예정일·다음 예정일·주기, 회차별 단계 체크, 완료한 날짜와 예정일 대비 기록, 직전 날짜 변경을 되돌리기 위한 기록' },
  { when: '제작자 전환·제작', items: '제작자 약관 동의 버전과 시각, 작성한 팩(이름·준비물·방법·대표 이미지), 팩 심사 결과와 반려 사유 (2026-12-06 전 제작자 신청 문장·결과는 기록으로 보관)' },
  { when: '모의 포인트', items: '포인트 잔액, 구매한 팩과 가격·수수료·제작자 몫, 포인트 증감 기록, 제작자의 판매 내역' },
];

const NOT_COLLECTED = [
  '실제 결제 정보(카드·계좌 번호 등). 포인트는 시연용 모의 포인트예요. 모의 충전은 실제 결제 없이 포인트만 늘고, 현금으로 바꾸거나 출금할 수 없어요.',
  '주소, 전화번호, 생년월일',
  '광고·방문 분석 도구. 이 서비스에는 설치되어 있지 않아요.',
];

/** 개인정보처리방침: 비회원·회원 모두 열 수 있는 정적 화면 */
export default function PrivacyPage() {
  const mail = `mailto:${PRIVACY_CONTACT_EMAIL}`;
  return (
    <main className={`${ui.main} ${styles.page}`}>
      <p className={styles.band}>청소때 · 시행일 {PRIVACY_EFFECTIVE_DATE}</p>
      <h1 className={ui.h1}>개인정보처리방침</h1>
      <p className={styles.lead}>
        청소때는 잊기 쉬운 청소를 일정으로 챙기도록 돕는 웹 서비스예요. 이 문서는 서비스가 어떤 정보를 왜 저장하고, 어디에서 처리하며, 어떻게
        지울 수 있는지 설명해요.
      </p>

      <ul className={styles.summary} aria-label="한눈에 보기">
        <li>실제 결제 정보는 받지 않아요</li>
        <li>광고·방문 분석 도구가 없어요</li>
        <li>삭제를 요청하면 {PRIVACY_DELETE_DAYS}일 이내에 지워요</li>
      </ul>

      <section className={styles.section} aria-labelledby="pv-purpose">
        <h2 id="pv-purpose">1. 처리 목적</h2>
        <p>회원 식별과 로그인 유지, 청소 일정 저장과 다음 청소일 계산, 제작자 전환·팩 심사, 모의 포인트 구매와 판매 내역 표시에만 정보를 써요.</p>
      </section>

      <section className={styles.section} aria-labelledby="pv-items">
        <h2 id="pv-items">2. 처리하는 정보</h2>
        <dl className={styles.table}>
          {COLLECTED.map((row) => (
            <div key={row.when}>
              <dt>{row.when}</dt>
              <dd>{row.items}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.fine}>
          로그인하지 않아도 볼 수 있는 화면(첫 화면·전시관·팩 상세)에서 고른 청소 부위는 저장하지 않고 주소(?areas=)에만 담겨요.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="pv-not">
        <h2 id="pv-not">3. 받지 않는 정보</h2>
        <ul className={styles.list}>
          {NOT_COLLECTED.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="pv-store">
        <h2 id="pv-store">4. 저장과 처리 방식</h2>
        <ul className={styles.list}>
          <li>계정·일정·포인트 기록과 제작자 이미지는 Supabase(데이터베이스·인증·파일 저장소)에 저장되고, 저장 위치는 서울 리전이에요.</li>
          <li>화면과 서버 처리는 Vercel에서 하며, 서버 함수는 서울 지역에서 실행돼요.</li>
          <li>데이터베이스 접근 정책으로 회원은 자기 기록만 읽을 수 있고, 기록은 정해진 서버 기능으로만 바뀌어요.</li>
          <li>제작자가 올린 이미지는 비공개 저장소에 보관하고, 운영자가 승인한 팩의 대표 이미지만 짧은 시간 동안 유효한 주소로 보여 줘요.</li>
          <li>쿠키는 로그인 유지에만 써요. 달력의 주간·월간 보기 설정은 사용 중인 브라우저 탭에만 저장돼요.</li>
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="pv-vendors">
        <h2 id="pv-vendors">5. 처리를 맡기는 곳</h2>
        <dl className={styles.table}>
          <div>
            <dt>Supabase</dt>
            <dd>데이터베이스, 회원 인증, 이미지 저장</dd>
          </div>
          <div>
            <dt>Vercel</dt>
            <dd>웹사이트 호스팅과 서버 실행</dd>
          </div>
          <div>
            <dt>Google</dt>
            <dd>‘Google로 계속하기’를 고른 경우의 로그인 확인, 가입·비밀번호 재설정 인증번호 메일 발송(Gmail)</dd>
          </div>
        </dl>
        <p className={styles.fine}>
          Supabase와 Vercel은 미국 기업이에요. 서비스 운영 과정에서 접속 기록(IP 주소, 접속 시각 등)이 두 회사의 운영 로그에 남을 수 있고, 이 로그는
          각 회사의 보관 정책을 따라요. 회원 정보를 다른 곳에 판매하거나 광고에 쓰지 않아요.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="pv-keep">
        <h2 id="pv-keep">6. 보관과 삭제</h2>
        <ul className={styles.list}>
          <li>계정을 쓰는 동안 위 정보를 보관해요.</li>
          <li>
            앱 안에는 탈퇴 버튼이 없어요. 아래 이메일로 삭제를 요청하면 본인 확인 뒤 {PRIVACY_DELETE_DAYS}일 이내에 계정과 그 계정의 기록을 지워요.
          </li>
          <li>열람은 내 계정·내 일정 화면에서 할 수 있고, 정정이나 삭제가 필요하면 같은 방법으로 요청해 주세요.</li>
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="pv-contact">
        <h2 id="pv-contact">7. 문의와 삭제 요청</h2>
        <dl className={styles.table}>
          <div>
            <dt>운영자</dt>
            <dd>{PRIVACY_OPERATOR}</dd>
          </div>
          <div>
            <dt>이메일</dt>
            <dd>
              <a href={mail}>{PRIVACY_CONTACT_EMAIL}</a>
            </dd>
          </div>
        </dl>
        <p className={styles.fine}>삭제를 요청할 때는 가입한 이메일 주소(또는 로그인한 Google 계정 이메일)를 함께 적어 주세요.</p>
      </section>

      <section className={styles.section} aria-labelledby="pv-change">
        <h2 id="pv-change">8. 변경</h2>
        <p>내용이 바뀌면 이 화면에 새 시행일과 함께 알려요. 현재 방침은 {PRIVACY_EFFECTIVE_DATE}부터 적용돼요.</p>
      </section>

      <p className={styles.back}>
        <Link href={CATALOG_HOME}>전시관으로</Link>
        <Link href="/">첫 화면으로</Link>
      </p>
    </main>
  );
}
