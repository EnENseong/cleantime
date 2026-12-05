import type { ReactNode } from 'react';
import { getTermsGate } from '@/lib/creator/applications';
import ui from '../ui.module.css';
import { TermsGate } from './TermsGate';
import { TermsText } from './TermsText';

/**
 * 제작 공간 입구(C01·C02)에서 현재 약관 동의 여부를 확인한다.
 * 동의했으면 null, 아니면 동의 안내(약관 전문 + 동의), 확인하지 못하면 오류 안내를 돌려준다.
 * 화면 분기용이며, 실제 쓰기는 DB(creator_pack_lock·Storage 정책)가 같은 기준으로 다시 막는다.
 */
export async function studioTermsGate(userId: string, where: 'home' | 'edit'): Promise<ReactNode | null> {
  const gate = await getTermsGate(userId);
  if (!gate.ok) {
    return (
      <div className={ui.dashedBox} role="alert" style={{ marginBottom: 'var(--s5)' }}>
        <p>제작자 약관 동의 상태를 확인하지 못했어요. 잠시 후 다시 열어 주세요. 저장한 팩은 그대로 있어요.</p>
      </div>
    );
  }
  if (gate.data.agreement) return null;
  return (
    <TermsGate
      where={where}
      termsVersion={gate.data.terms.version}
      terms={<TermsText terms={gate.data.terms} headingId={`gate-terms-${where}`} />}
    />
  );
}
