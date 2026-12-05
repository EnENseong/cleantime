import Image from 'next/image';
import Link from 'next/link';
import dust from '@/assets/dust.webp';
import ui from '../ui.module.css';
import styles from './notfound.module.css';

interface Action {
  href: string;
  label: string;
}

interface Props {
  title: string;
  body: string;
  primary: Action;
  secondary: Action;
}

/**
 * 12-G-2 없는 주소 화면. 랜딩의 먼지가 빈 바닥을 두리번거린다(가만히 있을 때 움직이지 않는다).
 * 노란 버튼 하나(주 행동) + 테두리 링크 하나.
 */
export function NotFoundPanel({ title, body, primary, secondary }: Props) {
  return (
    <main className={`${ui.main} ${styles.wrap}`}>
      <div className={styles.floor} aria-hidden="true">
        <Image src={dust} alt="" width={122} height={107} className={styles.dust} priority />
      </div>
      <p className={styles.code}>404 · 찾을 수 없는 주소</p>
      <h1 className={`${ui.h1} ${styles.title}`}>{title}</h1>
      <p className={styles.body}>{body}</p>
      <div className={styles.actions}>
        <Link href={primary.href} className={ui.button}>
          {primary.label}
        </Link>
        <Link href={secondary.href} className={`${ui.button} ${styles.ghost}`}>
          {secondary.label}
        </Link>
      </div>
    </main>
  );
}
