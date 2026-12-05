'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ISODate } from '@/lib/date';
import type { CompletionLog, LogPage } from '@/lib/member/calendar';
import type { MemberResult } from '@/lib/member/schedules';

export type LogResult = MemberResult<LogPage>;
export type LogStatus = 'ready' | 'loading' | 'failed';

interface Store {
  /** 지금 값이 어느 첫 조회에서 왔는지(화면을 숨겼다 다시 보여도 같은 결과를 또 적용하지 않게) */
  source: Promise<LogResult> | null;
  logs: readonly CompletionLog[];
  /** 이 날부터는 전부 읽었다. null이면 끝까지, undefined면 아직 하나도 못 읽음 */
  from: ISODate | null | undefined;
  failed: boolean;
}

/**
 * 완료 기록: 서버가 일정과 함께 시작한 첫 조회를 기다리지 않고 화면부터 보여 준다.
 * 이미 읽은 기간은 다시 묻지 않고, 아주 오래된 기간으로 갔을 때만 빠진 범위를 한 번 읽는다.
 */
export function useCompletions(first: Promise<LogResult>, readMore: (before: ISODate | null) => Promise<LogResult>, periodFrom: ISODate, today: ISODate) {
  const [store, setStore] = useState<Store>({ source: null, logs: [], from: undefined, failed: false });
  const busy = useRef(false);

  useEffect(() => {
    let live = true;
    const apply = (result: LogResult) => {
      if (!live) return;
      setStore((s) => {
        if (s.source === first) return s;
        // 새로 읽기에 실패하면 이미 본 기록은 남기되, 최신이라고 하지 않는다(from을 비움)
        return result.ok ? { source: first, failed: false, ...result.data } : { ...s, source: first, from: undefined, failed: true };
      });
    };
    first.then(apply, () => apply({ ok: false }));
    return () => {
      live = false;
    };
  }, [first]);

  const { source, from, failed } = store;
  const covered = periodFrom > today || from === null || (from !== undefined && periodFrom >= from);
  const status: LogStatus = covered ? 'ready' : failed ? 'failed' : 'loading';

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setStore((s) => ({ ...s, failed: false }));
    const before = from ?? null;
    const result = await readMore(before).catch((): LogResult => ({ ok: false }));
    busy.current = false;
    setStore((s) => {
      // 그사이 새 첫 조회가 들어왔으면 늦은 응답은 버린다
      if (s.source !== source) return s;
      if (!result.ok) return { ...s, failed: true };
      return { ...s, from: result.data.from, logs: before ? [...s.logs, ...result.data.logs] : result.data.logs };
    });
  }, [from, source, readMore]);

  const missing = source !== null && !covered && !failed && from !== undefined;
  useEffect(() => {
    if (missing) void Promise.resolve().then(load);
  }, [missing, load]);

  return { logs: store.logs, status, retry: load };
}
