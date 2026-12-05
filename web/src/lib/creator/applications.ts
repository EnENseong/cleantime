import { withClient, type QueryResult } from '../supabase/session-query';
import type { ApplicationCheckKey, ApplicationDecision } from './apply-form';

/** 11-1회차: 제작자 약관·신청·동의. 모두 세션 클라이언트(RLS·DB 함수가 본인/운영자를 확인), 캐시하지 않는다 */

export interface CreatorTerms {
  version: string;
  title: string;
  body: string;
  publishedAt: string;
}

export type ApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface CreatorApplication {
  id: string;
  userId: string;
  revision: number;
  pitch: string;
  status: ApplicationStatus;
  termsVersion: string;
  agreedAt: string;
  submittedAt: string;
  rejectReason: string | null;
  decidedAt: string | null;
}

interface ApplicationRow {
  id: string;
  user_id: string;
  revision: number;
  pitch: string;
  status: ApplicationStatus;
  terms_version: string;
  agreed_at: string;
  submitted_at: string;
  reject_reason: string | null;
  decided_at: string | null;
}

const APPLICATION = 'id,user_id,revision,pitch,status,terms_version,agreed_at,submitted_at,reject_reason,decided_at';

const toApplication = (r: ApplicationRow): CreatorApplication => ({
  id: r.id,
  userId: r.user_id,
  revision: r.revision,
  pitch: r.pitch,
  status: r.status,
  termsVersion: r.terms_version,
  agreedAt: r.agreed_at,
  submittedAt: r.submitted_at,
  rejectReason: r.reject_reason,
  decidedAt: r.decided_at,
});

/** 지금 동의를 받는 약관(가장 최근 게시본)의 원문 */
export function getCurrentTerms(): Promise<QueryResult<CreatorTerms>> {
  return withClient('제작자 약관', async (c) => {
    const { data, error } = await c
      .from('creator_terms')
      .select('version,title,body,published_at')
      .order('published_at', { ascending: false })
      .order('version', { ascending: false })
      .limit(1)
      .single();
    if (error) throw new Error(error.message);
    return { version: data.version, title: data.title, body: data.body, publishedAt: data.published_at };
  });
}

/** 내 신청 전체, 최신 차수부터 (RLS: 본인 것만) */
export function listMyApplications(userId: string): Promise<QueryResult<CreatorApplication[]>> {
  return withClient('내 제작자 신청', async (c) => {
    const { data, error } = await c.from('creator_applications').select(APPLICATION).eq('user_id', userId).order('revision', { ascending: false });
    if (error) throw new Error(error.message);
    return ((data ?? []) as ApplicationRow[]).map(toApplication);
  });
}

export type ApplyOutcome =
  | { status: 'submitted' | 'exists'; revision: number }
  | { status: 'stale' }
  | { status: 'terms_changed' }
  | { status: 'not_user' }
  | { status: 'refused'; reason: 'pitch_required' | 'pitch_too_long' | 'terms_required' };

type Rpc = { status?: string; revision?: number; decision?: string; current_revision?: number; agreed_at?: string } | null;

const APPLY_REFUSALS = ['pitch_required', 'pitch_too_long', 'terms_required'] as const;

/** A04 신청·재신청: 한 문장 + 동의 + 화면이 본 약관 버전 + 기준 차수(첫 신청 0, 재신청이면 직전 반려 차수) */
export function applyCreator(pitch: string, agreed: boolean, termsVersion: string, basedOn: number): Promise<QueryResult<ApplyOutcome>> {
  return withClient('제작자 신청', async (c): Promise<ApplyOutcome> => {
    const { data, error } = await c.rpc('apply_creator', {
      p_pitch: pitch,
      p_agreed: agreed,
      p_terms_version: termsVersion,
      p_based_on: basedOn,
    });
    if (error) {
      const reason = APPLY_REFUSALS.find((m) => error.message.includes(m));
      if (reason) return { status: 'refused', reason };
      throw new Error(error.message);
    }
    const out = data as Rpc;
    switch (out?.status) {
      case 'submitted':
      case 'exists':
        return { status: out.status, revision: out.revision ?? 0 };
      case 'stale':
      case 'terms_changed':
      case 'not_user':
        return { status: out.status };
      default:
        throw new Error('신청 결과 형식이 올바르지 않음');
    }
  });
}

/** M03 대기 목록 한 줄 + 같은 회원의 직전 반려 사유 */
export interface PendingApplication extends CreatorApplication {
  previousReason: string | null;
}

/** 대기 중인 신청, 먼저 신청한 순 (운영자 RLS) */
export function listPendingApplications(): Promise<QueryResult<PendingApplication[]>> {
  return withClient('제작자 신청 대기 목록', async (c) => {
    const { data, error } = await c.from('creator_applications').select(APPLICATION).eq('status', 'pending').order('submitted_at', { ascending: true });
    if (error) throw new Error(error.message);
    const pending = ((data ?? []) as ApplicationRow[]).map(toApplication);
    if (pending.length === 0) return [];
    const { data: past, error: pastError } = await c
      .from('creator_applications')
      .select('user_id,revision,reject_reason')
      .in('user_id', [...new Set(pending.map((p) => p.userId))])
      .eq('status', 'rejected');
    if (pastError) throw new Error(pastError.message);
    const rows = (past ?? []) as { user_id: string; revision: number; reject_reason: string | null }[];
    return pending.map((p) => ({
      ...p,
      previousReason: rows.find((r) => r.user_id === p.userId && r.revision === p.revision - 1)?.reject_reason ?? null,
    }));
  });
}

/** M04: 신청 한 건 + 같은 회원의 모든 차수(최신부터). 없거나 권한이 없으면 null */
export function getApplicationWithHistory(id: string): Promise<QueryResult<{ application: CreatorApplication; history: CreatorApplication[] } | null>> {
  return withClient('제작자 신청 상세', async (c) => {
    const { data, error } = await c.from('creator_applications').select(APPLICATION).eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const application = toApplication(data as ApplicationRow);
    const { data: all, error: allError } = await c
      .from('creator_applications')
      .select(APPLICATION)
      .eq('user_id', application.userId)
      .order('revision', { ascending: false });
    if (allError) throw new Error(allError.message);
    return { application, history: ((all ?? []) as ApplicationRow[]).map(toApplication) };
  });
}

export type ApplicationReviewOutcome =
  | { status: 'approved' | 'rejected' }
  | { status: 'already'; decision: ApplicationStatus; revision: number; currentRevision: number }
  | { status: 'refused'; reason: 'reason_required' | 'reason_too_long' | 'checks_required' | 'role_changed' };

const REVIEW_REFUSALS = ['reason_required', 'reason_too_long', 'checks_required', 'role_changed'] as const;

/** M04 승인·반려: DB 함수 하나(신청자·신청 행 잠금 → 결정 → 승인이면 역할·동의까지 한 트랜잭션) */
export function reviewApplication(
  id: string,
  decision: ApplicationDecision,
  reason: string,
  checks: Record<ApplicationCheckKey, boolean>,
): Promise<QueryResult<ApplicationReviewOutcome>> {
  return withClient('제작자 신청 심사', async (c): Promise<ApplicationReviewOutcome> => {
    const { data, error } = await c.rpc('review_creator_application', {
      p_id: id,
      p_decision: decision,
      p_reason: decision === 'rejected' ? reason : null,
      p_checks: checks,
    });
    if (error) {
      const refused = REVIEW_REFUSALS.find((m) => error.message.includes(m));
      if (refused) return { status: 'refused', reason: refused };
      throw new Error(error.message);
    }
    const out = data as Rpc;
    switch (out?.status) {
      case 'approved':
      case 'rejected':
        return { status: out.status };
      case 'already':
        return {
          status: 'already',
          decision: (out.decision as ApplicationStatus) ?? 'pending',
          revision: out.revision ?? 0,
          currentRevision: out.current_revision ?? 0,
        };
      default:
        throw new Error('심사 결과 형식이 올바르지 않음');
    }
  });
}

/** 내가 동의한 약관 기록 (버전·시각·경로). 지금 버전에 동의했는지는 호출하는 쪽이 비교한다 */
export interface TermsAgreement {
  termsVersion: string;
  agreedAt: string;
  source: 'application' | 'studio';
}

export function listMyAgreements(userId: string): Promise<QueryResult<TermsAgreement[]>> {
  return withClient('제작자 약관 동의', async (c) => {
    const { data, error } = await c.from('creator_terms_agreements').select('terms_version,agreed_at,source').eq('user_id', userId);
    if (error) throw new Error(error.message);
    return ((data ?? []) as { terms_version: string; agreed_at: string; source: 'application' | 'studio' }[]).map((r) => ({
      termsVersion: r.terms_version,
      agreedAt: r.agreed_at,
      source: r.source,
    }));
  });
}

export type AgreeOutcome = { status: 'agreed' | 'already' } | { status: 'terms_changed' } | { status: 'refused' };

/** 기존 제작자의 첫 동의 (C01·C02). 이미 동의했으면 already */
export function agreeTerms(agreed: boolean, termsVersion: string): Promise<QueryResult<AgreeOutcome>> {
  return withClient('제작자 약관 동의 저장', async (c): Promise<AgreeOutcome> => {
    const { data, error } = await c.rpc('agree_creator_terms', { p_agreed: agreed, p_terms_version: termsVersion });
    if (error) {
      if (error.message.includes('terms_required')) return { status: 'refused' };
      throw new Error(error.message);
    }
    const out = data as Rpc;
    if (out?.status === 'agreed' || out?.status === 'already' || out?.status === 'terms_changed') return { status: out.status };
    throw new Error('동의 결과 형식이 올바르지 않음');
  });
}

/** 제작 공간 입구에서: 현재 약관 원문과, 내가 그 버전에 동의했는지 */
export interface TermsGateState {
  terms: CreatorTerms;
  agreement: TermsAgreement | null;
}

export async function getTermsGate(userId: string): Promise<QueryResult<TermsGateState>> {
  const [terms, agreements] = await Promise.all([getCurrentTerms(), listMyAgreements(userId)]);
  if (!terms.ok || !agreements.ok) return { ok: false };
  return {
    ok: true,
    data: { terms: terms.data, agreement: agreements.data.find((a) => a.termsVersion === terms.data.version) ?? null },
  };
}
