-- 8회차: 제작자 팩 작성(초안) → 전시 신청(심사 중). R07(검토 상태·심사 중 잠금), R08(제작자는 본인 팩만)
-- 공개 전시용 packs·supplies(시스템 팩, 여러 팩이 준비물 공유)는 건드리지 않는다.
-- 제작자 팩은 별도 테이블에 두고, 준비물도 팩마다 따로 가진다(다른 팩의 준비물 문구가 바뀌지 않게).
-- 9회차 승인 때 공개 packs로 옮긴다(테마 필수). 이번 회차의 전이는 draft → in_review 하나뿐이다.

create table public.creator_packs (
  id uuid primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  summary text not null default '' check (char_length(summary) <= 500),
  category text check (category is null or category in ('washer', 'bedding', 'bathroom', 'drain')),
  condition_label text not null default '' check (char_length(condition_label) <= 120),
  -- 무료 0P 또는 5P 단위. 유료는 작성 정보로만 (판매는 10회차, 유료 본문 열람은 D14)
  price_points integer check (price_points is null or (price_points between 0 and 100000 and price_points % 5 = 0)),
  -- 일정 등록(member_schedules.cycle_days)과 같은 범위
  cycle_days integer check (cycle_days is null or cycle_days between 1 and 365),
  source_note text not null default '' check (char_length(source_note) <= 300),
  -- Storage pack-images 안의 경로: <owner_id>/<pack_id>/<파일>
  image_path text check (image_path is null or char_length(image_path) <= 300),
  status text not null default 'draft' check (status in ('draft', 'in_review', 'approved', 'rejected')),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint creator_packs_submitted check (status = 'draft' or submitted_at is not null)
);

-- 준비물: 팩마다 따로 (순서 = position)
create table public.creator_pack_supplies (
  pack_id uuid not null references public.creator_packs (id) on delete cascade,
  position integer not null check (position between 1 and 30),
  name text not null default '' check (char_length(name) <= 60),
  purpose text not null default '' check (char_length(purpose) <= 200),
  criteria text not null default '' check (char_length(criteria) <= 200),
  primary key (pack_id, position)
);

-- 방법: 순서가 있는 단계
create table public.creator_pack_steps (
  pack_id uuid not null references public.creator_packs (id) on delete cascade,
  position integer not null check (position between 1 and 30),
  body text not null default '' check (char_length(body) <= 300),
  primary key (pack_id, position)
);

create index creator_packs_owner_idx on public.creator_packs (owner_id, updated_at desc);

alter table public.creator_packs enable row level security;
alter table public.creator_pack_supplies enable row level security;
alter table public.creator_pack_steps enable row level security;

-- 소유자만 읽는다(초안·심사 중 모두). 운영자 열람은 9회차 심사에서 연다. 쓰기는 아래 함수로만
create policy "제작자 본인 팩 읽기" on public.creator_packs
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "제작자 본인 팩 준비물 읽기" on public.creator_pack_supplies
  for select to authenticated
  using (exists (select 1 from public.creator_packs p where p.id = pack_id and p.owner_id = (select auth.uid())));
create policy "제작자 본인 팩 방법 읽기" on public.creator_pack_steps
  for select to authenticated
  using (exists (select 1 from public.creator_packs p where p.id = pack_id and p.owner_id = (select auth.uid())));

grant select on public.creator_packs, public.creator_pack_supplies, public.creator_pack_steps to authenticated;

/* 제작자 역할인지 (profiles.role, 역할은 운영 작업으로만 바뀐다) */
create function public.is_creator(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles r where r.id = p_user and r.role = 'creator');
$$;

revoke execute on function public.is_creator(uuid) from public, anon, authenticated;

/*
 * 본문·준비물·방법을 쓴다(초안일 때만). 호출하는 함수가 이미 행을 잠갔다.
 * 빈 준비물 줄·빈 단계는 화면이 보내기 전에 지운다. 길이·범위는 테이블 제약이 막는다.
 */
create function public.creator_pack_write(p_id uuid, p_draft jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.creator_packs set
    title = btrim(p_draft->>'title'),
    summary = coalesce(btrim(p_draft->>'summary'), ''),
    category = nullif(btrim(coalesce(p_draft->>'category', '')), ''),
    condition_label = coalesce(btrim(p_draft->>'condition_label'), ''),
    price_points = (p_draft->>'price_points')::integer,
    cycle_days = (p_draft->>'cycle_days')::integer,
    source_note = coalesce(btrim(p_draft->>'source_note'), ''),
    updated_at = now()
  where id = p_id;

  delete from public.creator_pack_supplies where pack_id = p_id;
  insert into public.creator_pack_supplies (pack_id, position, name, purpose, criteria)
  select p_id, x.n, coalesce(btrim(x.v->>'name'), ''), coalesce(btrim(x.v->>'purpose'), ''), coalesce(btrim(x.v->>'criteria'), '')
  from jsonb_array_elements(coalesce(p_draft->'supplies', '[]'::jsonb)) with ordinality as x(v, n);

  delete from public.creator_pack_steps where pack_id = p_id;
  insert into public.creator_pack_steps (pack_id, position, body)
  select p_id, x.n, btrim(x.v #>> '{}')
  from jsonb_array_elements(coalesce(p_draft->'steps', '[]'::jsonb)) with ordinality as x(v, n);
end;
$$;

revoke execute on function public.creator_pack_write(uuid, jsonb) from public, anon, authenticated;

/* 신청에 모자란 항목 (화면의 src/lib/studio/pack-form.ts validateForSubmit과 같은 규칙) */
create function public.creator_pack_missing(p_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
    case when p.summary = '' then 'summary' end,
    case when p.category is null then 'category' end,
    case when p.condition_label = '' then 'condition_label' end,
    case when p.price_points is null then 'price_points' end,
    case when p.cycle_days is null then 'cycle_days' end,
    case when not exists (select 1 from public.creator_pack_supplies s where s.pack_id = p.id)
           or exists (select 1 from public.creator_pack_supplies s where s.pack_id = p.id and (s.name = '' or s.purpose = ''))
         then 'supplies' end,
    case when not exists (select 1 from public.creator_pack_steps t where t.pack_id = p.id)
           or exists (select 1 from public.creator_pack_steps t where t.pack_id = p.id and t.body = '')
         then 'steps' end,
    case when p.source_note = '' then 'source_note' end
  ], null)
  from public.creator_packs p where p.id = p_id;
$$;

revoke execute on function public.creator_pack_missing(uuid) from public, anon, authenticated;

/*
 * 소유자의 팩 행을 잠그고 가져온다. 없으면 이름만으로 새 초안을 만든다(ID는 화면이 미리 정한 UUID →
 * 첫 저장을 두 번 눌러도 한 건). 남의 팩이면 not_found(존재를 알려 주지 않는다).
 */
create function public.creator_pack_lock(p_user uuid, p_id uuid, p_title text)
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

revoke execute on function public.creator_pack_lock(uuid, uuid, text) from public, anon, authenticated;

/* C02 임시 저장: 이름만 있으면 된다. 초안이 아니면(심사 중 등) locked — 늦게 도착한 옛 탭 저장 */
create function public.save_creator_pack(p_id uuid, p_draft jsonb)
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
  if v.status <> 'draft' then
    return jsonb_build_object('status', 'locked', 'pack_status', v.status);
  end if;
  perform public.creator_pack_write(p_id, p_draft);
  return jsonb_build_object('status', 'saved', 'id', p_id);
end;
$$;

revoke execute on function public.save_creator_pack(uuid, jsonb) from public, anon;
grant execute on function public.save_creator_pack(uuid, jsonb) to authenticated;

/*
 * C02 전시 신청: 지금 화면의 내용으로 저장 + 필수 항목 확인 + 심사 중 전환을 한 트랜잭션으로.
 * - 이미 심사 중이면 already(더블클릭·두 탭·응답 유실 재시도) — 본문을 바꾸지 않는다
 * - 필수 항목이 모자라면 invalid + 항목 목록, 이번 요청의 저장도 되돌린다(이전 초안 그대로)
 * 제작자는 승인·공개로 바꿀 수 없다(그런 함수·권한이 없다).
 */
create function public.submit_creator_pack(p_id uuid, p_draft jsonb)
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
  v := public.creator_pack_lock(auth.uid(), p_id, p_draft->>'title');
  if v.status = 'in_review' then
    return jsonb_build_object('status', 'already', 'id', p_id, 'submitted_at', v.submitted_at);
  end if;
  if v.status <> 'draft' then
    return jsonb_build_object('status', 'locked', 'pack_status', v.status);
  end if;

  begin
    perform public.creator_pack_write(p_id, p_draft);
    v_missing := public.creator_pack_missing(p_id);
    if cardinality(v_missing) > 0 then
      raise exception 'incomplete' using errcode = 'P0001';
    end if;
  exception when sqlstate 'P0001' then
    if sqlerrm = 'incomplete' then
      return jsonb_build_object('status', 'invalid', 'missing', to_jsonb(v_missing));
    end if;
    raise;
  end;

  update public.creator_packs set status = 'in_review', submitted_at = now(), updated_at = now() where id = p_id;
  return jsonb_build_object('status', 'submitted', 'id', p_id, 'submitted_at', now());
end;
$$;

revoke execute on function public.submit_creator_pack(uuid, jsonb) from public, anon;
grant execute on function public.submit_creator_pack(uuid, jsonb) to authenticated;

/* 대표 이미지 경로 저장(초안일 때만). 파일은 먼저 Storage에 올리고(아래 정책), 경로를 여기서 붙인다 */
create function public.set_creator_pack_image(p_id uuid, p_path text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.creator_packs%rowtype;
begin
  v := public.creator_pack_lock(auth.uid(), p_id, null);
  if v.status <> 'draft' then
    return jsonb_build_object('status', 'locked', 'pack_status', v.status);
  end if;
  if p_path is not null and p_path not like (auth.uid()::text || '/' || p_id::text || '/%') then
    raise exception 'invalid_path' using errcode = 'P0001';
  end if;
  update public.creator_packs set image_path = p_path, updated_at = now() where id = p_id;
  return jsonb_build_object('status', 'saved', 'previous', v.image_path);
end;
$$;

revoke execute on function public.set_creator_pack_image(uuid, text) from public, anon;
grant execute on function public.set_creator_pack_image(uuid, text) to authenticated;

-- 대표 이미지: 비공개 버킷. 2MB, jpeg·png·webp
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pack-images', 'pack-images', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

/* Storage 경로 <owner>/<pack>/<파일>의 팩이 지금 사용자 소유의 초안인지 */
create function public.creator_pack_image_editable(p_object_name text)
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
      and p.status = 'draft'
  );
$$;

revoke execute on function public.creator_pack_image_editable(text) from public, anon;
grant execute on function public.creator_pack_image_editable(text) to authenticated;

-- 소유자만 읽는다(심사 중 포함). 올리기·바꾸기·지우기는 초안일 때만 → 신청 뒤에는 이미지도 잠긴다
create policy "제작자 본인 팩 이미지 읽기" on storage.objects
  for select to authenticated
  using (bucket_id = 'pack-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "제작자 초안 이미지 올리기" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'pack-images' and public.creator_pack_image_editable(name));
create policy "제작자 초안 이미지 바꾸기" on storage.objects
  for update to authenticated
  using (bucket_id = 'pack-images' and public.creator_pack_image_editable(name))
  with check (bucket_id = 'pack-images' and public.creator_pack_image_editable(name));
create policy "제작자 초안 이미지 지우기" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pack-images' and public.creator_pack_image_editable(name));
