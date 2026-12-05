import Link from 'next/link';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { getPack, resolveCatalogSource } from '@/lib/catalog/catalog';
import { packArt } from '@/lib/catalog/pack-art';
import { CATEGORY_LABELS, cycleLabel, priceLabel, THEME_LABELS } from '@/lib/catalog/labels';
import { parseAreaParam, previewSelection, retryHref, selectionHref } from '@/lib/catalog/selection';
import { hasRestoreMarker } from '@/lib/auth/redirect';
import { createServerSupabase, getSessionUser } from '@/lib/supabase/server';
import { getMyPurchase } from '@/lib/member/purchases';
import type { PackDetail } from '@/lib/catalog/types';
import ui from '../ui.module.css';
import { AddToSchedule } from './AddToSchedule';
import { AreaSelector } from './AreaSelector';
import { BundleDetail } from './BundleDetail';
import styles from './catalog.module.css';
import { CatalogSourceNote } from './CatalogSourceNote';
import { PaidPreview, PurchasedBar } from './PaidPack';
import { StepPanel, SupplyPanel } from './PackGuide';
import { RestoreNotice } from './RestoreNotice';

interface Props {
  id: string;
  areasParam: string | string[] | undefined;
  /** 11회차 묶음: 고른 세탁기 (?device=drum|top) */
  deviceParam?: string | string[] | undefined;
  /** 로그인 뒤 돌아왔다는 표시 (?restored=1) */
  restoredParam: string | string[] | undefined;
}

/**
 * U03 공개 팩 상세. 공개되지 않았거나 없는 팩은 not-found, 조회 실패는 다시 시도 안내.
 * 10회차: 세션 클라이언트로 읽어 구매한 유료 팩만 본문이 온다(DB 판정). 비회원·비구매자는 미리보기.
 */
export async function PackDetailView({ id, areasParam, restoredParam, deviceParam }: Props) {
  const source = resolveCatalogSource();
  const [viewer, user] = await Promise.all([createServerSupabase(), getSessionUser()]);
  const result = await getPack(id, source, user ? viewer : null);
  if (result.ok && result.data === null) notFound();
  const pack = result.ok ? result.data : null;
  const bundle = pack?.category === 'bundle';
  const purchased = Boolean(user && pack && pack.pricePoints > 0 && pack.access === 'full');
  const purchase = purchased && !bundle ? await getMyPurchase(id) : null;

  return (
    <main className={ui.main}>
      <Link href="/packs" className={ui.back}>
        ← 전시관
      </Link>
      {result.ok && result.data ? (
        <PackBody
          pack={result.data}
          areasParam={areasParam}
          signedIn={Boolean(user)}
          restored={hasRestoreMarker(restoredParam)}
          purchaseScheduleId={purchased ? (purchase?.ok && purchase.data ? purchase.data.scheduleId : null) : undefined}
          bundle={bundle ? <BundleDetail pack={result.data} viewer={viewer} signedIn={Boolean(user)} deviceParam={deviceParam} restored={hasRestoreMarker(restoredParam)} /> : null}
        />
      ) : (
        <div className={`${styles.stateBox} ${styles.stateError}`} role="alert">
          <h1 className={ui.h1}>팩을 불러오지 못했어요</h1>
          <p>
            잠시 후 다시 시도해 주세요.
            {retryHref(id, areasParam).includes('areas=') && ' 고르던 곳은 다시 시도해도 그대로 남아 있어요.'}
          </p>
          {/* 다시 시도에도 고르던 부위를 주소로 보존한다 (5회차 보완) */}
          <a className={ui.button} href={retryHref(id, areasParam)}>
            다시 시도
          </a>
        </div>
      )}
      <CatalogSourceNote note={source.note} />
    </main>
  );
}

interface BodyProps {
  pack: PackDetail;
  areasParam: Props['areasParam'];
  signedIn: boolean;
  restored: boolean;
  /** 구매한 유료 팩이면 내 일정 ID(없으면 null), 구매하지 않았거나 무료면 undefined */
  purchaseScheduleId?: string | null;
  /** 11회차 묶음 본문(기기 선택 미리보기 또는 구매한 묶음) */
  bundle: ReactNode;
}

function PackBody({ pack, areasParam, signedIn, restored, purchaseScheduleId, bundle }: BodyProps) {
  const initialAreaIds = parseAreaParam(pack, areasParam);
  const art = packArt(pack);
  return (
    <>
      <header className={styles.detailHead}>
        <p className={styles.band}>
          {CATEGORY_LABELS[pack.category]} · {pack.pricePoints > 0 ? `유료 ${priceLabel(pack.pricePoints)}` : priceLabel(pack.pricePoints)}
          {pack.theme && ` · ${THEME_LABELS[pack.theme]}`}
          {purchaseScheduleId !== undefined && ' · 구매한 팩'}
          {pack.isDemoContent && ' · 청소때 기본 가이드'}
        </p>
        <div className={styles.detailBody}>
          <h1 className={ui.h1}>{pack.title}</h1>
          {art && (
            // 9회차 제작자 이미지는 요청마다 만든 짧은 서명 주소, 12-I 기본 그림은 정적 SVG·WebP라 next/image 최적화 대상이 아니다
            // eslint-disable-next-line @next/next/no-img-element
            <img src={art.src} alt={art.alt} className={styles.packImage} width={480} height={360} style={art.focus ? { objectPosition: art.focus } : undefined} />
          )}
          <p>{pack.summary}</p>
        </div>
        <dl className={styles.facts}>
          <div>
            <dt>적용 조건</dt>
            <dd>{pack.conditionLabel}</dd>
          </div>
          <div>
            <dt>주기</dt>
            <dd>{pack.category === 'bundle' ? '루틴마다 따로' : cycleLabel(pack.cycleDays)}</dd>
          </div>
          <div>
            <dt>가격</dt>
            <dd>{priceLabel(pack.pricePoints)}</dd>
          </div>
        </dl>
      </header>
      {bundle ?? (pack.access === 'preview' ? (
        <>
          {restored && <RestoreNotice message="로그인했어요. 보던 팩으로 돌아왔어요." cleanHref={selectionHref(pack.id, [])} />}
          <PaidPreview pack={pack} signedIn={signedIn} />
        </>
      ) : pack.areas.length > 0 ? (
        <AreaSelector pack={pack} initialAreaIds={initialAreaIds} signedIn={signedIn} restored={restored} />
      ) : (
        <FixedGuide pack={pack} signedIn={signedIn} restored={restored} purchaseScheduleId={purchaseScheduleId} />
      ))}
    </>
  );
}

/** 부위를 고르지 않는 팩: 준비물과 방법을 모두 보여 준다 */
function FixedGuide({ pack, signedIn, restored, purchaseScheduleId }: { pack: PackDetail; signedIn: boolean; restored: boolean; purchaseScheduleId?: string | null }) {
  const preview = previewSelection(pack, []);
  return (
    <>
      {restored && <RestoreNotice message="로그인했어요. 보던 팩으로 돌아왔어요." cleanHref={selectionHref(pack.id, [])} />}
      <div className={styles.columns}>
        <SupplyPanel supplies={preview.supplies} />
        <StepPanel groups={preview.stepGroups} source={pack.source ?? ''} />
      </div>
      {purchaseScheduleId !== undefined ? (
        <PurchasedBar pack={pack} scheduleId={purchaseScheduleId} />
      ) : (
        <AddToSchedule pack={pack} areaIds={[]} signedIn={signedIn} />
      )}
    </>
  );
}
