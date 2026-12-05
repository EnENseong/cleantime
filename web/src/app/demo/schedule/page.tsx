import type { Metadata } from 'next';
import { ScheduleHome } from '@/components/schedule/ScheduleHome';

export const metadata: Metadata = { title: '내 일정 (시연)' };

export default function SchedulePage() {
  return <ScheduleHome />;
}
