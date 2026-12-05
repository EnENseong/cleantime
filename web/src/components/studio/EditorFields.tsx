'use client';

import { useId, useState, type ReactNode } from 'react';
import { CYCLE_SHORTCUTS, LIMITS, moveItem, priceModeOf, type FormField, type PriceMode, type SupplyInput } from '@/lib/studio/pack-form';
import styles from './studio.module.css';

/** 칸 이름 옆 표시: 심사 요청 때 필수인지, 없어도 되는지 */
export function Need({ optional = false }: { optional?: boolean }) {
  return optional ? <span className={styles.optional}>선택</span> : <span className={styles.need}>필수</span>;
}

interface TextProps {
  field: FormField;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: ReactNode;
  placeholder?: string;
  optional?: boolean;
  multiline?: boolean;
  numeric?: boolean;
  maxLength?: number;
  suffix?: string;
}

/** 라벨(필수/선택)·입력·안내·오류를 묶은 한 칸. 오류가 있으면 aria-invalid + 오류 문구 연결 */
export function TextField({ field, label, value, onChange, error, hint, placeholder, optional, multiline, numeric, maxLength, suffix }: TextProps) {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined;
  const common = {
    id,
    value,
    placeholder,
    'data-field': field,
    'aria-invalid': Boolean(error),
    'aria-describedby': describedBy,
    maxLength,
    className: `${styles.input}${numeric ? ` ${styles.short}` : ''}`,
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        {label} <Need optional={optional} />
      </label>
      {multiline ? (
        <textarea {...common} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <span className={styles.inputRow}>
          <input
            {...common}
            inputMode={numeric ? 'numeric' : undefined}
            autoComplete="off"
            onChange={(e) => onChange(numeric ? e.target.value.replace(/[^\d]/g, '').slice(0, 6) : e.target.value)}
          />
          {suffix && <span className={styles.suffix}>{suffix}</span>}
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

/**
 * 가격: ‘무료’ / ‘포인트 필요’ 중 하나를 먼저 고르고, 유료일 때만 금액 칸을 연다. 값은 문자열 그대로(0 = 무료).
 * 유료를 골랐지만 금액을 아직 안 적은 상태는 이 칸만 기억한다(저장 값은 빈 값).
 */
export function PriceField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const id = useId();
  const [picked, setPicked] = useState<PriceMode>(priceModeOf(value));
  const mode = priceModeOf(value) || picked;
  const pick = (next: PriceMode) => {
    setPicked(next);
    onChange(next === 'free' ? '0' : value === '0' ? '' : value);
  };
  return (
    <fieldset className={styles.choice} aria-describedby={`${id}-hint${error ? ` ${id}-err` : ''}`}>
      <legend className={styles.label}>
        가격 <Need />
      </legend>
      <div className={styles.segments}>
        <label data-on={mode === 'free'}>
          <input type="radio" name={`${id}-mode`} checked={mode === 'free'} data-field="price" onChange={() => pick('free')} />
          무료
        </label>
        <label data-on={mode === 'paid'}>
          <input type="radio" name={`${id}-mode`} checked={mode === 'paid'} onChange={() => pick('paid')} />
          포인트 필요
        </label>
      </div>
      {mode === 'paid' && (
        <span className={styles.inputRow}>
          <input
            className={`${styles.input} ${styles.short}`}
            inputMode="numeric"
            autoComplete="off"
            aria-label="가격(포인트)"
            placeholder="예: 300"
            value={value === '0' ? '' : value}
            aria-invalid={Boolean(error)}
            onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
          />
          <span className={styles.suffix}>P</span>
        </span>
      )}
      <p id={`${id}-hint`} className={styles.hint}>
        {mode === 'paid'
          ? '5P 단위. 팔리면 가격의 80%가 내 포인트로 들어와요. 구매 전에는 소개와 준비물 앞의 두 가지·개수만 보여요.'
          : '무료 팩은 다른 회원이 처음 담으면 10P, 처음 완료하면 20P를 받아요.'}
      </p>
      {error && (
        <p id={`${id}-err`} className={styles.error}>
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** 권장 주기: 숫자 칸 + 7·14·30일 바로가기 */
export function CycleField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        권장 주기 <Need />
      </label>
      <span className={styles.inputRow}>
        <input
          id={id}
          className={`${styles.input} ${styles.short}`}
          inputMode="numeric"
          autoComplete="off"
          placeholder="예: 30"
          value={value}
          data-field="cycle"
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-hint${error ? ` ${id}-err` : ''}`}
          onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
        />
        <span className={styles.suffix}>일마다</span>
        {CYCLE_SHORTCUTS.map((d) => (
          <button key={d} type="button" className={styles.chip} aria-pressed={value === String(d)} onClick={() => onChange(String(d))}>
            {d}일
          </button>
        ))}
      </span>
      <p id={`${id}-hint`} className={styles.hint}>
        {LIMITS.cycleMin}–{LIMITS.cycleMax}일. 회원이 일정에 담을 때 기본값이 돼요.
      </p>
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

/**
 * 줄 도구: 위로·아래로·지우기. 옮긴 뒤에도 포커스가 같은 줄의 같은 버튼을 따라가서(맨 끝이면 반대쪽 버튼)
 * 키보드로 여러 칸을 연달아 옮길 수 있다.
 */
function RowTools({ list, index, count, label, onMove, onRemove }: { list: string; index: number; count: number; label: string; onMove: (to: number) => void; onRemove: () => void }) {
  const move = (dir: -1 | 1) => {
    const to = index + dir;
    onMove(to);
    requestAnimationFrame(() => {
      const want = document.querySelector<HTMLButtonElement>(`[data-move="${list}:${to}:${dir}"]`);
      const other = document.querySelector<HTMLButtonElement>(`[data-move="${list}:${to}:${-dir}"]`);
      (want && !want.disabled ? want : other)?.focus();
    });
  };
  return (
    <span className={styles.rowTools}>
      <button type="button" className={styles.tool} data-move={`${list}:${index}:-1`} onClick={() => move(-1)} disabled={index === 0} aria-label={`${label} 위로`}>
        ↑
      </button>
      <button type="button" className={styles.tool} data-move={`${list}:${index}:1`} onClick={() => move(1)} disabled={index === count - 1} aria-label={`${label} 아래로`}>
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

/** 새 줄을 더한 뒤 그 줄의 첫 칸으로 포커스 */
function focusRow(list: string, index: number) {
  requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row="${list}:${index}"]`)?.focus());
}

/** ③ 준비물: 이름·용도(필수)·고르는 기준(선택). 넓은 화면은 한 줄 세 칸, 좁은 화면은 칸 이름을 위에 */
export function SupplyList({ items, onChange, error }: ListProps<SupplyInput>) {
  const id = useId();
  const set = (i: number, patch: Partial<SupplyInput>) => onChange(replaceAt(items, i, { ...items[i], ...patch }));
  return (
    <div className={styles.field} data-box="supplies">
      <p className={styles.label} id={`${id}-label`}>
        준비물 <Need /> <span className={styles.optional}>이름과 용도를 적어요. 고르는 기준은 선택</span>
      </p>
      <ol className={styles.rows} data-invalid={Boolean(error)} aria-labelledby={`${id}-label`} aria-describedby={error ? `${id}-err` : undefined}>
        {items.map((s, i) => (
          <li key={i} className={styles.rowItem}>
            <span className={styles.rowHead}>
              준비물 {i + 1}
              <RowTools list="supplies" index={i} count={items.length} label={`준비물 ${i + 1}`} onMove={(to) => onChange(moveItem(items, i, to))} onRemove={() => onChange(removeAt(items, i))} />
            </span>
            <span className={styles.supplyGrid}>
              <label>
                <span>이름</span>
                <input className={styles.input} placeholder="예: 고무장갑" maxLength={LIMITS.supplyName} value={s.name} data-row={`supplies:${i}`}
                  data-field={i === 0 ? 'supplies' : undefined} aria-invalid={Boolean(error) && !s.name.trim()} onChange={(e) => set(i, { name: e.target.value })} />
              </label>
              <label>
                <span>용도</span>
                <input className={styles.input} placeholder="예: 세제로부터 손 보호" maxLength={LIMITS.supplyText} value={s.purpose}
                  aria-invalid={Boolean(error) && !s.purpose.trim()} onChange={(e) => set(i, { purpose: e.target.value })} />
              </label>
              <label>
                <span>고르는 기준 (선택)</span>
                <input className={styles.input} placeholder="예: 손목까지 덮는 길이" maxLength={LIMITS.supplyText} value={s.criteria}
                  onChange={(e) => set(i, { criteria: e.target.value })} />
              </label>
            </span>
          </li>
        ))}
      </ol>
      {items.length < LIMITS.rows && (
        <button type="button" className={`${styles.tool} ${styles.add}`} onClick={() => { onChange([...items, { name: '', purpose: '', criteria: '' }]); focusRow('supplies', items.length); }}>
          + 준비물 추가
        </button>
      )}
      {error && <p id={`${id}-err`} className={styles.error}>{error}</p>}
    </div>
  );
}

/** ④ 청소 순서: 위에서부터 차례대로 하는 단계 */
export function StepList({ items, onChange, error }: ListProps<string>) {
  const id = useId();
  return (
    <div className={styles.field} data-box="steps">
      <p className={styles.label} id={`${id}-label`}>
        청소 순서 <Need /> <span className={styles.optional}>한 단계에 한 동작, 위에서부터 차례대로</span>
      </p>
      <ol className={styles.rows} data-invalid={Boolean(error)} aria-labelledby={`${id}-label`} aria-describedby={error ? `${id}-err` : undefined}>
        {items.map((body, i) => (
          <li key={i} className={styles.rowItem}>
            <span className={styles.rowHead}>
              {i + 1}단계
              <RowTools list="steps" index={i} count={items.length} label={`${i + 1}단계`} onMove={(to) => onChange(moveItem(items, i, to))} onRemove={() => onChange(removeAt(items, i))} />
            </span>
            <textarea className={`${styles.input} ${styles.stepInput}`} aria-label={`${i + 1}단계 내용`} maxLength={LIMITS.step} value={body}
              placeholder={i === 0 ? '예: 고무패킹을 손으로 벌려 안쪽 물기를 마른 수건으로 닦아요.' : undefined}
              data-row={`steps:${i}`} data-field={i === 0 ? 'steps' : undefined} aria-invalid={Boolean(error)} onChange={(e) => onChange(replaceAt(items, i, e.target.value))} />
          </li>
        ))}
      </ol>
      {items.length < LIMITS.rows && (
        <button type="button" className={`${styles.tool} ${styles.add}`} onClick={() => { onChange([...items, '']); focusRow('steps', items.length); }}>
          + 단계 추가
        </button>
      )}
      {error && <p id={`${id}-err`} className={styles.error}>{error}</p>}
    </div>
  );
}
