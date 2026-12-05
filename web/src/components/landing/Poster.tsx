import styles from './landing.module.css';

interface Props {
  name: 'front' | 'side' | 'back' | 'again';
  /** 다른 그림으로 바꿀 때의 주소 */
  src?: string;
  /** pinned: 고정 장면에서만, flat: 고정 장면이 없을 때만 */
  when?: 'pinned' | 'flat';
  eager?: boolean;
}

/** 욕실 그림이 준비되기 전과 3D를 못 쓰는 기기에서 보이는 정지 그림. 같은 구도로 만들어 바뀔 때 튀지 않는다 */
export function Poster({ name, src = `/landing/scenes/${name}.webp`, when, eager = false }: Props) {
  return (
    // 화면 밖 그림은 필요할 때만 받도록 브라우저 기본 이미지 요소를 쓴다(크기가 정해진 정적 webp)
    // eslint-disable-next-line @next/next/no-img-element
    <img className={styles.poster} data-when={when} src={src} alt="" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async" />
  );
}
