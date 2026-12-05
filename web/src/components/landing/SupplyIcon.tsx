import type { ReactNode } from 'react';

/** 준비물 그림: 욕실 그림과 같은 잉크 선 + 파란 잔망점. dots는 잔망점 무늬의 fill 값 */
const DRAWINGS: Record<string, (dots: string) => ReactNode> = {
  'rubber-gloves': (dots) => (
    <>
      <path fill="#F39A8B" d="M33 119V86C22 76 15 64 12 53c-2-8 8-12 13-5l9 13V24c0-9 11-9 11 0V15c0-9 11-9 11 0v5c0-9 11-9 11 0v10c0-8 10-8 10 0v40c0 8-5 12-5 18v31z" />
      <path fill={dots} stroke="none" d="M62 60h14v12c0 7-5 11-5 17v29H58z" />
      <path fill="none" d="M45 24v26M56 20v30M67 30v22M33 98h39" />
      <path d="M39 60V24M28 60c4 6 8 12 8 22" fill="none" stroke="#fff" strokeWidth="3.4" opacity=".85" />
    </>
  ),
  'bath-neutral-cleaner': (dots) => (
    <>
      <path fill="#fff" d="M25 119V76c0-16 14-16 14-28h20c0 12 16 12 16 28v43z" />
      <path fill={dots} stroke="none" d="M60 62c8 4 13 7 13 16v39H60z" />
      <path fill="#2347C6" d="M25 14h38l5 8v14H36v-8H25zM37 36h24v12H37z" />
      <path fill="none" d="M36 36l-8 13" />
      <path fill="#FFD43B" d="M25 78h50v25H25z" />
      <text x="50" y="97" textAnchor="middle" fontSize="18" fontFamily="var(--f-display)" stroke="none" fill="#141614">중성</text>
      <path d="M31 74c1-8 8-11 12-18M30 18h14" fill="none" stroke="#fff" strokeWidth="3.4" opacity=".85" />
    </>
  ),
  'old-toothbrush': () => (
    <>
      <g transform="rotate(9 50 119)">
      <path fill="#fff" d="M55 14l17-5-2 8 5 1-5 5 6 3-6 4 4 5-19 1z" />
      <path fill="#2347C6" d="M43 15c0-8 12-8 12 0v25c0 8 3 14 3 24v50c0 7-16 7-16 0V64c0-10 1-16 1-24z" />
      </g>
      <path d="M46 18v22M45 70v38" fill="none" stroke="#fff" strokeWidth="3.4" opacity=".85" />
    </>
  ),
  'dry-cloth': (dots) => (
    <>
      <path fill="#FFD43B" d="M9 98h76c10 0 10 21 0 21H9c-6-6-6-15 0-21zM13 77h72c10 0 10 21 0 21H13c-6-6-6-15 0-21z" />
      <path fill={dots} stroke="none" d="M11 109h77c-1 5-3 8-5 8H11zM15 88h75c-1 5-3 8-5 8H15z" />
      <path fill="none" stroke="#2347C6" d="M27 78v19M33 78v19" />
      <path d="M20 82h26M16 103h30" fill="none" stroke="#fff" strokeWidth="3.4" opacity=".85" />
    </>
  ),
  'citric-acid': (dots) => (
    <>
      <path fill="#fff" d="M21 119l-3-70 5-16h54l5 16-3 70z" />
      <path fill={dots} stroke="none" d="M68 50h12l-3 67H66z" />
      <path fill="#2347C6" d="M23 22h54v12H23z" />
      <circle cx="48" cy="74" r="22" fill="#FFD43B" />
      <text x="48" y="80" textAnchor="middle" fontSize="15" fontFamily="var(--f-display)" stroke="none" fill="#141614">구연산</text>
      <path d="M26 54l2 40M28 27h14" fill="none" stroke="#fff" strokeWidth="3.4" opacity=".85" />
    </>
  ),
  'soft-sponge': () => (
    <>
      <path fill="#FFF3B8" d="M10 78c0-6 4-8 9-8h62c5 0 9 2 9 8v25H10z" />
      <path fill="#2347C6" d="M10 103h80v8c0 5-3 8-8 8H18c-5 0-8-3-8-8z" />
      <path fill="none" d="M26 82h.1M40 91h.1M55 80h.1M70 90h.1M79 80h.1M30 95h.1M60 96h.1" />
      <path d="M17 80v16M17 107h30" fill="none" stroke="#fff" strokeWidth="3.4" opacity=".85" />
    </>
  ),
  'squeegee': (dots) => (
    <>
      <path fill="#C6D0DE" d="M44 46h12v65c0 10-12 10-12 0z" />
      <path fill={dots} stroke="none" d="M51 48h4v64h-4z" />
      <path fill="#2347C6" d="M9 28h82l-9 18H18z" />
      <path fill="#141614" d="M8 20h84v7H8z" />
      <path d="M47 52v46M20 33h22" fill="none" stroke="#fff" strokeWidth="3.4" opacity=".85" />
    </>
  ),
  'glass-cleaner': (dots) => (
    <>
      <path fill="#DCEBF6" d="M31 119V58c0-8 8-8 8-16h20c0 8 10 8 10 16v61z" />
      <path fill={dots} stroke="none" d="M57 56c6 2 10 2 10 8v53H57z" />
      <path fill="#F0584A" d="M29 10h32l5 7v13H38v-7h-9zM38 30h22v12H38z" />
      <path fill="#fff" d="M31 70h38v25H31z" />
      <text x="50" y="89" textAnchor="middle" fontSize="17" fontFamily="var(--f-display)" stroke="none" fill="#141614">유리</text>
      <path d="M36 62c1-6 6-8 8-14M34 100v12" fill="none" stroke="#fff" strokeWidth="3.4" opacity=".85" />
    </>
  ),
  'microfiber-cloth': (dots) => (
    <>
      <path fill="#A9C4F5" d="M14 119c-7-16 4-30 8-46 10-5 46-6 57 0 3 18 14 30 7 46z" />
      <path fill={dots} stroke="none" d="M60 76c8-3 14-2 17-1 3 18 13 28 7 42H66c3-14-4-26-6-41z" />
      <path fill="none" d="M36 76c-2 16-9 25-7 42M60 74c2 17 8 28 6 44" />
      <path d="M24 82c-3 10-8 16-7 28M46 78c-1 10-3 14-3 22" fill="none" stroke="#fff" strokeWidth="3.4" opacity=".85" />
    </>
  ),
};

/** 팩에 새 준비물이 생겨도 자리가 비지 않게 쓰는 기본 그림(상자) */
const FALLBACK = (dots: string) => (
  <>
    <path fill="#fff" d="M18 119V60h64v59z" />
    <path fill={dots} stroke="none" d="M66 62h14v56H66z" />
    <path fill="#FFD43B" d="M14 44h72v16H14z" />
  </>
);

/** 같은 화면의 준비물 그림이 함께 쓰는 무늬 */
export function SupplyPattern({ id }: { id: string }) {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="#8FAAE6" opacity=".34" />
          <circle cx="2.5" cy="2.5" r=".8" fill="#2347C6" opacity=".5" />
        </pattern>
      </defs>
    </svg>
  );
}

export function SupplyIcon({ id, dots }: { id: string; dots: string }) {
  return (
    <svg viewBox="0 0 100 120" aria-hidden="true">
      {(DRAWINGS[id] ?? FALLBACK)(`url(#${dots})`)}
    </svg>
  );
}
