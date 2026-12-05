'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { loginHref } from '@/lib/auth/redirect';
import { bundleApplyHref, bundleHref, DEVICE_LABELS, DEVICES, type Device } from '@/lib/catalog/bundle';
import { priceLabel } from '@/lib/catalog/labels';
import ui from '../ui.module.css';
import styles from './catalog.module.css';
import b from './bundle.module.css';
import { RestoreNotice } from './RestoreNotice';

/** 구성 루틴 한 줄에 공개해도 되는 값(무료 팩 요약) */
export interface RoutineBrief {
  id: string;
  title: string;
  conditionLabel: string;
  cycleDays: number | null;
  /** 기기에 따라 바뀌는 항목(세탁조)이면 true */
  byDevice: boolean;
}

export interface DeviceOption {
  routines: RoutineBrief[];
  /** 세 루틴을 합친 장보기 가짓수(이름 목록은 구매 후에만) */
  supplyCount: number;
}

interface Props {
  packId: string;
  title: string;
  price: number;
  stepCount: number;
  previewSupplies: string[];
  options: Record<Device, DeviceOption>;
  initialDevice: Device | null;
  signedIn: boolean;
  restored: boolean;
}

/**
 * U03 묶음 미리보기(비회원·비구매자): 대상·가격(머리) → 드럼/통돌이 선택 → 그 기기의 세 루틴(이름·조건·기본 주기)
 * → 구매 후 받을 구성 → ‘일정과 가격 확인’. 처음에는 기기를 직접 고른다(기본값 없음).
 * 고른 기기는 주소(?device=)에 남겨 로그인 왕복·새로고침에서 복원한다. 장보기 이름 목록·작업 순서 원문은 받지 않는다(D14).
 */
export function BundlePreview({ packId, title, price, stepCount, previewSupplies, options, initialDevice, signedIn, restored }: Props) {
  const [device, setDevice] = useState<Device | null>(initialDevice);
  const legendId = useId();
  const pick = (next: Device) => {
    setDevice(next);
    window.history.replaceState(null, '', bundleHref(packId, next));
  };
  const option = device ? options[device] : null;
  const href = device ? (signedIn ? bundleApplyHref(packId, device) : loginHref(bundleHref(packId, device))) : null;

  return (
    <>
      {restored && (
        <RestoreNotice
          message={initialDevice ? `로그인했어요. 고른 ${DEVICE_LABELS[initialDevice]} 그대로 돌아왔어요.` : '로그인했어요. 세탁기 종류를 골라 주세요.'}
          cleanHref={bundleHref(packId, initialDevice)}
        />
      )}
      <div className={styles.columns}>
        <section className={styles.panel} aria-labelledby={legendId}>
          <h2 id={legendId}>
            우리 집 세탁기 <span>{device ? DEVICE_LABELS[device] : '먼저 골라 주세요'}</span>
          </h2>
          <fieldset className={b.deviceSet}>
            <legend>세탁기 종류에 맞는 세탁조 루틴을 넣어 드려요</legend>
            <div className={b.deviceChips}>
              {DEVICES.map((d) => (
                <label key={d} className={b.deviceChip} data-checked={device === d}>
                  <input type="radio" name={`${legendId}-device`} value={d} checked={device === d} onChange={() => pick(d)} />
                  {DEVICE_LABELS[d]}
                </label>
              ))}
            </div>
            <p className={b.deviceHint}>모르면 뚜껑이 위에 있으면 통돌이, 문이 앞에 있으면 드럼이에요.</p>
          </fieldset>
          <h2>
            담기는 루틴 <span>{option ? `${option.routines.length}개` : ''}</span>
          </h2>
          {option ? (
            <ul className={b.routines} aria-live="polite">
              {option.routines.map((r) => (
                <li key={r.id} className={b.routine} data-device={r.byDevice}>
                  <span className={b.routineTitle}>{r.title}</span>
                  <span className={b.routineMeta}>
                    {r.conditionLabel} · 기본 {r.cycleDays ? `${r.cycleDays}일마다` : '직접 설정'}
                    {r.byDevice && ' · 고른 세탁기에 맞춤'}
                  </span>
                  <Link className={b.routineLink} href={`/packs/${r.id}`}>
                    무료 가이드 보기 →
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={b.empty}>세탁기를 고르면 세탁조 루틴이 정해지고, 침구·배수구 루틴과 함께 세 가지가 담겨요.</p>
          )}
        </section>
        <section className={styles.panel} aria-labelledby={`${legendId}-get`}>
          <h2 id={`${legendId}-get`}>구매 후 받는 것</h2>
          <ul className={styles.previewList}>
            <li>
              장보기 한 목록 — 세 루틴 준비물 {option ? `${option.supplyCount}가지` : '(세탁기를 고르면 개수가 나와요)'}. 세탁조·배수구에 함께 쓰는 준비물은 한
              줄로, 기기 전용 세정제는 따로 정리해요
            </li>
            <li>주말 작업 순서 {stepCount}단계 — 토요일 세탁조, 일요일 침구·배수구로 세탁기가 겹치지 않게</li>
            <li>내 일정 최대 3개 — 루틴마다 첫 날짜·주기를 따로 정하고, 이미 있는 일정은 그대로 둬요</li>
          </ul>
          {previewSupplies.length > 0 && <p className={styles.previewHint}>준비물 예시: {previewSupplies.join(', ')} 등</p>}
          <p className={styles.priceBox}>
            <b>{priceLabel(price)}</b> 모의 포인트 · 실제 결제는 없어요. 이미 있는 일정이 있어도 묶음 가격은 같아요
          </p>
        </section>
      </div>
      <div className={styles.add} role="region" aria-label="일정과 가격 확인">
        <p className={styles.addSummary}>
          <b>
            {title} · {priceLabel(price)}
            {device && ` · ${DEVICE_LABELS[device]}`}
          </b>
          <span>
            {!device
              ? '세탁기 종류를 먼저 골라 주세요.'
              : signedIn
                ? '다음 화면에서 새로 추가할 일정과 이미 있는 일정, 잔액을 확인한 뒤 구매해요.'
                : '로그인하면 고른 세탁기 그대로 이 화면으로 돌아와요.'}
          </span>
        </p>
        {href ? (
          <Link className={`${ui.button} ${styles.addButton}`} href={href}>
            일정과 가격 확인
          </Link>
        ) : (
          <button type="button" className={`${ui.button} ${styles.addButton}`} disabled>
            일정과 가격 확인
          </button>
        )}
      </div>
    </>
  );
}
