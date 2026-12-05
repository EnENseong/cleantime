import { describe, expect, it } from 'vitest';
import { seedFreePackRow, seedFreePackRows } from './seed-source';
import { CatalogFetchError, fetchPackRow, fetchPackRows, publicClient } from './supabase-source';

// 실제 Supabase 없이, supabase-js가 보내는 PostgREST 요청 모양과 응답 처리만 확인한다
function fakeFetch(respond: (url: URL, init: RequestInit) => { status: number; body: unknown }) {
  const calls: { url: URL; headers: Headers }[] = [];
  const impl = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    calls.push({ url, headers: new Headers(init.headers) });
    const { status, body } = respond(url, init);
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { impl, calls };
}

const config = { url: 'https://demo-project.supabase.co', key: 'public-test-key' };

describe('Supabase 조회 요청', () => {
  it('목록은 승인된 팩(무료·유료 요약)을 정렬해서, 공개 키로, 공개 열만 요청해야 한다', async () => {
    const { impl, calls } = fakeFetch(() => ({ status: 200, body: seedFreePackRows() }));
    const rows = await fetchPackRows(publicClient(config, impl));
    const { url, headers } = calls[0];
    expect(url.origin + url.pathname).toBe('https://demo-project.supabase.co/rest/v1/packs');
    expect(url.searchParams.get('status')).toBe('eq.approved');
    expect(url.searchParams.get('price_points')).toBeNull();
    // 10회차: 상세 출처는 공개 열이 아니다(열 권한도 없음)
    expect(url.searchParams.get('select')).not.toContain('source_note');
    expect(url.searchParams.get('select')).toContain('preview_supplies');
    expect(url.searchParams.get('order')).toBe('sort_order.asc');
    expect(url.searchParams.get('select')).toContain('pack_areas(id)');
    expect(headers.get('apikey')).toBe('public-test-key');
    expect(rows).toHaveLength(5);
  });

  it('상세는 id와 공개 조건으로 부위·준비물·방법을, 출처는 pack_source()로 따로 요청해야 한다', async () => {
    const row = seedFreePackRow('bathroom-corners');
    const { impl, calls } = fakeFetch((url, init) => {
      if (url.pathname.endsWith('/rpc/pack_source')) return { status: 200, body: '시연용 출처' };
      const wantsObject = new Headers(init.headers).get('accept')?.includes('vnd.pgrst.object');
      return { status: 200, body: wantsObject ? row : [row] };
    });
    const result = await fetchPackRow(publicClient(config, impl), 'bathroom-corners');
    expect(calls.some((c) => c.url.pathname.endsWith('/rpc/pack_source'))).toBe(true);
    expect(result?.source_note).toBe('시연용 출처');
    calls.splice(0, calls.length, ...calls.filter((c) => c.url.pathname.endsWith('/packs')));
    const select = calls[0].url.searchParams.get('select') ?? '';
    expect(calls[0].url.searchParams.get('id')).toBe('eq.bathroom-corners');
    expect(calls[0].url.searchParams.get('status')).toBe('eq.approved');
    expect(select).toContain('pack_supplies(area_id,sort_order,supplies(');
    expect(select).toContain('pack_steps(area_id,step_no,body)');
    expect(result?.id).toBe('bathroom-corners');
  });

  it('없는 팩은 null, 오류 응답은 CatalogFetchError여야 한다', async () => {
    const empty = fakeFetch((url) => ({ status: 200, body: url.pathname.endsWith('/rpc/pack_source') ? null : [] }));
    expect(await fetchPackRow(publicClient(config, empty.impl), 'nope')).toBeNull();
    const broken = fakeFetch(() => ({ status: 500, body: { message: 'boom', code: 'XX000' } }));
    await expect(fetchPackRows(publicClient(config, broken.impl))).rejects.toBeInstanceOf(CatalogFetchError);
  });

  it('출처를 받지 못하면(비구매자) source_note가 null — 미리보기 판정', async () => {
    const row = { ...seedFreePackRow('washer-drum')!, price_points: 500 };
    const { impl } = fakeFetch((url, init) => {
      if (url.pathname.endsWith('/rpc/pack_source')) return { status: 200, body: null };
      const wantsObject = new Headers(init.headers).get('accept')?.includes('vnd.pgrst.object');
      return { status: 200, body: wantsObject ? row : [row] };
    });
    expect((await fetchPackRow(publicClient(config, impl), 'washer-drum'))?.source_note).toBeNull();
  });
});
