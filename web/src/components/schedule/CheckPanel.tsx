import { useId, type ReactNode } from 'react';
import tap from '../interaction.module.css';
import styles from './detail.module.css';

interface Props<T> {
  title: string;
  items: readonly T[];
  checked: readonly number[];
  variant: 'supplies' | 'steps';
  onToggle: (index: number) => void;
  renderItem: (item: T, index: number) => ReactNode;
  footer?: ReactNode;
}

/** 준비물·방법 체크 패널. 진행률은 제목 오른쪽에 표시한다 (R04) */
export function CheckPanel<T>({ title, items, checked, variant, onToggle, renderItem, footer }: Props<T>) {
  const titleId = useId();
  const listClass = variant === 'steps' ? `${styles.checks} ${styles.steps}` : styles.checks;

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <h2 id={titleId}>
        {title}{' '}
        <span>
          {checked.length}/{items.length}
        </span>
      </h2>
      <ul className={listClass}>
        {items.map((item, index) => (
          <li key={index}>
            <label className={tap.pick}>
              <input
                type="checkbox"
                className={tap.box}
                checked={checked.includes(index)}
                onChange={() => onToggle(index)}
              />
              {renderItem(item, index)}
            </label>
          </li>
        ))}
      </ul>
      {footer}
    </section>
  );
}
