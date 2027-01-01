-- Run with the linked project's SQL CLI. All synthetic data is rolled back.
begin;
set local role service_role;
do $$
declare
  prefix text := 'qa-' || gen_random_uuid()::text;
  business text;
  dashboard jsonb;
  saved jsonb;
  target text;
  current_plan text := 'inicial';
  idx integer;
begin
  for idx in 1..2 loop
    business := prefix || '-' || idx;
    dashboard := jsonb_build_object(
      'config', jsonb_build_object('businessId', business, 'name', business, 'type', 'Café',
        'ownerName', 'QA', 'ownerEmail', business || '@example.test', 'plan', 'inicial'),
      'members', jsonb_build_array(jsonb_build_object('id','same-id','code','SAME01','name','QA ' || idx,
        'email', prefix || '@example.test','phone','999000123','points',idx * 8,'birthday','1995-09-05')),
      'transactions', jsonb_build_array(jsonb_build_object('id','tx','amountSpent',idx * 15,'memberId','same-id')),
      'rewards', jsonb_build_array(jsonb_build_object('id','reward','pointsCost',idx * 10)),
      'registers', jsonb_build_array(jsonb_build_object('id','cash','isOpen',idx = 1)),
      'redemptions', '[]'::jsonb, 'branches','[]'::jsonb,'monthlyHistory','[]'::jsonb,
      'notifications','[]'::jsonb,'staffMembers','[]'::jsonb,'promotions','[]'::jsonb,'promoReservations','[]'::jsonb
    );
    saved := public.aurapuntos_save_tenant_checked(business,1,dashboard,null,
      jsonb_build_object('business_id',business,'owner_id',business,'owner_name','QA','auth_provider','password',
      'email',business || '@example.test','created_at',now()),'same-event',null,'inicial');
    if saved->>'status' is distinct from 'saved' then raise exception 'insert failed'; end if;
    dashboard := jsonb_set(dashboard, '{config,ownerName}', to_jsonb('Owner ' || idx));
    saved := public.aurapuntos_save_tenant_checked(business,2,dashboard,1,null,'update-event',null,'inicial');
    if saved->>'status' is distinct from 'saved' or not exists (
      select from public.aurapuntos_tenants t join public.aurapuntos_owners o using (business_id)
      where t.business_id = business and t.state = dashboard and o.owner_name = 'Owner ' || idx
    ) then raise exception 'profile or state mismatch'; end if;
    begin
      update public.aurapuntos_tenants set state = jsonb_set(state,'{config,businessId}','"wrong"') where business_id = business;
      raise exception 'invalid scope accepted';
    exception when check_violation then null;
    end;
  end loop;
  if (select count(*) from public.aurapuntos_memberships_index where email = prefix || '@example.test'
      and phone = '999000123' and member_id = 'same-id') <> 2 then raise exception 'membership mismatch'; end if;
  foreach target in array array['negocio','multisucursal','inicial','multisucursal','negocio','inicial'] loop
    saved := public.aurapuntos_change_plan(business,target,current_plan,'qa','qa@example.test');
    if saved->>'status' is distinct from 'saved' or not exists (
      select from public.aurapuntos_tenants where business_id = business and plan = target
        and state = jsonb_set(dashboard,'{config,plan}',to_jsonb(target))
    ) then raise exception 'plan mismatch'; end if;
    current_plan := target;
  end loop;
  if (select count(*) from public.aurapuntos_plan_history where business_id = business) <> 6
    or not exists (select from public.aurapuntos_tenants where business_id = prefix || '-1'
      and version = 2 and plan = 'inicial' and state #>> '{members,0,points}' = '8'
      and state #>> '{transactions,0,amountSpent}' = '15') then raise exception 'cross-business update'; end if;
end $$;
rollback;
