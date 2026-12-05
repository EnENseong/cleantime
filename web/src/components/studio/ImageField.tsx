'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { packImageAction } from '@/app/studio/actions';
import styles from './studio.module.css';

interface Props {
  packId: string;
  initialUrl: string | null;
  /** 한 번도 저장하지 않은 새 팩이면 이미지를 올릴 곳(초안 행)이 아직 없다 */
  saved: boolean;
  onLocked: () => void;
}

/**
 * 대표 이미지(선택). 고르는 즉시 따로 저장한다 — 실패해도 이전 이미지와 폼의 다른 입력은 그대로.
 * 비공개 버킷이라 미리보기는 소유자용 짧은 서명 주소로 보여 준다.
 */
export function ImageField({ packId, initialUrl, saved, onLocked }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const send = (data: FormData) =>
    start(async () => {
      setMessage(null);
      const res = await packImageAction(packId, data).catch(() => null);
      if (input.current) input.current.value = '';
      if (!res) return setMessage('연결이 끊겨 이미지를 저장하지 못했어요. 이전 이미지와 작성 중인 내용은 그대로예요.');
      if (!res.ok) {
        setMessage(res.message);
        if (res.locked) onLocked();
        return;
      }
      setUrl(res.url);
      setMessage(res.url ? '대표 이미지를 저장했어요.' : '대표 이미지를 뺐어요.');
    });

  const upload = (file: File | undefined) => {
    if (!file) return;
    const data = new FormData();
    data.set('image', file);
    send(data);
  };

  const remove = () => {
    const data = new FormData();
    data.set('remove', '1');
    send(data);
  };

  return (
    <div className={styles.image}>
      <label htmlFor={id} className={styles.label}>
        대표 이미지 <span className={styles.optional}>(선택 · JPG·PNG·WEBP 2MB까지)</span>
      </label>
      {url && (
        // 비공개 버킷의 서명 주소(만료 있음)라 next/image 최적화 대상이 아니다
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="대표 이미지 미리보기" className={styles.preview} width={320} height={240} />
      )}
      <div className={styles.imageTools}>
        <input
          ref={input}
          id={id}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={!saved || pending}
          aria-describedby={`${id}-hint`}
          onChange={(e) => upload(e.target.files?.[0])}
        />
        {url && (
          <button type="button" className={styles.tool} onClick={remove} disabled={pending}>
            이미지 빼기
          </button>
        )}
      </div>
      <p id={`${id}-hint`} className={styles.hint}>
        {saved ? '고르면 바로 저장돼요. 없어도 신청할 수 있어요.' : '이름을 적고 임시 저장하면 이미지를 올릴 수 있어요.'}
        {pending && ' 올리는 중…'}
      </p>
      <p className={styles.hint} role="status">
        {message}
      </p>
    </div>
  );
}
