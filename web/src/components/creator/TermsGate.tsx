import { useId, type ReactNode } from 'react';
import { agreeTermsAction } from '@/app/studio/terms-actions';
import { AgreeForm } from './AgreeForm';
import styles from './creator.module.css';

interface Props {
  termsVersion: string;
  terms: ReactNode;
  /** C01 첫 방문 안내인지, C02 편집 직전인지 */
  where: 'home' | 'edit';
}

/**
 * 기존 제작자가 현재 약관(12-J부터 v2)에 아직 동의하지 않았을 때. 역할은 그대로이고 내 팩·판매 내역은 읽을 수 있으며,
 * 새 팩 작성·편집·심사 요청 전에 한 번만 받는다. 동의하면 서버가 화면을 다시 그려 이 안내가 사라진다.
 */
export function TermsGate({ termsVersion, terms, where }: Props) {
  const id = useId();
  return (
    <section className={`${styles.section} ${styles.gate}`} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>바뀐 제작자 약관에 한 번 동의해 주세요</h2>
      <p>
        {where === 'home'
          ? '포인트 적립 기준과 제작자 전환 방식이 약관에 새로 적혔어요. 만든 팩과 판매·적립 내역은 그대로 볼 수 있고, 팩을 쓰거나 고치기 전에 한 번만 동의하면 돼요.'
          : '이 팩을 쓰거나 고치기 전에 바뀐 제작자 약관에 한 번 동의해 주세요. 동의하면 바로 편집 화면이 열려요.'}
      </p>
      <AgreeForm
        action={agreeTermsAction}
        termsVersion={termsVersion}
        terms={terms}
        checkLabel="제작자 약관을 읽고 동의해요"
        submitLabel="동의하고 계속"
        pendingLabel="저장하는 중…"
      />
    </section>
  );
}
