import { describe, expect, it } from 'vitest';
import { pendingSelection } from '../catalog/selection';
import { seedFreePackRow } from '../catalog/seed-source';
import { toPackDetail } from '../catalog/rows';
import { hasRestoreMarker, loginHref, nextIntent, resolveNext, safeNextPath, withRestoreMarker } from './redirect';
import { decideRoute, isProtectedPath } from './routing';

const bathroom = toPackDetail(seedFreePackRow('bathroom-corners')!);

describe('복귀 주소 검증 (열린 리디렉션 방지)', () => {
  it('허용된 앱 내부 경로만 받아야 한다', () => {
    expect(safeNextPath('/packs/bathroom-corners?areas=sink-pedestal,faucet')).toBe('/packs/bathroom-corners?areas=sink-pedestal,faucet');
    expect(safeNextPath('/schedule')).toBe('/schedule');
    expect(safeNextPath('/account')).toBe('/account');
    expect(safeNextPath('/demo/schedule/drum')).toBe('/demo/schedule/drum');
  });

  it('외부·이상한 주소는 거부해야 한다', () => {
    for (const bad of [
      'https://evil.example/packs', '//evil.example/packs', '/\\evil.example', 'javascript:alert(1)',
      'packs', '/login', '/auth/callback', '/packsevil', '/%0d%0aSet-Cookie:x', '/packs\n', '', undefined, 42,
    ]) {
      expect(safeNextPath(bad), String(bad)).toBeNull();
    }
  });

  it('유효하지 않으면 내 일정으로 보내야 한다', () => {
    expect(resolveNext('https://evil.example')).toBe('/schedule');
    expect(resolveNext(null)).toBe('/schedule');
  });

  it('복원 표시는 복귀 주소에 남기지 않고, 팩 상세에만 붙여야 한다', () => {
    expect(safeNextPath('/packs/washer-drum?restored=1')).toBe('/packs/washer-drum');
    expect(withRestoreMarker('/packs/washer-drum')).toBe('/packs/washer-drum?restored=1');
    expect(withRestoreMarker('/schedule')).toBe('/schedule');
    expect(hasRestoreMarker('1')).toBe(true);
    expect(hasRestoreMarker(undefined)).toBe(false);
  });
});

describe('팩에서 시작한 로그인 (선택 전달)', () => {
  it('4회차 pendingSelection.returnTo가 로그인 주소와 해석을 거쳐 그대로 전달되어야 한다', () => {
    const pending = pendingSelection(bathroom, ['faucet', 'sink-pedestal']);
    const href = loginHref(pending.returnTo);
    expect(href).toBe('/login?next=%2Fpacks%2Fbathroom-corners%3Fareas%3Dsink-pedestal%2Cfaucet');
    const next = new URL(href, 'http://x').searchParams.get('next');
    expect(nextIntent(next)).toEqual({ kind: 'pack', packId: 'bathroom-corners', areaIds: ['sink-pedestal', 'faucet'] });
    expect(withRestoreMarker(resolveNext(next))).toBe('/packs/bathroom-corners?areas=sink-pedestal,faucet&restored=1');
  });

  it('부위가 없는 팩·일반 화면·가입 모드도 복귀 주소를 유지해야 한다', () => {
    expect(nextIntent('/packs/washer-drum')).toEqual({ kind: 'pack', packId: 'washer-drum', areaIds: [] });
    expect(nextIntent('/account')).toEqual({ kind: 'page' });
    expect(nextIntent('https://evil.example')).toBeNull();
    expect(loginHref('/packs/washer-drum', 'signup')).toBe('/login?mode=signup&next=%2Fpacks%2Fwasher-drum');
    expect(loginHref('https://evil.example')).toBe('/login');
  });
});

describe('세션별 화면 분기', () => {
  it('첫 주소는 회원이면 내 일정, 비회원이면 그대로 랜딩(11-2A)', () => {
    expect(decideRoute('/', '', true)).toEqual({ type: 'redirect', to: '/schedule' });
    expect(decideRoute('/', '', false)).toEqual({ type: 'next' });
    // 랜딩에서 고른 부위가 주소에 있어도 회원은 내 일정으로, 비회원은 그대로
    expect(decideRoute('/', '?areas=faucet', true)).toEqual({ type: 'redirect', to: '/schedule' });
    expect(decideRoute('/', '?areas=faucet', false)).toEqual({ type: 'next' });
  });

  it('전시관은 회원·비회원 모두 바로 열린다', () => {
    expect(decideRoute('/packs', '?category=washer', false)).toEqual({ type: 'next' });
    expect(decideRoute('/packs', '', true)).toEqual({ type: 'next' });
  });

  it('비회원이 개인 화면을 열면 원래 주소를 들고 로그인으로', () => {
    expect(decideRoute('/schedule/abc', '?x=1', false)).toEqual({ type: 'redirect', to: '/login?next=%2Fschedule%2Fabc%3Fx%3D1' });
    expect(decideRoute('/account', '', false)).toEqual({ type: 'redirect', to: '/login?next=%2Faccount' });
    expect(decideRoute('/account', '', true)).toEqual({ type: 'next' });
  });

  it('공개 화면과 예시 일정 시연은 누구나 열 수 있어야 한다', () => {
    expect(decideRoute('/packs/bathroom-corners', '', false)).toEqual({ type: 'next' });
    expect(decideRoute('/demo/schedule', '', false)).toEqual({ type: 'next' });
    expect(isProtectedPath('/schedulex')).toBe(false);
  });

  it('6회차 일정 등록(U04)은 회원 전용, 비회원은 같은 선택을 들고 로그인으로', () => {
    expect(isProtectedPath('/packs/bathroom-corners/apply')).toBe(true);
    expect(isProtectedPath('/packs/bathroom-corners')).toBe(false);
    expect(decideRoute('/packs/bathroom-corners/apply', '?areas=faucet', false)).toEqual({
      type: 'redirect',
      to: '/login?next=%2Fpacks%2Fbathroom-corners%2Fapply%3Fareas%3Dfaucet',
    });
  });

  it('회원이 로그인 화면을 열면 복귀 주소로, 없거나 이상하면 내 일정으로', () => {
    expect(decideRoute('/login', '?next=%2Fpacks%2Fwasher-drum', true)).toEqual({ type: 'redirect', to: '/packs/washer-drum?restored=1' });
    expect(decideRoute('/login', '?next=https%3A%2F%2Fevil.example', true)).toEqual({ type: 'redirect', to: '/schedule' });
    expect(decideRoute('/login', '', false)).toEqual({ type: 'next' });
  });
});

describe('로그인 폼 검증과 오류 문구', async () => {
  const { authErrorMessage, parseAuthMode, validateCredentials } = await import('./form');

  it('입력 오류를 해당 칸에 돌려주고 이메일은 다시 채워 줘야 한다', () => {
    expect(validateCredentials('', '', 'login')).toEqual({
      ok: false,
      state: { status: 'error', fieldErrors: { email: '이메일을 입력해 주세요.', password: '비밀번호를 입력해 주세요.' }, email: '' },
    });
    const bad = validateCredentials(' Name@Example ', '12', 'signup');
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.state.fieldErrors.email).toContain('형식');
      expect(bad.state.fieldErrors.password).toContain('6자 이상');
      expect(bad.state.email).toBe('name@example');
    }
    expect(validateCredentials('a@b.co', '12', 'login')).toEqual({ ok: true, email: 'a@b.co', password: '12' });
  });

  it('Supabase 오류 코드를 사용자 문구로 바꿔야 한다', () => {
    expect(authErrorMessage('invalid_credentials', 'login')).toContain('맞지 않아요');
    expect(authErrorMessage('email_not_confirmed', 'login')).toContain('확인 메일');
    expect(authErrorMessage('something_new', 'signup')).toContain('가입하지 못했어요');
    expect(parseAuthMode('signup')).toBe('signup');
    expect(parseAuthMode(['x'])).toBe('login');
  });

  it('기본 메일 발송이 막힌 주소는 다시 시도 대신 Google 가입을 안내해야 한다 (12-D)', () => {
    const text = authErrorMessage('email_address_not_authorized', 'signup');
    expect(text).toContain('Google로 계속하기');
    expect(text).not.toContain('잠시 후 다시 시도');
  });
});

describe('상세 조회 실패 후 다시 시도 (4회차 보완)', async () => {
  const { retryHref, parseAreaParam } = await import('../catalog/selection');

  it('다시 시도 주소에 고른 부위를 순서대로 보존해야 한다', () => {
    expect(retryHref('bathroom-corners', 'sink-pedestal,faucet')).toBe('/packs/bathroom-corners?areas=sink-pedestal,faucet');
    expect(retryHref('bathroom-corners', 'faucet,<script>,faucet,BAD')).toBe('/packs/bathroom-corners?areas=faucet');
    expect(retryHref('washer-drum', undefined)).toBe('/packs/washer-drum');
  });

  it('다시 받은 상세에서는 실제로 있는 부위만 복원해야 한다', () => {
    const href = retryHref('bathroom-corners', 'sink-pedestal,removed-area,faucet');
    const areas = new URL(href, 'http://x').searchParams.get('areas') ?? undefined;
    expect(parseAreaParam(bathroom, areas)).toEqual(['sink-pedestal', 'faucet']);
  });
});

describe('8회차 제작 공간 /studio', () => {
  it('비회원이 열면 로그인 후 같은 내부 주소로 돌아온다', () => {
    expect(decideRoute('/studio/packs/edit', '?id=abc', false)).toEqual({
      type: 'redirect',
      to: '/login?next=%2Fstudio%2Fpacks%2Fedit%3Fid%3Dabc',
    });
    expect(safeNextPath('/studio/packs/edit?id=abc')).toBe('/studio/packs/edit?id=abc');
    expect(decideRoute('/studio', '', true)).toEqual({ type: 'next' });
  });

  it('비슷한 이름의 다른 경로는 허용하지 않는다', () => {
    expect(safeNextPath('/studiox')).toBeNull();
  });
});

describe('9회차 운영자 심사 /admin/reviews', () => {
  it('비회원은 로그인 후 원래 M02로 돌아온다', () => {
    expect(decideRoute('/admin/reviews/abc', '', false)).toEqual({ type: 'redirect', to: '/login?next=%2Fadmin%2Freviews%2Fabc' });
    expect(safeNextPath('/admin/reviews/abc')).toBe('/admin/reviews/abc');
  });

  it('심사 밖의 /admin 경로는 복귀 주소로 허용하지 않는다', () => {
    expect(safeNextPath('/admin/users')).toBeNull();
  });
});

describe('11-1회차 제작자 신청 /account/creator · /admin/creators', () => {
  it('비회원이 신청 화면을 열면 로그인 후 같은 신청 화면으로 돌아온다', () => {
    expect(decideRoute('/account/creator', '', false)).toEqual({ type: 'redirect', to: '/login?next=%2Faccount%2Fcreator' });
    expect(resolveNext('/account/creator')).toBe('/account/creator');
  });

  it('운영자 제작자 신청 목록·검토도 로그인 후 원래 화면으로', () => {
    expect(decideRoute('/admin/creators/abc', '', false)).toEqual({ type: 'redirect', to: '/login?next=%2Fadmin%2Fcreators%2Fabc' });
    expect(safeNextPath('/admin/creators')).toBe('/admin/creators');
    expect(safeNextPath('/admin/creatorsx')).toBeNull();
  });
});

describe('이메일 가입 사전 안내 (12-F)', async () => {
  const { SIGNUP_EMAIL_NOTE } = await import('./form');

  it('메일 제한과 Google 대안을 알리되 모두 가입된다고 단정하지 않아야 한다', () => {
    expect(SIGNUP_EMAIL_NOTE).toContain('일부 이메일 주소');
    expect(SIGNUP_EMAIL_NOTE).toContain('Google로 계속하기');
    expect(SIGNUP_EMAIL_NOTE).not.toMatch(/누구나|모든/);
  });
});
