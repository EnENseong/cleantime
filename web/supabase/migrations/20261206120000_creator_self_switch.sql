-- 12-J: 제작자 전환 간소화 — 신청 → 운영자 승인을 폐지하고, 일반 회원이 약관에 동의하면 바로 제작자가 된다.
-- 팩 공개는 지금처럼 팩마다 운영자 심사(review_creator_pack)가 필요하다. 포인트 규칙은 바꾸지 않는다(전환 보상 없음).
--
-- 보존: creator_applications(대기·반려·승인 기록), creator_terms v1 원문, 기존 동의 기록, 기존 제작자·운영자 역할.
-- 바뀌는 것:
--   1) 약관 v2 게시(현재 포인트 정책·즉시 전환·심사 공개). v1은 불변 트리거로 그대로 남는다.
--      → 현재 약관이 v2가 되므로 기존 제작자는 다음 제작 쓰기 전에 제작 공간에서 한 번 다시 동의한다(agree_creator_terms, 역할 유지).
--   2) 동의 경로에 'switch'(내 계정에서 전환) 추가
--   3) become_creator(): 일반 회원만, 명시적 동의 + 화면이 본 약관 버전 → 동의 기록(서버 시각) + 역할 user → creator 한 트랜잭션
--   4) 구 신청·승인 함수(apply_creator, review_creator_application) 실행 권한 회수 — 새 정책을 우회해 역할을 바꾸지 못하게
-- 되돌리기: supabase/ops/rollback-20261206-creator-self-switch.sql

-- ── 1) 약관 v2 ──
insert into public.creator_terms (version, title, body, published_at) values (
  'v2',
  '청소때 제작자 약관',
  E'1. 제작자 전환: 이 약관에 동의하면 지금 계정이 바로 제작자가 돼요. 내 일정·구매한 팩·포인트는 그대로예요.\n'
  || E'2. 공개 심사: 만든 팩은 하나씩 운영자 심사를 거쳐야 전시관에 공개돼요. 심사 중인 팩은 고칠 수 없고, 반려되면 사유를 보고 고쳐 다시 요청할 수 있어요.\n'
  || E'3. 포인트 적립: 유료 팩이 팔리면 가격의 80%가 내 포인트로 들어와요(20%는 서비스 몫). 첫 팩이 승인되면 한 번 100P, 무료 팩을 다른 회원이 처음 담으면 10P·처음 완료하면 20P를 받아요. 내가 만든 팩을 내가 이용한 것은 적립되지 않고, 같은 일로 두 번 적립되지 않아요.\n'
  || E'4. 포인트 성격: 포인트는 청소때 안에서 팩을 살 때만 쓰는 서비스 포인트예요. 현금으로 바꾸거나 출금할 수 없고, 유효기간은 없어요. 실제 결제는 일어나지 않아요.\n'
  || E'5. 적용 범위: 팩마다 적용할 수 있는 청소 부위와 기기(예: 드럼 세탁기, 화장실 배수구)를 밝혀 적어요.\n'
  || E'6. 출처: 사용한 자료와 이미지의 출처를 직접 확인하고 출처 칸에 적어요. 쓸 권리가 없는 자료와 이미지는 올리지 않아요.\n'
  || E'7. 안전: 기기를 손상시키거나 사람에게 위험한 방법(예: 세제 섞어 쓰기)을 안내하지 않아요.',
  '2026-12-06 12:00:00+09'
);

-- ── 2) 동의 경로 ──
alter table public.creator_terms_agreements drop constraint creator_terms_agreements_source_check;
alter table public.creator_terms_agreements add constraint creator_terms_agreements_source_check
  check (source in ('application', 'studio', 'switch'));

-- ── 3) 즉시 전환 ──
/*
 * A04 제작자로 시작하기. 요청에는 동의 여부와 화면이 보여 준 약관 버전만 받는다(사용자 ID는 세션).
 * 1) 프로필 행 잠금(더블클릭·두 탭 직렬화) 2) 운영자 → not_user(역할 그대로), 이미 제작자 → already
 * 3) 동의 필수 4) 약관 버전이 바뀌었으면 terms_changed 5) 동의 기록(서버 시각) + 역할 user → creator
 * 포인트는 지급하지 않는다(첫 팩 승인 100P는 review_creator_pack이 그대로 담당).
 */
create function public.become_creator(p_agreed boolean, p_terms_version text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_current text := public.creator_terms_current();
  v_at timestamptz;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select role into v_role from public.profiles where id = v_user for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_role = 'creator' then
    return jsonb_build_object('status', 'already');
  end if;
  if v_role is distinct from 'user' then
    return jsonb_build_object('status', 'not_user', 'role', v_role);
  end if;
  if p_agreed is distinct from true then
    raise exception 'terms_required' using errcode = 'P0001';
  end if;
  if p_terms_version is distinct from v_current then
    return jsonb_build_object('status', 'terms_changed', 'version', v_current);
  end if;

  insert into public.creator_terms_agreements (user_id, terms_version, agreed_at, source)
  values (v_user, v_current, now(), 'switch')
  on conflict (user_id, terms_version) do nothing;
  select agreed_at into v_at from public.creator_terms_agreements where user_id = v_user and terms_version = v_current;
  update public.profiles set role = 'creator' where id = v_user and role = 'user';
  return jsonb_build_object('status', 'switched', 'version', v_current, 'agreed_at', v_at);
end;
$$;

revoke execute on function public.become_creator(boolean, text) from public, anon;
grant execute on function public.become_creator(boolean, text) to authenticated;

-- ── 4) 구 신청·승인 경로 닫기 (함수와 기록은 남기고 실행만 막는다) ──
revoke execute on function public.apply_creator(text, boolean, text, integer) from public, anon, authenticated;
revoke execute on function public.review_creator_application(uuid, text, text, jsonb) from public, anon, authenticated;
