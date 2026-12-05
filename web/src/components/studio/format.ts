import type { PackStatus } from '@/lib/studio/packs';

/** R07 상태 이름 (12-J: 제작자가 읽는 말로 — 작성 중·심사 중·공개 중·반려) */
export const STATUS_LABEL: Record<PackStatus, string> = {
  draft: '작성 중',
  in_review: '심사 중',
  approved: '공개 중',
  rejected: '반려',
};

/** ‘11월 28일 20:15’ (한국 시각) */
export function whenKst(iso: string): string {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}
