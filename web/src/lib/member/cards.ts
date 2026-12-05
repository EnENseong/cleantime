import { getPackNames } from '../catalog/catalog';
import type { PackNames } from '../catalog/rows';
import type { ISODate } from '../date';
import { bucketOf, type Bucket } from '../schedule';
import { listMySchedules, type MemberResult, type MemberSchedule } from './schedules';

/** U01 카드 한 장 = 저장된 일정 + 공개 팩 이름·부위 이름 */
export interface ScheduleCard extends MemberSchedule {
  title: string;
  areaNames: string[];
}

export function toCard(schedule: MemberSchedule, pack: PackNames | null): ScheduleCard {
  return {
    ...schedule,
    title: pack?.title ?? '공개가 끝난 루틴',
    areaNames: pack ? pack.areas.filter((a) => schedule.areaIds.includes(a.id)).map((a) => a.name) : [],
  };
}

export type CardGroups = Record<Bucket, ScheduleCard[]>;

/** 한국 날짜 기준으로 오늘·밀린·다가오는 구역에 한 번씩만 배치, 예정일 오름차순 */
export function groupMemberSchedules(cards: readonly ScheduleCard[], today: ISODate): CardGroups {
  const sorted = [...cards].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  const pick = (bucket: Bucket) => sorted.filter((c) => bucketOf(c.nextDueDate, today) === bucket);
  return { today: pick('today'), overdue: pick('overdue'), upcoming: pick('upcoming') };
}

/**
 * 본인 일정 목록 + 팩 이름. 일정 조회 실패는 실패로, 팩 조회 실패는 이름만 대체한다.
 * 팩 이름은 일정 수와 상관없이 한 번에 읽는다(11-2F-1, 이전에는 루틴마다 상세 조회).
 */
export async function loadScheduleCards(): Promise<MemberResult<ScheduleCard[]>> {
  const list = await listMySchedules();
  if (!list.ok) return list;
  const names = await getPackNames([...new Set(list.data.map((s) => s.routineId))]);
  return { ok: true, data: list.data.map((s) => toCard(s, (names.ok && names.data.get(s.routineId)) || null)) };
}
