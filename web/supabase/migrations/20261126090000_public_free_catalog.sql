-- 4회차: 공개 무료 팩 전시관 (비회원 읽기 전용)
-- 기획서 R07(승인 상태만 공개), R08(비회원은 전시관·공개 상세 열람), R11(화장실 부위 선택)

create table public.supplies (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  name text not null,
  purpose text not null,
  criteria text,
  shop_url text check (shop_url is null or shop_url like 'https://%'),
  shop_label text,
  constraint supplies_shop_pair check ((shop_url is null) = (shop_label is null))
);

create table public.packs (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  title text not null,
  summary text not null,
  category text not null check (category in ('washer', 'bedding', 'bathroom', 'drain')),
  condition_label text not null,
  price_points integer not null default 0 check (price_points >= 0 and price_points % 5 = 0),
  -- null이면 등록할 때 사용자가 직접 정한다 (화장실 구석 청소)
  cycle_days integer check (cycle_days is null or cycle_days > 0),
  status text not null default 'draft' check (status in ('draft', 'in_review', 'approved', 'rejected')),
  sort_order integer not null default 0,
  source_note text not null,
  is_demo_content boolean not null default true,
  created_at timestamptz not null default now()
);

-- 화장실 팩처럼 사용자가 고르는 부위
create table public.pack_areas (
  pack_id text not null references public.packs (id) on delete cascade,
  id text not null check (id ~ '^[a-z0-9-]+$'),
  name text not null,
  description text not null default '',
  sort_order integer not null default 0,
  primary key (pack_id, id)
);

-- area_id가 null이면 팩 공통 준비물
create table public.pack_supplies (
  pack_id text not null references public.packs (id) on delete cascade,
  area_id text,
  supply_id text not null references public.supplies (id),
  sort_order integer not null default 0,
  constraint pack_supplies_area_fk foreign key (pack_id, area_id) references public.pack_areas (pack_id, id) on delete cascade,
  constraint pack_supplies_unique unique nulls not distinct (pack_id, area_id, supply_id)
);

create table public.pack_steps (
  pack_id text not null references public.packs (id) on delete cascade,
  area_id text,
  step_no integer not null check (step_no > 0),
  body text not null,
  constraint pack_steps_area_fk foreign key (pack_id, area_id) references public.pack_areas (pack_id, id) on delete cascade,
  constraint pack_steps_unique unique nulls not distinct (pack_id, area_id, step_no)
);

create index pack_supplies_pack_idx on public.pack_supplies (pack_id);
create index pack_supplies_supply_idx on public.pack_supplies (supply_id);
create index pack_steps_pack_idx on public.pack_steps (pack_id);
create index packs_public_idx on public.packs (status, price_points, sort_order);

-- RLS: 승인된 팩과 그 하위 데이터만 읽기 허용. 쓰기 정책은 두지 않는다(비회원·회원 모두 쓰기 불가).
alter table public.supplies enable row level security;
alter table public.packs enable row level security;
alter table public.pack_areas enable row level security;
alter table public.pack_supplies enable row level security;
alter table public.pack_steps enable row level security;

create policy "승인된 팩은 누구나 읽기" on public.packs
  for select to anon, authenticated using (status = 'approved');

create policy "승인된 팩의 부위는 누구나 읽기" on public.pack_areas
  for select to anon, authenticated
  using (exists (select 1 from public.packs p where p.id = pack_id and p.status = 'approved'));

create policy "승인된 팩의 준비물 연결은 누구나 읽기" on public.pack_supplies
  for select to anon, authenticated
  using (exists (select 1 from public.packs p where p.id = pack_id and p.status = 'approved'));

create policy "승인된 팩의 방법은 누구나 읽기" on public.pack_steps
  for select to anon, authenticated
  using (exists (select 1 from public.packs p where p.id = pack_id and p.status = 'approved'));

create policy "승인된 팩에 쓰인 준비물은 누구나 읽기" on public.supplies
  for select to anon, authenticated
  using (exists (
    select 1 from public.pack_supplies ps join public.packs p on p.id = ps.pack_id
    where ps.supply_id = supplies.id and p.status = 'approved'
  ));

grant select on public.supplies, public.packs, public.pack_areas, public.pack_supplies, public.pack_steps
  to anon, authenticated;
