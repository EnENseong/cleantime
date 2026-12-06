-- 12-L 가입 보상 500P를 ‘이메일 인증 완료’ 때 지급
--
-- 이전(11-3A): auth.users 행이 생기는 순간(메일 인증 전) 지급 → 인증하지 않은 가입을 반복하면
--   쓰이지 않는 500P가 원장에 쌓이고, 나중에 인증하면 그대로 쓸 수 있었다.
-- 이후:
--   - 행이 생길 때 이미 인증된 경우(Google 가입 등 email_confirmed_at이 채워져 들어옴) → 바로 지급
--   - 이메일 가입은 인증번호 확인으로 email_confirmed_at이 처음 채워질 때 지급
--   - 키 signup:<회원>은 그대로라 어느 경로로 와도 한 번만(소급 제외 키도 그대로 존중)
--   - 보상 처리에 문제가 생겨도 가입·인증 자체는 실패시키지 않는다(경고만, 11-3A와 같음)
-- 기존 회원: 모두 이미 인증된 상태라 새 트리거가 불리지 않는다(미인증 계정 0, 2026-12-06 조회).

/** 가입 보상 지급(내부). 실패해도 호출한 가입·인증을 막지 않는다 */
create or replace function public.grant_signup_bonus(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform public.point_post(p_user, 500, 'signup_bonus', 'signup:' || p_user, null, null, null, '가입 환영 포인트');
  exception when others then
    raise warning 'signup_bonus_failed user=% err=%', p_user, sqlerrm;
  end;
end;
$$;
revoke execute on function public.grant_signup_bonus(uuid) from public, anon, authenticated;

/** 가입(행 생성): 프로필은 항상, 보상은 이미 인증된 경우만 */
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  if new.email_confirmed_at is not null then
    perform public.grant_signup_bonus(new.id);
  end if;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

/** 이메일 인증 완료(email_confirmed_at이 비어 있다가 처음 채워짐): 보상 */
create or replace function public.handle_user_confirmed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.grant_signup_bonus(new.id);
  return new;
end;
$$;
revoke execute on function public.handle_user_confirmed() from public, anon, authenticated;

drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.handle_user_confirmed();
