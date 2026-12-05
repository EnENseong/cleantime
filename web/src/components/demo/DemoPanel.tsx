'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { SCENARIO_KEYS, SCENARIOS, type ScenarioKey } from '@/data/scenarios';
import { formatShort } from '@/lib/date';
import { useSchedule } from '@/state/ScheduleProvider';
import styles from './DemoPanel.module.css';
import { DEMO_SCHEDULE } from '@/lib/routes';

/**
 * 검토 도구. 공개 화면에서는 3회차 일정 시연으로 가는 입구만,
 * 일정 시연(/demo/schedule) 안에서는 시연 데이터 전환을 보여 준다. 실제 서비스에서는 제거한다.
 */
export function DemoPanel() {
  const pathname = usePathname();
  return pathname.startsWith(DEMO_SCHEDULE) ? <ScenarioPanel /> : <DemoEntry />;
}

function DemoEntry() {
  return (
    <aside className={styles.panel} aria-labelledby="demo-title">
      <h2 id="demo-title">검토 도구</h2>
      <p>공개 서비스 메뉴와 분리된 시연 입구예요. 3회차 일정 화면과 완료 결과는 예시 데이터로 계속 확인할 수 있어요.</p>
      <Link className={styles.link} href={DEMO_SCHEDULE}>
        3회차 일정 시연 열기 →
      </Link>
    </aside>
  );
}

function ScenarioPanel() {
  const { state, dispatch } = useSchedule();
  const router = useRouter();
  const [choice, setChoice] = useState<ScenarioKey>(state.scenario);

  const restart = (event: FormEvent) => {
    event.preventDefault();
    dispatch({ type: 'loadScenario', scenario: choice });
    router.push(DEMO_SCHEDULE);
  };

  return (
    <aside className={styles.panel} aria-labelledby="demo-title">
      <h2 id="demo-title">시연 데이터</h2>
      <p>
        서비스 화면이 아닌 검토 도구예요. 기준일 {formatShort(state.today, state.today)} 고정 · 새로고침하면 처음
        상태로 돌아가요. 지금: <b>{SCENARIOS[state.scenario].label}</b>
      </p>
      <form className={styles.form} onSubmit={restart}>
        <label>
          <span>일정 상황</span>
          <select value={choice} onChange={(e) => setChoice(e.target.value as ScenarioKey)}>
            {SCENARIO_KEYS.map((key) => (
              <option key={key} value={key}>
                {SCENARIOS[key].label} — {SCENARIOS[key].desc}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">이 데이터로 다시 시작</button>
      </form>
    </aside>
  );
}
