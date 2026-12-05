'use client';

import { useId, useState } from 'react';
import { previewSelection, representativeSupplies, selectionAnnouncement, selectionHref, toggleArea } from '@/lib/catalog/selection';
import type { PackDetail } from '@/lib/catalog/types';
import tap from '../interaction.module.css';
import styles from './catalog.module.css';
import { AddToSchedule } from './AddToSchedule';
import { RestoreNotice } from './RestoreNotice';
import { StepPanel, SupplyPanel } from './PackGuide';

interface Props {
  pack: PackDetail;
  /** URL ?areas= 에서 검증한 처음 선택 (기본은 빈 선택) */
  initialAreaIds: string[];
  signedIn: boolean;
  /** 로그인 뒤 돌아온 경우 복원 결과를 한 번 알린다 */
  restored: boolean;
}

/** 화장실 구석 청소: 부위를 고르면 이름·수·준비물·방법이 바로 바뀐다 (R11) */
export function AreaSelector({ pack, initialAreaIds, signedIn, restored }: Props) {
  const [selected, setSelected] = useState<string[]>(initialAreaIds);
  const preview = previewSelection(pack, selected);
  const legendId = useId();

  const toggle = (areaId: string) => {
    const next = toggleArea(pack, selected, areaId);
    setSelected(next);
    // 선택을 주소에 남겨 5회차 로그인 후 같은 선택으로 돌아올 수 있게 한다 (새로고침 없음)
    window.history.replaceState(null, '', selectionHref(pack.id, next));
  };

  // 처음 들어올 때 고른 곳이 있었는지(이후 체크로 바뀌지 않게 고정)
  const [withSummary] = useState(initialAreaIds.length > 0);
  const reps = representativeSupplies(pack, selected);

  const restoredMessage = initialAreaIds.length
    ? `선택한 ${initialAreaIds.length}곳을 불러왔어요 · ${pack.areas.filter((x) => initialAreaIds.includes(x.id)).map((x) => x.name).join(', ')}`
    : '로그인했어요. 청소할 곳을 골라 주세요.';

  return (
    <>
      {restored && <RestoreNotice message={restoredMessage} cleanHref={selectionHref(pack.id, initialAreaIds)} />}
      {/* 상태 안내는 이 한 곳: ‘2곳 선택, 준비물 6가지’처럼 짧게(11-2C 보완) */}
      <p className="sr-only" role="status">
        {selectionAnnouncement(pack, selected)}
      </p>
      {/* 랜딩 등에서 이미 골라 왔을 때만 머리 아래 요약. 0곳으로 들어왔으면 그리지 않아 체크할 때 목록이 밀리지 않는다 */}
      {withSummary && (
        <section className={styles.pickSummary} data-empty={preview.needsSelection} aria-labelledby={`${legendId}-sum`}>
          <h2 id={`${legendId}-sum`} className="sr-only">
            고른 곳과 필요한 준비물
          </h2>
          {preview.needsSelection ? (
            <p className={styles.pickStatus}>청소할 곳을 한 곳 이상 골라 주세요.</p>
          ) : (
            <p className={styles.pickStatus}>
              <span className={styles.pickLine}>
                <b>고른 곳 {preview.count}곳</b> {preview.areas.map((a) => a.name).join(', ')}
              </span>
              <span className={styles.pickLine}>
                <b>준비물 {preview.supplies.length}가지</b> {reps.map((x) => x.name).join(', ')}
                {preview.supplies.length > reps.length && ` 외 ${preview.supplies.length - reps.length}가지`}
              </span>
            </p>
          )}
          <p className={styles.pickLinks}>
            <a href={`#${legendId}`}>{preview.needsSelection ? '청소할 곳 고르기 ↓' : '고른 곳 바꾸기 ↓'}</a>
            {!preview.needsSelection && <a href={`#${legendId}-supplies`}>준비물 {preview.supplies.length}가지 모두 보기 ↓</a>}
          </p>
        </section>
      )}
      <div className={styles.columns}>
        <section className={styles.panel} aria-labelledby={legendId}>
          <fieldset className={styles.areaFieldset}>
            <legend id={legendId}>
              청소할 곳 선택 <span>{pack.areas.length}곳 중</span>
            </legend>
            {/* 전시관에서 0곳으로 들어온 첫 방문: 목록이 첫 조작이 되게 한 줄 안내(일반 본문 색) */}
            {!withSummary && <p className={styles.areaPrompt}>우리 집에 있는 곳을 골라 주세요</p>}
            <ul className={styles.areaList}>
              {pack.areas.map((area) => (
                <li key={area.id}>
                  <label className={tap.pick}>
                    <input
                      type="checkbox"
                      className={tap.box}
                      checked={selected.includes(area.id)}
                      onChange={() => toggle(area.id)}
                    />
                    <span>
                      <span className={styles.areaName}>
                        <span className={tap.mark}>{area.name}</span>
                      </span>
                      <span className={styles.areaDesc}>{area.description}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        </section>

        <div className={styles.stack} id={`${legendId}-supplies`}>
          {preview.needsSelection ? (
            <p className={`${styles.panel} ${styles.hint}`}>
              고른 곳에 필요한 준비물과 방법이 여기에 나와요. 같은 준비물은 한 번만 보여 드려요.
            </p>
          ) : (
            <>
              <SupplyPanel supplies={preview.supplies} title="① 고른 곳에 필요한 준비물" />
              <StepPanel groups={preview.stepGroups} source={pack.source ?? ''} />
            </>
          )}
        </div>
      </div>
      {!preview.needsSelection && <AddToSchedule pack={pack} areaIds={selected} signedIn={signedIn} />}
    </>
  );
}
