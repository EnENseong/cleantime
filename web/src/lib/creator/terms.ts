/**
 * 제작자 약관·전환 안내 (순수). 12-J: 신청서(한 문장·운영자 승인)를 없애고 약관 동의만으로 제작자가 된다.
 * 같은 규칙(명시적 동의·현재 약관 버전)을 DB 함수 become_creator · agree_creator_terms가 다시 확인한다.
 */

export const TERMS_REQUIRED = '제작자 약관을 읽고 동의해 주세요.';
/** 전환 직후 제작 공간 첫 화면에 한 번 환영 안내를 띄우는 주소 */
export const WELCOME_PATH = '/studio?welcome=1';
export const TERMS_CHANGED = '약관이 새 버전으로 바뀌었어요. 바뀐 약관을 읽고 다시 동의해 주세요.';

/** A04 첫 화면 안내: 제작자가 되면 무엇을 할 수 있고 무엇이 정해져 있는지 (약관 v2와 같은 숫자) */
export const SWITCH_GUIDE = [
  { mark: '공유', text: '내가 쓰는 청소법을 준비물·순서가 있는 청소 팩으로 만들어 다른 사람과 나눠요.' },
  { mark: '가격', text: '무료로 공개하거나, 포인트가 필요한 유료 팩으로 만들 수 있어요.' },
  { mark: '적립', text: '유료 팩이 팔리면 가격의 80%, 무료 팩은 다른 회원이 처음 담으면 10P·처음 완료하면 20P, 첫 팩이 공개되면 한 번 100P가 들어와요.' },
  { mark: '심사', text: '팩은 하나씩 운영자 심사를 거쳐 전시관에 공개돼요. 반려되면 사유를 보고 고쳐 다시 요청해요.' },
  { mark: '포인트', text: '서비스 포인트는 팩을 살 때만 쓰고, 현금으로 바꾸거나 출금할 수 없어요. 유효기간은 없어요.' },
] as const;

/** 약관 원문(줄마다 ‘N. 제목: 내용’) → 화면 목록. 형식이 다르면 줄 그대로 */
export interface TermsClause {
  heading: string | null;
  text: string;
}

export function termsClauses(body: string): TermsClause[] {
  return body
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^\d+\.\s*([^:]{1,20}):\s*(.+)$/);
      return m ? { heading: m[1].trim(), text: m[2].trim() } : { heading: null, text: line.replace(/^\d+\.\s*/, '') };
    });
}
