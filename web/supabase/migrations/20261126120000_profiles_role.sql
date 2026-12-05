-- 5-1회차: 역할 저장 (R08: 첫 가입은 일반 사용자, 역할은 가입 화면에서 고르지 않는다)
-- 같은 검증된 이메일로 Google에 로그인하면 Supabase가 기존 auth.users 행에 identity만 연결하므로
-- 새 프로필이 생기지 않고 기존 사용자 ID·역할이 그대로 유지된다.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'user' check (role in ('user', 'creator', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- 본인 프로필만 읽는다. 쓰기 정책이 없으므로 사용자가 역할을 바꿀 수 없다(역할 변경은 운영 작업)
create policy "본인 프로필 읽기" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

grant select on public.profiles to authenticated;

-- 가입(auth.users 생성) 때 일반 사용자 프로필을 만든다
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 이미 가입한 사용자(5회차 이메일 가입자)도 일반 사용자로 채운다
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;
