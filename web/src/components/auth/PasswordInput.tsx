'use client';

import { useState, type InputHTMLAttributes, type Ref } from 'react';
import styles from './auth.module.css';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { inputRef?: Ref<HTMLInputElement> };

/** 12-L: 비밀번호 입력 + 표시·숨기기. 버튼은 눌린 상태(aria-pressed)로 읽히고 입력란과 이름이 연결된다 */
export function PasswordInput({ inputRef, id, ...rest }: Props) {
  const [shown, setShown] = useState(false);
  return (
    <div className={styles.passwordBox}>
      <input ref={inputRef} id={id} type={shown ? 'text' : 'password'} autoCapitalize="off" autoCorrect="off" spellCheck={false} {...rest} />
      <button type="button" className={styles.reveal} aria-pressed={shown} aria-controls={id} aria-label={shown ? '비밀번호 숨기기' : '비밀번호 표시'} onClick={() => setShown((v) => !v)}>
        {shown ? '숨기기' : '표시'}
      </button>
    </div>
  );
}
