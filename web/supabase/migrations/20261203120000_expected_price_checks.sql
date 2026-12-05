-- 11-2C-2A 보완: 화면이 확인한 가격으로만 차감한다.
--
-- 지금까지 purchase_pack·purchase_bundle은 구매 시점의 packs.price_points로 차감했고, 화면이 확인한 가격은 받지 않았다.
-- 확인 뒤 가격이 바뀌면 사용자가 본 금액과 다른 금액이 빠질 수 있다.
--
-- 방식: 기존 함수 본문은 그대로 두고, 확인 가격(p_expected_price)을 받는 함수를 하나씩 더한다.
--   1) 이미 구매했으면 기존 함수에 그대로 넘긴다(응답 유실 뒤 재요청 → exists, 가격 비교로 막지 않음)
--   2) 팩 행을 for share로 잠근 뒤(같은 트랜잭션 안에서 가격이 바뀌지 않게) 확인 가격과 비교
--      → 다르면 price_changed(차감·구매·일정 없음)
--   3) 같으면 기존 함수 실행(잔액 잠금·차감·구매·일정 한 트랜잭션, 그대로)
-- 기존 3·4인자 함수의 실행 권한은 회수해 앱이 가격 확인 없이 부를 수 없게 한다(새 함수는 정의자 권한으로 호출).

---------------------------------------------------------------------------
-- 1. 단일 유료 팩
---------------------------------------------------------------------------
create function public.purchase_pack(p_pack_id text, p_first_due_date date, p_cycle_days integer, p_expected_price integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_price integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if exists (select 1 from public.purchases b where b.buyer_id = v_user and b.pack_id = p_pack_id) then
    return public.purchase_pack(p_pack_id, p_first_due_date, p_cycle_days);
  end if;
  select p.price_points into v_price from public.packs p where p.id = p_pack_id and p.status = 'approved' for share;
  if found and (p_expected_price is null or v_price <> p_expected_price) then
    return jsonb_build_object('status', 'price_changed', 'price', v_price, 'expected', p_expected_price);
  end if;
  return public.purchase_pack(p_pack_id, p_first_due_date, p_cycle_days);
end;
$$;
revoke execute on function public.purchase_pack(text, date, integer) from public, anon, authenticated;
revoke execute on function public.purchase_pack(text, date, integer, integer) from public, anon;
grant execute on function public.purchase_pack(text, date, integer, integer) to authenticated;

---------------------------------------------------------------------------
-- 2. 묶음 구매(구성 비교 p_expected는 기존 함수가 그대로 한다)
---------------------------------------------------------------------------
create function public.purchase_bundle(p_bundle text, p_device text, p_expected text[], p_items jsonb, p_expected_price integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_price integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if exists (select 1 from public.purchases b where b.buyer_id = v_user and b.pack_id = p_bundle) then
    return public.purchase_bundle(p_bundle, p_device, p_expected, p_items);
  end if;
  select p.price_points into v_price from public.packs p
  where p.id = p_bundle and p.status = 'approved' and p.category = 'bundle' for share;
  if found and (p_expected_price is null or v_price <> p_expected_price) then
    return jsonb_build_object('status', 'price_changed', 'price', v_price, 'expected', p_expected_price);
  end if;
  return public.purchase_bundle(p_bundle, p_device, p_expected, p_items);
end;
$$;
revoke execute on function public.purchase_bundle(text, text, text[], jsonb) from public, anon, authenticated;
revoke execute on function public.purchase_bundle(text, text, text[], jsonb, integer) from public, anon;
grant execute on function public.purchase_bundle(text, text, text[], jsonb, integer) to authenticated;

-- 0P 재적용(reapply_bundle)은 차감이 없어 바꾸지 않는다(구성 비교 p_expected는 기존대로).
