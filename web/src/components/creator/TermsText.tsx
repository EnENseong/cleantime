import { termsClauses } from '@/lib/creator/terms';
import type { CreatorTerms } from '@/lib/creator/applications';
import styles from './creator.module.css';

/** 약관 전문. DB에 보관한 그 버전의 원문을 그대로 그린다(동의 기록과 대조할 수 있게 버전을 함께 표시) */
export function TermsText({ terms, headingId }: { terms: CreatorTerms; headingId: string }) {
  return (
    <section className={styles.terms} aria-labelledby={headingId} tabIndex={0}>
      <h3 id={headingId}>
        {terms.title} {terms.version}
      </h3>
      <ol>
        {termsClauses(terms.body).map((c, i) => (
          <li key={i}>
            {c.heading && <b>{c.heading}</b>}
            {c.text}
          </li>
        ))}
      </ol>
    </section>
  );
}
