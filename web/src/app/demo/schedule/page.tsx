import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { ScheduleHome } from '@/components/schedule/ScheduleHome';

export const metadata: Metadata = { title: '내 일정 (시연)', robots: NO_INDEX };

export default function SchedulePage() {
  return <ScheduleHome />;
}
