'use client';

import { useId, useRef } from 'react';
import type { StepGroup } from '@/lib/catalog/selection';
import { todo, type CheckNotice, type CheckSyncState } from '@/lib/member/check-sync';
import detail from '../schedule/detail.module.css';
import tap from '../interaction.module.css';
import styles from './round.module.css';

/** 사용자가 이어서 할 일: 읽지 못했으면 다시 읽고, 저장된 값이 다르면 고른 값으로 저장한다 */
const RETRY: Partial<Record<CheckNotice, string>> = { unread: '다시 확인', differs: '다시 저장' };

const NOTICE: Record<CheckNotice, string> = {
  failed: '저장하지 못해 이전 상태로 되돌렸어요. 다시 눌러 주세요.',
  login: '로그인이 끝났을 수 있어요. 새로고침한 뒤 체크를 확인해 주세요.',
  unread: '저장됐는지 확인하지 못했어요.',
  differs: '이 선택은 아직 저장돼 있지 않아요.',
  checking: '저장됐는지 확인하는 중이에요…',
  confirmed: '저장된 것을 확인했어요.',
};

interface Props {
  groups: readonly StepGroup[];
  isChecked: (key: string) => boolean;
  state: CheckSyncState;
  progress: string;
  source: string;
  onToggle: (key: string) => void;
  onRetry: (key: string) => void;
}

/** 방법 · 이번 회차 체크. 저장 안내는 그 단계 바로 아래에 두고, 그 단계를 다시 누를 때까지 남긴다 */
export function StepChecks({ groups, isChecked, state, progress, source, onToggle, onRetry }: Props) {
  const titleId = useId();
  const numbered = groups.map((g, gi) => ({
    ...g,
    start: groups.slice(0, gi).reduce((n, prev) => n + prev.steps.length, 0),
  }));
  return (
    <section className={detail.panel} aria-labelledby={titleId}>
      <h2 id={titleId}>
        ② 방법 · 이번 회차 체크 <span>{progress}</span>
      </h2>
      {numbered.map((g) => (
        <div key={g.area?.id ?? 'common'}>
          {(g.area || groups.length > 1) && <h3 className={styles.group}>{g.area ? g.area.name : '먼저'}</h3>}
          <ul className={`${detail.checks} ${detail.steps}`}>
            {g.steps.map((step, i) => {
              const sync = state.steps[step.key];
              return (
                <StepItem
                  key={step.key}
                  no={String(g.start + i + 1).padStart(2, '0')}
                  body={step.body}
                  checked={isChecked(step.key)}
                  notice={sync?.notice ?? null}
                  slow={state.slow && sync !== undefined && todo(sync) !== null}
                  onToggle={() => onToggle(step.key)}
                  onRetry={() => onRetry(step.key)}
                />
              );
            })}
          </ul>
        </div>
      ))}
      <p className={detail.fine}>체크는 이번 회차에만 남아요. 다음 회차는 빈 체크로 시작해요. 출처: {source}</p>
    </section>
  );
}

interface ItemProps {
  no: string;
  body: string;
  checked: boolean;
  notice: CheckNotice | null;
  slow: boolean;
  onToggle: () => void;
  onRetry: () => void;
}

function StepItem({ no, body, checked, notice, slow, onToggle, onRetry }: ItemProps) {
  const noticeId = useId();
  const box = useRef<HTMLInputElement>(null);
  const text = notice ? NOTICE[notice] : slow ? '아직 저장하는 중이에요…' : null;
  const problem = notice !== null && notice !== 'checking' && notice !== 'confirmed';
  const retryLabel = notice && RETRY[notice];

  const retry = () => {
    // 버튼이 사라지므로 포커스를 그 단계의 체크로 옮긴다
    box.current?.focus();
    onRetry();
  };

  return (
    <li className={styles.item}>
      <label className={tap.pick}>
        <input
          ref={box}
          type="checkbox"
          className={tap.box}
          checked={checked}
          onChange={onToggle}
          aria-describedby={text ? noticeId : undefined}
        />
        <span className={detail.stepNo}>
          <span className={tap.mark}>{no}</span>
        </span>
        <span>{body}</span>
      </label>
      {text && (
        <div className={styles.stepNotice} data-problem={problem}>
          <p id={noticeId} role={problem ? 'alert' : 'status'}>
            {text}
          </p>
          {retryLabel && (
            <button type="button" onClick={retry} aria-label={`${no}번 체크 ${retryLabel}`}>
              {retryLabel}
            </button>
          )}
        </div>
      )}
    </li>
  );
}
