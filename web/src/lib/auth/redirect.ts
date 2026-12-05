import { MEMBER_HOME } from '../routes';

/** 로그인 뒤 돌아갈 수 있는 앱 내부 경로 (로그인·인증 경로 자체는 제외) */
const ALLOWED_PREFIXES = ['/packs', '/schedule', '/account', '/demo/schedule', '/studio', '/admin/reviews', '/admin/creators'] as const;
const BASE = 'http://app.invalid';
const RESTORE_MARKER = 'restored';

/** 부위 목록의 쉼표는 4회차 주소 형태(?areas=a,b) 그대로 둔다 */
function searchString(params: URLSearchParams): string {
  const text = params.toString().replaceAll('%2C', ',');
  return text ? `?${text}` : '';
}

/**
 * 외부 주소로 보내는 열린 리디렉션을 막는다.
 * '/'로 시작하는 허용된 앱 내부 경로만 받고, 아니면 null.
 */
export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 512) return null;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return null;
  }
  if (url.origin !== BASE) return null;
  const path = url.pathname;
  if (!ALLOWED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))) return null;
  url.searchParams.delete(RESTORE_MARKER);
  return path + searchString(url.searchParams);
}

/** 유효하지 않으면 내 일정으로 */
export function resolveNext(raw: unknown): string {
  return safeNextPath(raw) ?? MEMBER_HOME;
}

export function loginHref(next?: string | null, mode: 'login' | 'signup' = 'login'): string {
  const params = new URLSearchParams();
  if (mode === 'signup') params.set('mode', 'signup');
  const safe = safeNextPath(next);
  if (safe) params.set('next', safe);
  const query = params.toString();
  return query ? `/login?${query}` : '/login';
}

/** 팩 상세로 돌아갈 때 ‘불러왔어요’ 안내를 한 번 보여 주기 위한 표시를 붙인다 */
export function withRestoreMarker(path: string): string {
  if (!path.startsWith('/packs/')) return path;
  const url = new URL(path, BASE);
  url.searchParams.set(RESTORE_MARKER, '1');
  return url.pathname + searchString(url.searchParams);
}

export function hasRestoreMarker(raw: string | string[] | undefined): boolean {
  return (Array.isArray(raw) ? raw[0] : raw) === '1';
}

export type NextIntent =
  | { kind: 'pack'; packId: string; areaIds: string[] }
  | { kind: 'page' }
  | null;

/** 로그인 화면에 ‘왜 지금 로그인하는지’ 보여 주기 위해 복귀 주소를 해석한다 */
export function nextIntent(raw: unknown): NextIntent {
  const safe = safeNextPath(raw);
  if (!safe) return null;
  const url = new URL(safe, BASE);
  const match = url.pathname.match(/^\/packs\/([a-z0-9-]{1,64})$/);
  if (!match) return { kind: 'page' };
  const areaIds = (url.searchParams.get('areas') ?? '').split(',').map((s) => s.trim()).filter((s) => /^[a-z0-9-]{1,64}$/.test(s));
  return { kind: 'pack', packId: match[1], areaIds: [...new Set(areaIds)] };
}
