'use client';

import { useId, type ReactNode } from 'react';
import { LIMITS, moveItem, type FormField, type SupplyInput } from '@/lib/studio/pack-form';
import styles from './studio.module.css';

interface TextProps {
  field: FormField;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: ReactNode;
  optional?: boolean;
  multiline?: boolean;
  numeric?: boolean;
  maxLength?: number;
  suffix?: string;
}

/** 라벨·입력·안내·오류를 묶은 한 칸. 오류가 있으면 aria-invalid + 오류 문구 연결 */
export function TextField({ field, label, value, onChange, error, hint, optional, multiline, numeric, maxLength, suffix }: TextProps) {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined;
  const common = {
    id,
    value,
    'data-field': field,
    'aria-invalid': Boolean(error),
    'aria-describedby': describedBy,
    maxLength,
    className: `${styles.input}${numeric ? ` ${styles.short}` : ''}`,
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        {label} {optional && <span className={styles.optional}>(선택)</span>}
      </label>
      {multiline ? (
        <textarea {...common} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <span>
          <input
            {...common}
            inputMode={numeric ? 'numeric' : undefined}
            autoComplete="off"
            onChange={(e) => onChange(numeric ? e.target.value.replace(/[^\d]/g, '').slice(0, 6) : e.target.value)}
          />
          {suffix && <span className={styles.optional}> {suffix}</span>}
        </span>
      )}
      {hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}

/** 불변 배열 도우미: 지우기, 한 줄 바꾸기 (옮기기는 moveItem) */
const removeAt = <T,>(list: readonly T[], i: number): T[] => list.filter((_, j) => j !== i);
const replaceAt = <T,>(list: readonly T[], i: number, value: T): T[] => list.map((x, j) => (j === i ? value : x));

function RowTools({ index, count, label, onMove, onRemove }: { index: number; count: number; label: string; onMove: (to: number) => void; onRemove: () => void }) {
  return (
    <span className={styles.rowTools}>
      <button type="button" className={styles.tool} onClick={() => onMove(index - 1)} disabled={index === 0} aria-label={`${label} 위로`}>
        ↑
      </button>
      <button type="button" className={styles.tool} onClick={() => onMove(index + 1)} disabled={index === count - 1} aria-label={`${label} 아래로`}>
        ↓
      </button>
      <button type="button" className={styles.tool} onClick={onRemove} aria-label={`${label} 지우기`}>
        지우기
      </button>
    </span>
  );
}

interface ListProps<T> {
  items: readonly T[];
  onChange: (items: T[]) => void;
  error?: string;
}

/** ③ 준비물: 이름·용도·고르는 기준. 순서를 바꿀 수 있고 저장 뒤에도 그 순서로 복원된다 */
export function SupplyList({ items, onChange, error }: ListProps<SupplyInput>) {
  const id = useId();
  const set = (i: number, patch: Partial<SupplyInput>) => onChange(replaceAt(items, i, { ...items[i], ...patch }));
  return (
    <div className={styles.field} data-box="supplies">
      <p className={styles.label} id={`${id}-label`}>준비물 <span className={styles.optional}>이름과 용도는 신청 때 필수</span></p>
      <ol className={styles.rows} data-invalid={Boolean(error)} aria-labelledby={`${id}-label`} aria-describedby={error ? `${id}-err` : undefined}>
        {items.map((s, i) => (
          <li key={i} className={styles.rowItem}>
            <span className={styles.rowHead}>
              준비물 {i + 1}
              <RowTools index={i} count={items.length} label={`준비물 ${i + 1}`} onMove={(to) => onChange(moveItem(items, i, to))} onRemove={() => onChange(removeAt(items, i))} />
            </span>
            <input className={styles.input} aria-label={`준비물 ${i + 1} 이름`} placeholder="이름 예: 고무장갑" maxLength={LIMITS.supplyName}
              value={s.name} data-field={i === 0 ? 'supplies' : undefined} aria-invalid={Boolean(error)} onChange={(e) => set(i, { name: e.target.value })} />
            <input className={styles.input} aria-label={`준비물 ${i + 1} 용도`} placeholder="용도 예: 세제로부터 손 보호" maxLength={LIMITS.supplyText}
              value={s.purpose} onChange={(e) => set(i, { purpose: e.target.value })} />
            <input className={styles.input} aria-label={`준비물 ${i + 1} 고르는 기준 (선택)`} placeholder="고르는 기준 (선택) 예: 손목까지 덮는 길이" maxLength={LIMITS.supplyText}
              value={s.criteria} onChange={(e) => set(i, { criteria: e.target.value })} />
          </li>
        ))}
      </ol>
      {items.length < LIMITS.rows && (
        <button type="button" className={`${styles.tool} ${styles.add}`} onClick={() => onChange([...items, { name: '', purpose: '', criteria: '' }])}>
          + 준비물 추가
        </button>
      )}
      {error && <p id={`${id}-err`} className={styles.error}>{error}</p>}
    </div>
  );
}

/** ④ 방법: 순서가 있는 단계 */
export function StepList({ items, onChange, error }: ListProps<string>) {
  const id = useId();
  return (
    <div className={styles.field} data-box="steps">
      <p className={styles.label} id={`${id}-label`}>방법 <span className={styles.optional}>위에서부터 순서대로</span></p>
      <ol className={styles.rows} data-invalid={Boolean(error)} aria-labelledby={`${id}-label`} aria-describedby={error ? `${id}-err` : undefined}>
        {items.map((body, i) => (
          <li key={i} className={styles.rowItem}>
            <span className={styles.rowHead}>
              {i + 1}단계
              <RowTools index={i} count={items.length} label={`${i + 1}단계`} onMove={(to) => onChange(moveItem(items, i, to))} onRemove={() => onChange(removeAt(items, i))} />
            </span>
            <textarea className={styles.input} aria-label={`${i + 1}단계 내용`} maxLength={LIMITS.step} value={body}
              data-field={i === 0 ? 'steps' : undefined} aria-invalid={Boolean(error)} onChange={(e) => onChange(replaceAt(items, i, e.target.value))} />
          </li>
        ))}
      </ol>
      {items.length < LIMITS.rows && (
        <button type="button" className={`${styles.tool} ${styles.add}`} onClick={() => onChange([...items, ''])}>
          + 단계 추가
        </button>
      )}
      {error && <p id={`${id}-err`} className={styles.error}>{error}</p>}
    </div>
  );
}
