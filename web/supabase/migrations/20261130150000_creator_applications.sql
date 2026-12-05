-- 11-1회차: 구매자가 같은 계정으로 제작자 되기 (R08)
-- 회원 신청(한 문장 + 제작자 약관 동의) → 운영자 승인·반려 → 승인하면 같은 UID의 역할 user → creator.
-- 약관은 버전별 원문을 보관하고 동의 시각은 서버가 기록한다. 기존 제작자도 첫 쓰기 전에 실제로 동의해야 한다.

-- ── 약관 원문 (버전마다 한 행, 화면은 이 원문을 그대로 보여 준다) ──
create table public.creator_terms (
  version text primary key check (version ~ '^v[0-9]+$'),
  title text not null,
  body text not null check (char_length(body) between 1 and 4000),
  published_at timestamptz not null default now()
);

alter table public.creator_terms enable row level security;
create policy "약관 원문 읽기" on public.creator_terms for select to authenticated using (true);
grant select on public.creator_terms to authenticated;

-- 원문은 바꾸지 않는다(새 내용은 새 버전). 소유자 역할의 실수도 막는다
create function public.creator_terms_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'terms_immutable' using errcode = 'P0001';
end;
$$;

create trigger creator_terms_no_update before update or delete on public.creator_terms
  for each row execute function public.creator_terms_immutable();

insert into public.creator_terms (version, title, body, published_at) values (
  'v1',
  '청소때 제작자 약관',
  E'1. 판매와 정산: 팩 판매 금액은 모의 포인트(P)로만 기록해요. 판매 한 건마다 제작자 몫 80%, 서비스 수수료 20%로 나눠 판매 내역에 남겨요.\n'
  || E'2. 지급: 실제 현금 지급이나 출금은 제공하지 않아요. 모의 포인트는 돈으로 바꿀 수 없어요.\n'
  || E'3. 적용 범위: 팩마다 적용할 수 있는 청소 부위와 기기(예: 드럼 세탁기, 화장실 배수구)를 밝혀 적어요.\n'
  || E'4. 출처: 사용한 자료와 이미지의 출처를 직접 확인하고 출처 칸에 적어요. 쓸 권리가 없는 자료와 이미지는 올리지 않아요.\n'
  || E'5. 심사: 제작자 승인과 별개로, 팩은 하나씩 운영자 심사를 거쳐야 전시관에 공개돼요. 심사 중인 팩은 고칠 수 없고, 반려되면 사유를 보고 고쳐 다시 신청할 수 있어요.\n'
  || E'6. 안전: 기기를 손상시키거나 사람에게 위험한 방법(예: 세제 섞어 쓰기)을 안내하지 않아요.',
  '2026-11-30 00:00:00+09'
);

/* 지금 동의를 받는 약관 버전 (가장 최근에 게시한 것) */
create function public.creator_terms_current()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select version from public.creator_terms order by published_at desc, version desc limit 1;
$$;

revoke execute on function public.creator_terms_current() from public, anon;
grant execute on function public.creator_terms_current() to authenticated;

-- ── 제작자 신청: 한 회 신청 = 한 행. 과거 차수의 문장·동의·사유·심사자·처리 시각을 보존한다 ──
create table public.creator_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  revision integer not null check (revision >= 1),
  pitch text not null check (char_length(pitch) between 1 and 200),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  terms_version text not null references public.creator_terms (version),
  agreed_at timestamptz not null default now(),
  submitted_at timestamptz not null default now(),
  -- 운영자 확인 두 가지(청소 주제인지, 대상·부위를 이해할 수 있는지)
  checks jsonb not null default '{}'::jsonb,
  reject_reason text check (reject_reason is null or char_length(reject_reason) between 1 and 200),
  reviewer_id uuid references auth.users (id),
  decided_at timestamptz,
  constraint creator_applications_revision unique (user_id, revision),
  constraint creator_applications_shape check (
    (status = 'pending' and reviewer_id is null and decided_at is null and reject_reason is null)
    or (status = 'approved' and reviewer_id is not null and decided_at is not null and reject_reason is null)
    or (status = 'rejected' and reviewer_id is not null and decided_at is not null and reject_reason is not null)
  )
);

-- 한 회원의 대기 신청은 한 건
create unique index creator_applications_one_pending on public.creator_applications (user_id) where status = 'pending';
create index creator_applications_pending_idx on public.creator_applications (submitted_at) where status = 'pending';

alter table public.creator_applications enable row level security;
create policy "본인 제작자 신청 읽기" on public.creator_applications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "운영자 제작자 신청 읽기" on public.creator_applications
  for select to authenticated using ((select public.is_admin()));
grant select on public.creator_applications to authenticated;

-- ── 제작자 약관 동의 (쓰기 권한의 기준). 신청 승인 때 그 차수의 동의를, 기존 제작자는 제작 공간에서 직접 ──
create table public.creator_terms_agreements (
  user_id uuid not null references auth.users (id) on delete cascade,
  terms_version text not null references public.creator_terms (version),
  agreed_at timestamptz not null,
  source text not null check (source in ('application', 'studio')),
  application_id uuid unique references public.creator_applications (id),
  primary key (user_id, terms_version),
  constraint creator_terms_agreements_source check ((source = 'application') = (application_id is not null))
);

alter table public.creator_terms_agreements enable row level security;
create policy "본인 약관 동의 읽기" on public.creator_terms_agreements
  for select to authenticated using (user_id = (select auth.uid()));
create policy "운영자 약관 동의 읽기" on public.creator_terms_agreements
  for select to authenticated using ((select public.is_admin()));
grant select on public.creator_terms_agreements to authenticated;

/* 현재 약관에 동의한 제작자인지 (쓰기 함수·Storage 정책이 쓴다) */
create function public.creator_terms_ok(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.creator_terms_agreements a
    where a.user_id = p_user and a.terms_version = public.creator_terms_current()
  );
$$;

revoke execute on function public.creator_terms_ok(uuid) from public, anon, authenticated;

/*
 * A02 제작자 신청·재신청 (일반 사용자만).
 * p_based_on = 화면이 기준으로 삼은 직전 차수(첫 신청 0, 재신청이면 직전 반려 차수).
 * 1) 프로필 행 잠금(같은 회원의 신청·심사 직렬화) 2) 역할 확인 3) 대기 중이면 exists(더블클릭·응답 유실 재시도)
 * 4) 직전 차수가 화면과 다르면 stale 5) 문장·동의·약관 버전 확인 6) 새 차수 행(동의 시각 = 서버 시각)
 */
create function public.apply_creator(p_pitch text, p_agreed boolean, p_terms_version text, p_based_on integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_pitch text := btrim(coalesce(p_pitch, ''));
  v_last public.creator_applications%rowtype;
  v_new public.creator_applications%rowtype;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select role into v_role from public.profiles where id = v_user for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_role <> 'user' then
    return jsonb_build_object('status', 'not_user', 'role', v_role);
  end if;

  select * into v_last from public.creator_applications where user_id = v_user order by revision desc limit 1;
  if found and v_last.status = 'pending' then
    return jsonb_build_object('status', 'exists', 'revision', v_last.revision, 'submitted_at', v_last.submitted_at);
  end if;
  if coalesce(v_last.revision, 0) <> coalesce(p_based_on, -1) then
    return jsonb_build_object('status', 'stale', 'revision', coalesce(v_last.revision, 0), 'last_status', v_last.status);
  end if;

  if v_pitch = '' then
    raise exception 'pitch_required' using errcode = 'P0001';
  end if;
  if char_length(v_pitch) > 200 then
    raise exception 'pitch_too_long' using errcode = 'P0001';
  end if;
  if p_agreed is distinct from true then
    raise exception 'terms_required' using errcode = 'P0001';
  end if;
  if p_terms_version is distinct from public.creator_terms_current() then
    return jsonb_build_object('status', 'terms_changed', 'version', public.creator_terms_current());
  end if;

  insert into public.creator_applications (user_id, revision, pitch, terms_version)
  values (v_user, coalesce(v_last.revision, 0) + 1, v_pitch, p_terms_version)
  returning * into v_new;
  return jsonb_build_object('status', 'submitted', 'revision', v_new.revision, 'submitted_at', v_new.submitted_at);
end;
$$;

revoke execute on function public.apply_creator(text, boolean, text, integer) from public, anon;
grant execute on function public.apply_creator(text, boolean, text, integer) to authenticated;

/*
 * M04 제작자 신청 승인·반려 (운영자만). 요청에는 화면이 연 신청 행 ID.
 * 1) 신청자 프로필 행 잠금 → 신청 행 잠금 2) 대기가 아니면 already(현재 결과 + 최신 차수) — 오래된 탭의 결정은
 *    그 차수에만 해당하므로 새 차수에 옮겨 붙지 않는다 3) 반려 = 공백을 뺀 사유
 * 4) 승인 = 두 확인 + 역할 user → creator + 그 차수의 약관 동의를 쓰기 기준으로 옮김 — 한 트랜잭션
 */
create function public.review_creator_application(p_id uuid, p_decision text, p_reason text, p_checks jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_role text;
  v public.creator_applications%rowtype;
  v_latest integer;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select user_id into v_owner from public.creator_applications where id = p_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select role into v_role from public.profiles where id = v_owner for update;
  select * into v from public.creator_applications where id = p_id for update;
  select max(revision) into v_latest from public.creator_applications where user_id = v_owner;

  if v.status <> 'pending' then
    return jsonb_build_object('status', 'already', 'decision', v.status, 'revision', v.revision, 'current_revision', v_latest);
  end if;

  if p_decision = 'rejected' then
    if v_reason is null then
      raise exception 'reason_required' using errcode = 'P0001';
    end if;
    if char_length(v_reason) > 200 then
      raise exception 'reason_too_long' using errcode = 'P0001';
    end if;
    update public.creator_applications
    set status = 'rejected', reject_reason = v_reason, checks = coalesce(p_checks, '{}'::jsonb),
        reviewer_id = auth.uid(), decided_at = now()
    where id = p_id;
    return jsonb_build_object('status', 'rejected', 'revision', v.revision);
  end if;

  if p_decision is distinct from 'approved' then
    raise exception 'invalid_decision' using errcode = 'P0001';
  end if;
  if not (coalesce((p_checks->>'cleaning')::boolean, false) and coalesce((p_checks->>'target')::boolean, false)) then
    raise exception 'checks_required' using errcode = 'P0001';
  end if;
  -- 제작자·운영자는 신청할 수 없지만, 방어로 일반 사용자일 때만 바꾼다(운영자 역할 보존)
  if v_role is distinct from 'user' then
    raise exception 'role_changed' using errcode = 'P0001';
  end if;

  update public.creator_applications
  set status = 'approved', checks = p_checks, reviewer_id = auth.uid(), decided_at = now()
  where id = p_id;
  update public.profiles set role = 'creator' where id = v_owner and role = 'user';
  insert into public.creator_terms_agreements (user_id, terms_version, agreed_at, source, application_id)
  values (v_owner, v.terms_version, v.agreed_at, 'application', v.id)
  on conflict (user_id, terms_version) do nothing;
  return jsonb_build_object('status', 'approved', 'revision', v.revision);
end;
$$;

revoke execute on function public.review_creator_application(uuid, text, text, jsonb) from public, anon;
grant execute on function public.review_creator_application(uuid, text, text, jsonb) to authenticated;

/*
 * C01·C02 기존 제작자의 약관 동의 (신청 이력 없이 제작자가 된 계정). 이미 동의했으면 already(재방문에 다시 묻지 않음).
 * 동의 시각은 서버 시각.
 */
create function public.agree_creator_terms(p_agreed boolean, p_terms_version text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_at timestamptz;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_creator(v_user) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_agreed is distinct from true then
    raise exception 'terms_required' using errcode = 'P0001';
  end if;
  if p_terms_version is distinct from public.creator_terms_current() then
    return jsonb_build_object('status', 'terms_changed', 'version', public.creator_terms_current());
  end if;
  select agreed_at into v_at from public.creator_terms_agreements where user_id = v_user and terms_version = p_terms_version;
  if found then
    return jsonb_build_object('status', 'already', 'agreed_at', v_at);
  end if;
  insert into public.creator_terms_agreements (user_id, terms_version, agreed_at, source)
  values (v_user, p_terms_version, now(), 'studio')
  returning agreed_at into v_at;
  return jsonb_build_object('status', 'agreed', 'agreed_at', v_at);
end;
$$;

revoke execute on function public.agree_creator_terms(boolean, text) from public, anon;
grant execute on function public.agree_creator_terms(boolean, text) to authenticated;

-- ── 제작 쓰기의 공통 입구: 역할에 더해 현재 약관 동의를 확인한다 (저장·전시 신청·이미지 경로 모두 이 함수를 거친다) ──
create or replace function public.creator_pack_lock(p_user uuid, p_id uuid, p_title text)
returns public.creator_packs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.creator_packs%rowtype;
begin
  if p_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_creator(p_user) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.creator_terms_ok(p_user) then
    raise exception 'terms_required' using errcode = '42501';
  end if;
  if p_title is not null and btrim(p_title) <> '' then
    insert into public.creator_packs (id, owner_id, title) values (p_id, p_user, btrim(p_title))
    on conflict (id) do nothing;
  end if;
  select * into v from public.creator_packs where id = p_id for update;
  if not found or v.owner_id <> p_user then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return v;
end;
$$;

-- Storage 이미지 올리기·바꾸기·지우기도 같은 기준 (동의 전 업로드로 파일만 남는 일을 막는다)
create or replace function public.creator_pack_image_editable(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.creator_terms_ok(auth.uid()) and exists (
    select 1 from public.creator_packs p
    where p.id::text = (storage.foldername(p_object_name))[2]
      and p.owner_id = auth.uid()
      and p.owner_id::text = (storage.foldername(p_object_name))[1]
      and p.status in ('draft', 'rejected')
  );
$$;
