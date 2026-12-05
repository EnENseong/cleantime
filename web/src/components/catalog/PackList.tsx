import Link from 'next/link';
import { getBundleParts, listPacks, resolveCatalogSource, type CatalogResult } from '@/lib/catalog/catalog';
import { cycleLabel, filterHref, filterPacks, priceLabel, THEME_LABELS, type PackFilter } from '@/lib/catalog/labels';
import {
  arrangeShelf,
  BUNDLE_VALUE,
  bundleComposition,
  bundleLines,
  bundlePriceNote,
  PLACE_LABELS,
  PLACE_ORDER,
  placeCounts,
  priceCounts,
  showsBundlePromo,
  type BundleLine,
} from '@/lib/catalog/shelf';
import { PACK_THEMES, type PackCategory, type PackSummary } from '@/lib/catalog/types';
import tap from '../interaction.module.css';
import ui from '../ui.module.css';
import styles from './catalog.module.css';
import shelf from './shelf.module.css';
import { CatalogSourceNote } from './CatalogSourceNote';

/**
 * U02 전시관(11-2A 구현 2 · 장소 탐색): 위 ‘어디를 닦을까요?’(전체·화장실 구석·세탁기·침구·주방 배수구, 숫자는 공개 데이터로 계산)
 * → (테마 주소면) 걸린 조건과 해제 → 결과 건수 → 기본 전체 목록에서만 묶음 면 + 비교 행.
 * 장소를 고르면 그 장소의 행을 바로 보여 준다. 테마는 주 탐색에서 내리고 목록 아래 보조 링크로만 연다.
 * 모든 조건은 기존 주소(?category=·?theme=) 링크라 뒤로 가기로 복원되고, 눌러도 같은 트리라 포커스가 남는다.
 */
export async function PackList({ filter }: { filter: PackFilter }) {
  const source = resolveCatalogSource();
  const result = await listPacks(source);
  const shown = result.ok ? filterPacks(result.data, filter) : [];
  const promo = showsBundlePromo(filter);
  const { bundles } = arrangeShelf(shown);
  // 묶음 홍보 면을 그릴 때만 공개 구성(pack_bundle_items)을 읽는다. 실패하면 개수를 말하지 않고 팩 소개로
  const parts = promo ? await Promise.all(bundles.map((b) => getBundleParts(b.id, source))) : [];
  const linesById = new Map(
    bundles.map((b, i) => {
      const r = parts[i];
      return [b.id, r?.ok && result.ok ? bundleLines(r.data.items, result.data) : []] as const;
    }),
  );
  const counts = priceCounts(shown);
  const places = result.ok ? placeCounts(result.data, filter.theme) : null;

  return (
    <section aria-labelledby="list-title" id="list" className={shelf.section}>
      <h2 className="sr-only" id="list-title">
        팩 목록
      </h2>
      <nav aria-labelledby="places-title" className={shelf.places}>
        <p id="places-title" className={shelf.placesTitle}>
          어디를 닦을까요?
        </p>
        <ul className={shelf.placeList}>
          <li>
            <PlaceLink href={filterHref({ category: null, theme: filter.theme })} current={filter.category === null} label="전체" count={places?.all} />
          </li>
          {PLACE_ORDER.map((c) => (
            <li key={c}>
              <PlaceLink href={filterHref({ category: c, theme: filter.theme })} current={filter.category === c} label={PLACE_LABELS[c]} count={places?.byPlace[c]} />
            </li>
          ))}
        </ul>
      </nav>

      {filter.theme && (
        <p className={shelf.activeTheme}>
          <span>
            테마 <b>{THEME_LABELS[filter.theme]}</b> 안에서 보는 중
          </span>
          <Link href={filterHref({ category: filter.category, theme: null })} scroll={false}>
            테마 해제
          </Link>
        </p>
      )}

      {/* 조건을 바꾸면 같은 자리의 건수가 바뀌고 화면 낭독기에도 한 번 읽힌다 */}
      <p className={shelf.count} role="status">
        {result.ok && (
          <>
            <b>{filterTitle(filter)}</b> {shown.length}개
            {shown.length > 0 && (
              <span>
                {' '}
                · 무료 {counts.free} · 유료 {counts.paid}
              </span>
            )}
          </>
        )}
      </p>
      <ListBody result={result} filter={filter} promo={promo} linesById={linesById} />

      {result.ok && (
        <nav aria-label="테마별로 보기" className={shelf.themeLinks}>
          <span>테마별로 보기</span>
          {PACK_THEMES.map((t) => (
            <Link key={t} href={filterHref({ category: filter.category, theme: t })} aria-current={filter.theme === t ? 'page' : undefined} scroll={false}>
              {THEME_LABELS[t]}
            </Link>
          ))}
        </nav>
      )}
      <p className={shelf.footnote}>유료는 모의 포인트예요. 구매 전에는 미리보기만 열려요.</p>
      <CatalogSourceNote note={source.note} />
    </section>
  );
}

/** 장소 링크: 이름 + 개수(조회 실패면 숫자 없이). 고른 장소는 aria-current */
function PlaceLink({ href, current, label, count }: { href: string; current: boolean; label: string; count: number | undefined }) {
  return (
    <Link className={shelf.place} href={href} aria-current={current ? 'page' : undefined} scroll={false}>
      {label}
      {count !== undefined && (
        <span className={shelf.placeCount}>
          {count}
          <span className="sr-only">개</span>
        </span>
      )}
    </Link>
  );
}

function filterTitle({ category, theme }: PackFilter): string {
  const parts = [theme ? THEME_LABELS[theme] : null, category ? PLACE_LABELS[category] : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : '전체 팩';
}

function ListBody({
  result,
  filter,
  promo,
  linesById,
}: {
  result: CatalogResult<PackSummary[]>;
  filter: PackFilter;
  promo: boolean;
  linesById: Map<string, BundleLine[]>;
}) {
  if (!result.ok) {
    return (
      <div className={`${styles.stateBox} ${styles.stateError}`} role="alert">
        <p>{result.message}</p>
        <a className={ui.button} href={filterHref(filter)}>
          다시 시도
        </a>
      </div>
    );
  }
  if (result.data.length === 0) {
    return (
      <div className={styles.stateBox}>
        <p>아직 공개된 루틴이 없어요. 곧 채워질 예정이에요.</p>
      </div>
    );
  }
  const shown = filterPacks(result.data, filter);
  if (shown.length === 0) {
    return (
      <div className={styles.stateBox}>
        <p>이 조건에 맞는 팩이 아직 없어요.</p>
        <Link className={ui.button} href={filterHref({ category: null, theme: null })} scroll={false}>
          전체 보기
        </Link>
      </div>
    );
  }
  const { bundles, groups } = arrangeShelf(shown);
  // 장소를 골랐으면 그 장소 한 묶음뿐이라 분류 제목 없이 행만 바로 보여 준다
  const single = filter.category !== null;
  return (
    // 조건이 바뀌면 목록을 새로 그려 짧게 나타나게 한다(모션 감소 설정이면 없음)
    <div
      key={`${filter.theme}-${filter.category}`}
      className={shelf.layout}
      data-with-bundle={promo && bundles.length > 0}
      data-with-rows={groups.length > 0 || (!promo && bundles.length > 0)}
    >
      {promo && bundles.length > 0 && (
        <div className={shelf.bundles} id="bundles">
          {bundles.map((b) => (
            <BundleFace key={b.id} pack={b} lines={linesById.get(b.id) ?? []} />
          ))}
        </div>
      )}
      <div className={shelf.groups}>
        {/* 테마 주소에 묶음이 들어 있으면 일반 결과 행으로(건수와 누를 수 있는 팩 수를 맞춘다) */}
        {!promo && bundles.length > 0 && (
          <section className={shelf.group}>
            <h3 className={shelf.groupTitle}>
              묶음 상품 <span>{bundles.length}개</span>
            </h3>
            <ul className={shelf.rows}>
              {bundles.map((p) => (
                <li key={p.id}>
                  <PackRow pack={p} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {groups.map((g) => (
          <section key={g.category} className={shelf.group}>
            {!single && g.category !== 'bundle' && (
              <h3 className={shelf.groupTitle}>
                {PLACE_LABELS[g.category as PackCategory]} <span>{g.packs.length}개</span>
              </h3>
            )}
            <ul className={shelf.rows}>
              {g.packs.map((p) => (
                <li key={p.id}>
                  <PackRow pack={p} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/** 가격 배지: 링크 안의 글자일 뿐 따로 포커스를 받지 않는다 */
function PriceBadge({ points }: { points: number }) {
  return points > 0 ? <span className={shelf.badgePaid}>유료 {priceLabel(points)}</span> : <span className={shelf.badgeFree}>무료</span>;
}

/** 한 줄 = 링크 하나(이름 → 공개 적용 조건 · 주기 → 가격 배지). 배지는 오른쪽 가운데 */
function PackRow({ pack }: { pack: PackSummary }) {
  const paid = pack.pricePoints > 0;
  const bundle = pack.category === 'bundle';
  const cycle = bundle ? '루틴마다 주기 따로' : pack.cycleDays === null ? '주기 직접 설정' : cycleLabel(pack.cycleDays);
  return (
    <Link className={`${tap.row} ${shelf.row}`} href={`/packs/${pack.id}`}>
      <span className={shelf.rowMain}>
        <span className={shelf.rowTitle}>{pack.title}</span>
        <span className={shelf.rowMeta}>
          {pack.conditionLabel} · {cycle}
        </span>
        {(pack.theme || paid) && (
          <span className={shelf.rowExtra}>
            {pack.theme && <span className={shelf.theme}>{THEME_LABELS[pack.theme]}</span>}
            {bundle
              ? `묶음 상품 · ${BUNDLE_VALUE.title}`
              : paid && `구매 전 미리보기 · 준비물 ${pack.supplyCount}가지 · ${pack.stepCount}단계`}
          </span>
        )}
      </span>
      <PriceBadge points={pack.pricePoints} />
      <span className={tap.arrow} aria-hidden="true">
        →
      </span>
    </Link>
  );
}

/**
 * 묶음 홍보 면(기본 전체 목록에서만): 유료로 받는 것(장보기 한 목록·주말 작업 순서) → 구성(확인될 때만 개수) → 가격·모의 포인트 → 조건 → 구성·가격 보기.
 * 좁은 화면은 여기까지(첫 무료 팩이 스크롤 전에 보이게), 넓은 화면만 담기는 루틴 이름·단계 수를 덧붙인다.
 * 장보기 이름 목록·작업 순서 원문은 구매자에게만(D14) — 여기에는 공개 구성과 개수만 쓴다.
 */
function BundleFace({ pack, lines }: { pack: PackSummary; lines: BundleLine[] }) {
  const composition = bundleComposition(lines);
  return (
    <Link className={shelf.bundle} href={`/packs/${pack.id}`}>
      <span className={shelf.bundleTag}>묶음 상품</span>
      <span className={shelf.bundleTitle}>{pack.title}</span>
      <span className={shelf.bundleValue}>
        <b>{BUNDLE_VALUE.title}</b>
        <span>{BUNDLE_VALUE.body}</span>
      </span>
      <span className={shelf.bundleLead}>{composition ?? pack.summary}</span>
      <span className={shelf.bundlePrice}>
        <PriceBadge points={pack.pricePoints} />
        <span>모의 포인트</span>
      </span>
      <span className={shelf.bundleCondition}>{bundlePriceNote()}</span>
      {lines.length > 0 && (
        <span className={shelf.bundleMore}>
          <span className={shelf.bundleGetTitle}>담기는 루틴</span>
          <span className={shelf.bundleRoutines}>
            {lines.map((l) => (
              <span key={l.title}>{l.title}</span>
            ))}
          </span>
          {pack.stepCount > 0 && <span className={shelf.bundleDesc}>주말 작업 순서 {pack.stepCount}단계 · 구매 후 상세에서 열려요</span>}
        </span>
      )}
      <span className={shelf.bundleGo}>
        묶음 구성·가격 보기
        <span aria-hidden="true">→</span>
      </span>
    </Link>
  );
}
