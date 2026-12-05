-- 9회차: 운영자 심사(M01·M02) — 반려 → 수정·재신청 → 승인 → 공개 전시. R07(승인 테마 필수·반려 사유 필수), R08(운영자만 심사)
-- 공개 단위 = 한 번 승인된 제출본(팩 ID + 신청 차수) 한 건. 승인과 공개본 저장은 한 함수(한 트랜잭션)에서 함께 성공한다.
-- 유료 팩은 이번 회차에 승인하지 않는다(D14, 10회차). 8회차 인계: 저장 안 한 새 팩의 불완전 신청이 초안을 남기던 문제도 고친다.

-- 공개 팩: 테마(와이어프레임 ‘자취 입문’·‘미뤄둔 청소’), 대표 이미지 경로, 승인한 제작자 팩(1:1)
alter table public.packs
  add column theme text check (theme is null or theme in ('starter', 'overdue')),
  add column image_path text check (image_path is null or char_length(image_path) <= 300),
  add column origin_creator_pack_id uuid unique;

-- 제작자 팩: 신청 차수(첫 신청 1, 재신청마다 +1), 최근 반려 사유, 승인 테마, 공개 팩 ID(1:1)
alter table public.creator_packs
  add column revision integer not null default 0 check (revision >= 0),
  add column reject_reason text check (reject_reason is null or char_length(reject_reason) <= 500),
  add column theme text check (theme is null or theme in ('starter', 'overdue')),
  add column public_pack_id text unique references public.packs (id);

-- 이미 신청된 팩(8회차 심사 중 1건)은 1차
update public.creator_packs set revision = 1 where status <> 'draft';

alter table public.packs
  add constraint packs_origin_fk foreign key (origin_creator_pack_id) references public.creator_packs (id);

-- 심사 기록: 한 팩의 한 차수에 결정은 한 번
create table public.creator_pack_reviews (
  id uuid primary key default gen_random_uuid(),
  pack_id uuid not null references public.creator_packs (id) on delete cascade,
  revision integer not null check (revision >= 1),
  decision text not null check (decision in ('approved', 'rejected')),
  reason text check (reason is null or char_length(reason) between 1 and 500),
  theme text check (theme is null or theme in ('starter', 'overdue')),
  -- 네 가지 검토 항목: 기기 손상·안전 위험, 안내 출처, 설명 충실도, 테마 적합성
  checks jsonb not null default '{}'::jsonb,
  reviewer_id uuid not null references auth.users (id),
  decided_at timestamptz not null default now(),
  public_pack_id text references public.packs (id),
  constraint creator_pack_reviews_once unique (pack_id, revision),
  constraint creator_pack_reviews_shape check (
    (decision = 'approved' and theme is not null and public_pack_id is not null and reason is null)
    or (decision = 'rejected' and reason is not null and theme is null and public_pack_id is null)
  )
);

alter table public.creator_pack_reviews enable row level security;

/* 지금 사용자가 운영자인지 (RLS 정책에서도 쓴다. 다른 사용자의 역할은 알려 주지 않는다) */
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles r where r.id = auth.uid() and r.role = 'admin');
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 운영자는 신청된(초안이 아닌) 제작자 팩과 하위 데이터를 읽는다. 미신청 초안은 소유자만
create policy "운영자 제출된 팩 읽기" on public.creator_packs
  for select to authenticated using (status <> 'draft' and (select public.is_admin()));
create policy "운영자 제출된 팩 준비물 읽기" on public.creator_pack_supplies
  for select to authenticated
  using ((select public.is_admin()) and exists (select 1 from public.creator_packs p where p.id = pack_id and p.status <> 'draft'));
create policy "운영자 제출된 팩 방법 읽기" on public.creator_pack_steps
  for select to authenticated
  using ((select public.is_admin()) and exists (select 1 from public.creator_packs p where p.id = pack_id and p.status <> 'draft'));

-- 심사 기록: 소유자(반려 사유 확인)와 운영자만
create policy "본인 팩 심사 기록 읽기" on public.creator_pack_reviews
  for select to authenticated
  using (exists (select 1 from public.creator_packs p where p.id = pack_id and p.owner_id = (select auth.uid())));
create policy "운영자 심사 기록 읽기" on public.creator_pack_reviews
  for select to authenticated using ((select public.is_admin()));

grant select on public.creator_pack_reviews to authenticated;

-- 이미지: 반려된 팩도 소유자가 교체할 수 있다(초안·반려만 편집)
create or replace function public.creator_pack_image_editable(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.creator_packs p
    where p.id::text = (storage.foldername(p_object_name))[2]
      and p.owner_id = auth.uid()
      and p.owner_id::text = (storage.foldername(p_object_name))[1]
      and p.status in ('draft', 'rejected')
  );
$$;

/* 운영자: 신청된 팩의 이미지 / 누구나: 승인·공개된 팩이 가리키는 이미지 */
create function public.pack_image_readable(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.packs k where k.image_path = p_object_name and k.status = 'approved')
    or (public.is_admin() and exists (
      select 1 from public.creator_packs p
      where p.id::text = (storage.foldername(p_object_name))[2] and p.status <> 'draft'
    ));
$$;

revoke execute on function public.pack_image_readable(text) from public;
grant execute on function public.pack_image_readable(text) to anon, authenticated;

create policy "공개 팩·심사 자료 이미지 읽기" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'pack-images' and public.pack_image_readable(name));

/* 임시 저장: 초안과 반려본만 (반려본은 저장해도 반려 상태 그대로, 재신청은 submit) */
create or replace function public.save_creator_pack(p_id uuid, p_draft jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.creator_packs%rowtype;
begin
  if coalesce(btrim(p_draft->>'title'), '') = '' then
    raise exception 'title_required' using errcode = 'P0001';
  end if;
  v := public.creator_pack_lock(auth.uid(), p_id, p_draft->>'title');
  if v.status not in ('draft', 'rejected') then
    return jsonb_build_object('status', 'locked', 'pack_status', v.status);
  end if;
  perform public.creator_pack_write(p_id, p_draft);
  return jsonb_build_object('status', 'saved', 'id', p_id);
end;
$$;

/*
 * 전시 신청·재신청. 행 만들기(저장 안 한 새 팩)까지 하위 트랜잭션 안에서 해서,
 * 필수 항목이 모자라면 새 초안도 남기지 않고 기존 초안도 그대로 둔다(8회차 인계 수정).
 * 신청할 때마다 차수 +1, 반려 사유는 비운다(기록은 creator_pack_reviews에 남아 있다).
 */
create or replace function public.submit_creator_pack(p_id uuid, p_draft jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.creator_packs%rowtype;
  v_missing text[];
begin
  if coalesce(btrim(p_draft->>'title'), '') = '' then
    raise exception 'title_required' using errcode = 'P0001';
  end if;

  begin
    v := public.creator_pack_lock(auth.uid(), p_id, p_draft->>'title');
    if v.status = 'in_review' then
      return jsonb_build_object('status', 'already', 'id', p_id, 'revision', v.revision, 'submitted_at', v.submitted_at);
    end if;
    if v.status not in ('draft', 'rejected') then
      return jsonb_build_object('status', 'locked', 'pack_status', v.status);
    end if;
    perform public.creator_pack_write(p_id, p_draft);
    v_missing := public.creator_pack_missing(p_id);
    if cardinality(v_missing) > 0 then
      raise exception 'incomplete' using errcode = 'P0001';
    end if;
    update public.creator_packs
    set status = 'in_review', revision = v.revision + 1, submitted_at = now(), reject_reason = null, updated_at = now()
    where id = p_id;
    return jsonb_build_object('status', 'submitted', 'id', p_id, 'revision', v.revision + 1, 'submitted_at', now());
  exception when sqlstate 'P0001' then
    if sqlerrm = 'incomplete' then
      return jsonb_build_object('status', 'invalid', 'missing', to_jsonb(v_missing));
    end if;
    raise;
  end;
end;
$$;

/* 대표 이미지 경로: 초안·반려본만 */
create or replace function public.set_creator_pack_image(p_id uuid, p_path text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.creator_packs%rowtype;
begin
  v := public.creator_pack_lock(auth.uid(), p_id, null);
  if v.status not in ('draft', 'rejected') then
    return jsonb_build_object('status', 'locked', 'pack_status', v.status);
  end if;
  if p_path is not null and p_path not like (auth.uid()::text || '/' || p_id::text || '/%') then
    raise exception 'invalid_path' using errcode = 'P0001';
  end if;
  update public.creator_packs set image_path = p_path, updated_at = now() where id = p_id;
  return jsonb_build_object('status', 'saved', 'previous', v.image_path);
end;
$$;

/* 승인: 공개 packs + 팩 전용 준비물(supplies 새 ID) + 단계. 공개 ID는 원본에서 정해져 재시도해도 같은 ID */
create function public.creator_pack_publish(p_pack public.creator_packs, p_theme text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_public text := 'creator-' || p_pack.id::text;
begin
  insert into public.packs (id, title, summary, category, condition_label, price_points, cycle_days, status,
                            sort_order, source_note, is_demo_content, theme, image_path, origin_creator_pack_id)
  values (v_public, p_pack.title, p_pack.summary, p_pack.category, p_pack.condition_label, 0, p_pack.cycle_days, 'approved',
          (select coalesce(max(k.sort_order), 0) + 10 from public.packs k), p_pack.source_note, false, p_theme,
          p_pack.image_path, p_pack.id);

  insert into public.supplies (id, name, purpose, criteria)
  select v_public || '-s' || s.position, s.name, s.purpose, nullif(s.criteria, '')
  from public.creator_pack_supplies s where s.pack_id = p_pack.id;

  insert into public.pack_supplies (pack_id, area_id, supply_id, sort_order)
  select v_public, null, v_public || '-s' || s.position, s.position
  from public.creator_pack_supplies s where s.pack_id = p_pack.id;

  insert into public.pack_steps (pack_id, area_id, step_no, body)
  select v_public, null, t.position, t.body
  from public.creator_pack_steps t where t.pack_id = p_pack.id;

  return v_public;
end;
$$;

revoke execute on function public.creator_pack_publish(public.creator_packs, text) from public, anon, authenticated;

/*
 * M02 승인·반려 (운영자만). 요청에는 팩 ID와 화면이 열었던 신청 차수.
 * 1) 행 잠금(같은 팩의 동시 심사 직렬화) 2) 그 차수가 이미 결정됐으면 already(현재 결과) 3) 지금 심사 중인 차수가 아니면 stale
 * 4) 재검사 후 결정. 승인 = 네 항목 + 허용 테마 + 무료 + 필수 항목 → 공개본·기록·상태를 한 트랜잭션으로.
 */
create function public.review_creator_pack(
  p_id uuid,
  p_revision integer,
  p_decision text,
  p_reason text,
  p_theme text,
  p_checks jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.creator_packs%rowtype;
  r public.creator_pack_reviews%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_public text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v from public.creator_packs where id = p_id for update;
  if not found or v.status = 'draft' then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  select * into r from public.creator_pack_reviews where pack_id = p_id and revision = p_revision;
  if found then
    return jsonb_build_object('status', 'already', 'decision', r.decision, 'revision', r.revision,
      'public_pack_id', r.public_pack_id, 'pack_status', v.status, 'current_revision', v.revision);
  end if;
  if v.status <> 'in_review' or p_revision is distinct from v.revision then
    return jsonb_build_object('status', 'stale', 'pack_status', v.status, 'current_revision', v.revision);
  end if;

  if p_decision = 'rejected' then
    if v_reason is null then
      raise exception 'reason_required' using errcode = 'P0001';
    end if;
    insert into public.creator_pack_reviews (pack_id, revision, decision, reason, checks, reviewer_id)
    values (p_id, v.revision, 'rejected', v_reason, coalesce(p_checks, '{}'::jsonb), auth.uid());
    update public.creator_packs set status = 'rejected', reject_reason = v_reason, updated_at = now() where id = p_id;
    return jsonb_build_object('status', 'rejected', 'revision', v.revision);
  end if;

  if p_decision is distinct from 'approved' then
    raise exception 'invalid_decision' using errcode = 'P0001';
  end if;
  if v.price_points is distinct from 0 then
    return jsonb_build_object('status', 'paid_hold', 'revision', v.revision);
  end if;
  if p_theme is null or p_theme not in ('starter', 'overdue') then
    raise exception 'theme_required' using errcode = 'P0001';
  end if;
  if not (coalesce((p_checks->>'safety')::boolean, false) and coalesce((p_checks->>'source')::boolean, false)
          and coalesce((p_checks->>'completeness')::boolean, false) and coalesce((p_checks->>'theme_fit')::boolean, false)) then
    raise exception 'checks_required' using errcode = 'P0001';
  end if;
  if cardinality(public.creator_pack_missing(p_id)) > 0 then
    raise exception 'incomplete' using errcode = 'P0001';
  end if;

  v_public := public.creator_pack_publish(v, p_theme);
  insert into public.creator_pack_reviews (pack_id, revision, decision, theme, checks, reviewer_id, public_pack_id)
  values (p_id, v.revision, 'approved', p_theme, p_checks, auth.uid(), v_public);
  update public.creator_packs
  set status = 'approved', theme = p_theme, public_pack_id = v_public, reject_reason = null, updated_at = now()
  where id = p_id;
  return jsonb_build_object('status', 'approved', 'revision', v.revision, 'public_pack_id', v_public);
end;
$$;

revoke execute on function public.review_creator_pack(uuid, integer, text, text, text, jsonb) from public, anon;
grant execute on function public.review_creator_pack(uuid, integer, text, text, text, jsonb) to authenticated;
