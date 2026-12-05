-- 10회차 10-C: 유료 승인 보류 해제. 10-A(미리보기·구매자 본문 권한)와 10-B(구매·정산)가 통과한 뒤 적용한다.
-- 바뀌는 것은 review_creator_pack의 유료 보류(paid_hold) 한 줄뿐이다. 발행은 10-A 마이그레이션의
-- creator_pack_publish가 제출본 가격·원 제작자·미리보기를 이미 보존한다. 기존 신청은 자동 승인하지 않는다
-- (심사 중인 신청은 운영자가 같은 차수로 다시 심사해야 공개된다).

create or replace function public.review_creator_pack(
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
  -- (10-C) 유료 보류 해제: 가격은 제출본 값(0 또는 5P 단위) 그대로 발행한다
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
