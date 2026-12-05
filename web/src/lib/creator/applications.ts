import { withClient, type QueryResult } from '../supabase/session-query';

/** 11-1회차 제작자 약관·동의(12-J: 신청·승인 폐지 → 약관 동의로 즉시 전환, 지난 신청은 읽기만). 모두 세션 클라이언트(RLS·DB 함수가 본인/운영자를 확인), 캐시하지 않는다 */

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

/** 운영자 읽기 전용 기록(12-J): 신청 방식이 폐지되어 결정은 하지 않고, 지난 신청을 최신순으로 보여 준다 */
export function listAllApplications(): Promise<QueryResult<CreatorApplication[]>> {
  return withClient('지난 제작자 신청', async (c) => {
    const { data, error } = await c.from('creator_applications').select(APPLICATION).order('submitted_at', { ascending: false }).limit(200);
    if (error) throw new Error(error.message);
    return ((data ?? []) as ApplicationRow[]).map(toApplication);
  });
}

/** 지난 신청 한 건 + 같은 회원의 모든 차수(최신부터). 없거나 권한이 없으면 null */
export function getApplicationWithHistory(id: string): Promise<QueryResult<{ application: CreatorApplication; history: CreatorApplication[] } | null>> {
  return withClient('지난 제작자 신청 상세', async (c) => {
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

type Rpc = { status?: string; agreed_at?: string } | null;

export type SwitchOutcome = { status: 'switched' | 'already' } | { status: 'terms_changed' } | { status: 'not_user' } | { status: 'refused' };

/**
 * A04 제작자로 시작하기(12-J): 동의 + 화면이 보여 준 약관 버전. 사용자 ID·동의 시각은 DB가 세션·서버 시각으로 정한다.
 * 일반 회원만 바뀌고(운영자는 not_user), 이미 제작자면 already. 포인트는 지급하지 않는다.
 */
export function becomeCreator(agreed: boolean, termsVersion: string): Promise<QueryResult<SwitchOutcome>> {
  return withClient('제작자 전환', async (c): Promise<SwitchOutcome> => {
    const { data, error } = await c.rpc('become_creator', { p_agreed: agreed, p_terms_version: termsVersion });
    if (error) {
      if (error.message.includes('terms_required')) return { status: 'refused' };
      throw new Error(error.message);
    }
    const out = data as Rpc;
    switch (out?.status) {
      case 'switched':
      case 'already':
      case 'terms_changed':
      case 'not_user':
        return { status: out.status };
      default:
        throw new Error('전환 결과 형식이 올바르지 않음');
    }
  });
}

/** 내가 동의한 약관 기록 (버전·시각·경로). 지금 버전에 동의했는지는 호출하는 쪽이 비교한다 */
export interface TermsAgreement {
  termsVersion: string;
  agreedAt: string;
  source: AgreementSource;
}

export type AgreementSource = 'application' | 'studio' | 'switch';

export function listMyAgreements(userId: string): Promise<QueryResult<TermsAgreement[]>> {
  return withClient('제작자 약관 동의', async (c) => {
    const { data, error } = await c.from('creator_terms_agreements').select('terms_version,agreed_at,source').eq('user_id', userId);
    if (error) throw new Error(error.message);
    return ((data ?? []) as { terms_version: string; agreed_at: string; source: AgreementSource }[]).map((r) => ({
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
