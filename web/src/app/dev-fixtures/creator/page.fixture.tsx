import { Suspense } from 'react';
import { CreatorSwitchBody } from '@/components/creator/CreatorSwitchView';
import { CreatorSection } from '@/components/creator/CreatorSection';
import { PointTicket } from '@/components/points/PointParts';
import points from '@/components/points/points.module.css';
import { PackStatusBody } from '@/components/studio/PackStatusView';
import type { ReviewBoard } from '@/lib/admin/reviews';
import type { Role } from '@/lib/auth/role';
import { ReviewListBody } from '@/components/admin/ReviewList';
import { ReviewBody } from '@/components/admin/ReviewView';
import { StudioBody } from '@/components/studio/StudioHome';
import { PackEditor } from '@/components/studio/PackEditor';
import { toFormValues } from '@/components/studio/PackEditView';
import ui from '@/components/ui.module.css';
import type { CreatorPack } from '@/lib/studio/packs';

/**
 * 12-J 제작자 전환·제작·심사 화면을 예시 데이터로(원격 읽기·쓰기 0, 버튼은 실제 서버 액션이라 세션이 없으면 로그인으로 간다).
 * ?view=account&role=user|creator|admin[&count=N|fail] · switch[&old=1] · studio[&welcome=1] · studio-empty · edit · edit-new · pack&status=… ·
 *  reviews[&tab=approved|rejected] · reviews-empty · review[&paid=1|&past=1]
 */
const base: CreatorPack = {
  id: '11111111-2222-4333-8444-555555555501',
  title: '미닫이 창틀 홈 먼지 15분 청소',
  status: 'in_review',
  updatedAt: '2026-12-06T03:10:00Z',
  submittedAt: '2026-12-06T03:10:00Z',
  revision: 1,
  rejectReason: null,
  theme: null,
  publicPackId: null,
  priceIsPaid: false,
  summary: '창틀 홈에 쌓인 먼지와 벌레 잔해를 붓과 물티슈만으로 15분 안에 끝내요. 원룸 미닫이 창 기준이에요.',
  category: 'bathroom',
  conditionLabel: '미닫이 창틀 · 알루미늄 레일',
  pricePoints: 0,
  cycleDays: 30,
  sourceNote: '창호 제조사 관리 안내(레일 물청소 주의), 직접 해 본 순서',
  imagePath: null,
  imageUrl: null,
  supplies: [
    { name: '마른 붓', purpose: '홈 구석 먼지 모으기', criteria: '폭 2cm 이하' },
    { name: '물티슈', purpose: '모은 먼지 닦기', criteria: '' },
    { name: '나무젓가락', purpose: '물티슈 감아 레일 끝 닦기', criteria: '' },
  ],
  ownerTag: 'a1b2c3d4',
  steps: ['창을 한쪽으로 끝까지 민다', '붓으로 홈의 먼지를 한쪽으로 모은다', '나무젓가락에 물티슈를 감아 모은 먼지를 닦아 낸다', '창을 반대로 밀고 같은 순서를 반복한다'],
};
const P = (o: Partial<CreatorPack>): CreatorPack => ({ ...base, ...o });
const PACKS: CreatorPack[] = [
  P({ id: '11111111-2222-4333-8444-555555555502', title: '욕실 실리콘 곰팡이 1주 관리', status: 'rejected', revision: 1, rejectReason: '락스와 다른 세제를 함께 쓰는 단계가 있어요. 3단계를 빼거나 따로 쓰도록 고쳐 주세요.', updatedAt: '2026-12-05T09:00:00Z' }),
  P({ id: '11111111-2222-4333-8444-555555555503', title: '세탁기 세제통 분리 세척', status: 'draft', revision: 0, submittedAt: null, updatedAt: '2026-12-06T01:00:00Z', summary: '', steps: [], supplies: [] }),
  base,
  P({ id: '11111111-2222-4333-8444-555555555504', title: '드럼 세탁기 고무패킹 관리', status: 'approved', revision: 2, theme: 'overdue', publicPackId: 'creator-a9a45ef6-ee87-4173-b56e-819d9a0c89ec', pricePoints: 500, priceIsPaid: true, updatedAt: '2026-12-02T01:00:00Z' }),
];
const TERMS = {
  version: 'v2',
  title: '청소때 제작자 약관',
  publishedAt: '2026-12-06T03:00:00Z',
  body: [
    '1. 제작자 전환: 이 약관에 동의하면 지금 계정이 바로 제작자가 돼요. 내 일정·구매한 팩·포인트는 그대로예요.',
    '2. 공개 심사: 만든 팩은 하나씩 운영자 심사를 거쳐야 전시관에 공개돼요. 심사 중인 팩은 고칠 수 없고, 반려되면 사유를 보고 고쳐 다시 요청할 수 있어요.',
    '3. 포인트 적립: 유료 팩이 팔리면 가격의 80%가 내 포인트로 들어와요(20%는 서비스 몫). 첫 팩이 승인되면 한 번 100P, 무료 팩을 다른 회원이 처음 담으면 10P·처음 완료하면 20P를 받아요. 내가 만든 팩을 내가 이용한 것은 적립되지 않고, 같은 일로 두 번 적립되지 않아요.',
    '4. 포인트 성격: 포인트는 청소때 안에서 팩을 살 때만 쓰는 서비스 포인트예요. 현금으로 바꾸거나 출금할 수 없고, 유효기간은 없어요. 실제 결제는 일어나지 않아요.',
    '5. 적용 범위: 팩마다 적용할 수 있는 청소 부위와 기기(예: 드럼 세탁기, 화장실 배수구)를 밝혀 적어요.',
    '6. 출처: 사용한 자료와 이미지의 출처를 직접 확인하고 출처 칸에 적어요. 쓸 권리가 없는 자료와 이미지는 올리지 않아요.',
    '7. 안전: 기기를 손상시키거나 사람에게 위험한 방법(예: 세제 섞어 쓰기)을 안내하지 않아요.',
  ].join('\n'),
};
const board = (tab: ReviewBoard['tab'], empty = false): ReviewBoard => ({
  tab,
  counts: { in_review: empty ? 0 : 2, approved: 3, rejected: 1 },
  rows: empty
    ? []
    : tab === 'in_review'
      ? [base, (P({ id: '11111111-2222-4333-8444-555555555505', title: 'LG 드럼세탁기 월간 통살균', pricePoints: 500, priceIsPaid: true, category: 'washer', conditionLabel: '드럼 세탁기', revision: 2, ownerTag: 'f0e1d2c3' }))]
      : tab === 'rejected'
        ? [PACKS[0]]
        : [PACKS[3]],
});
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default function CreatorFixture({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense>
      {searchParams.then((sp) => {
        const view = one(sp.view);
        if (view === 'account') {
          const role = (one(sp.role) || 'user') as Role;
          return (
            <main className={ui.main}>
              <h1 className={ui.h1}>내 계정 (대체 화면)</h1>
              <div className={points.accountTicket}>
                <PointTicket balance={9500} fine="구매·충전·적립 기록은 포인트 내역에서 볼 수 있어요" />
              </div>
              <CreatorSection role={role} packCount={one(sp.count) === 'fail' ? null : Number(one(sp.count) || PACKS.length)} />
            </main>
          );
        }
        if (view === 'switch') return <CreatorSwitchBody terms={TERMS} hadApplication={one(sp.old) === '1'} />;
        if (view === 'studio' || view === 'studio-empty')
          return <StudioBody packs={view === 'studio' ? PACKS : []} gate={null} earnings={view === 'studio' ? { sales: 2, earned: 520 } : { sales: 0, earned: 0 }} welcome={one(sp.welcome) === '1'} />;
        if (view === 'edit' || view === 'edit-new') {
          const pack = PACKS[0];
          return (
            <main className={ui.main}>
              <h1 className={ui.h1}>{view === 'edit' ? '반려된 팩 수정' : '새 팩 작성'} (대체 화면)</h1>
              <PackEditor packId={pack.id} initial={view === 'edit' ? toFormValues(pack) : toFormValues(P({ title: '', summary: '', category: null, conditionLabel: '', pricePoints: null, cycleDays: null, sourceNote: '', supplies: [], steps: [] }))} imageUrl={null} isNew={view === 'edit-new'} />
            </main>
          );
        }
        if (view === 'pack') {
          const pack = PACKS.find((p) => p.status === one(sp.status)) ?? base;
          return <PackStatusBody pack={pack} submitted={one(sp.submitted) === '1'} from="/dev-fixtures/creator?view=pack" />;
        }
        if (view === 'reviews' || view === 'reviews-empty') {
          const tab = (['approved', 'rejected'].includes(one(sp.tab)) ? one(sp.tab) : 'in_review') as ReviewBoard['tab'];
          return <ReviewListBody board={board(tab, view === 'reviews-empty')} tab={tab} />;
        }
        const past = one(sp.past) === '1' ? [{ revision: 1, decision: 'rejected' as const, reason: '출처를 구체적으로 적어 주세요.', theme: null, decidedAt: '2026-12-05T08:00:00Z' }] : [];
        return <ReviewBody pack={one(sp.paid) === '1' ? P({ pricePoints: 500, priceIsPaid: true, revision: past.length + 1 }) : P({ revision: past.length + 1 })} past={past} />;
      })}
    </Suspense>
  );
}
