-- Deploy before the new server. A code rollback can leave these additive columns
-- in place. Keep the expiry worker running for businesses already on timed plans.
begin;

alter table public.aurapuntos_tenants
  add column if not exists plan_expires_at timestamptz,
  add column if not exists plan_duration_months smallint check (plan_duration_months between 1 and 12);
create index if not exists idx_aurapuntos_plan_expiry
  on public.aurapuntos_tenants (plan_expires_at) where plan_expires_at is not null;

-- Existing plans without a date remain unchanged until explicitly scheduled.
alter table public.aurapuntos_plan_history
  add column if not exists plan_expires_at timestamptz,
  add column if not exists plan_duration_months smallint check (plan_duration_months between 1 and 12),
  drop constraint if exists aurapuntos_plan_history_check;
alter table public.aurapuntos_plan_history
  add constraint aurapuntos_plan_history_check
    check (previous_plan <> new_plan or (plan_expires_at is not null and plan_duration_months is not null));

create or replace function public.aurapuntos_expire_plans(p_business_id text)
returns jsonb language sql security invoker set search_path = '' as $$
  with due as (
    select business_id, plan, plan_expires_at
    from public.aurapuntos_tenants
    where plan_expires_at <= now() and (p_business_id is null or business_id = p_business_id)
    order by business_id for no key update
  ), expired as (
    update public.aurapuntos_tenants t
    set plan = 'inicial', plan_expires_at = null, plan_duration_months = null, version = t.version + 1
    from due where t.business_id = due.business_id
    returning t.business_id, due.plan, due.plan_expires_at
  ), recorded as (
    insert into public.aurapuntos_plan_history
      (business_id, previous_plan, new_plan, admin_sub, admin_email, plan_expires_at)
    select business_id, plan, 'inicial', 'system:expiration', 'Vencimiento automático', plan_expires_at
    from expired returning business_id
  )
  select coalesce(jsonb_agg(business_id), '[]'::jsonb) from recorded;
$$;

create or replace function public.aurapuntos_set_plan_term(
  p_business_id text, p_plan text, p_expected_plan text, p_admin_sub text, p_admin_email text,
  p_duration_months integer, p_expected_expires_at timestamptz
) returns jsonb language plpgsql security invoker set search_path = '' set timezone = 'America/Lima' as $$
declare
  plans constant text[] := array['inicial', 'negocio', 'multisucursal'];
  active_plan text;
  current_end timestamptz;
  new_end timestamptz;
begin
  if array_position(plans, p_plan) is null or array_position(plans, p_expected_plan) is null
     or coalesce(p_admin_sub, '') = '' or coalesce(p_admin_email, '') = ''
     or (p_plan = 'inicial' and p_duration_months is not null)
     or (p_plan <> 'inicial' and coalesce(p_duration_months, 0) not between 1 and 12) then
    raise exception using errcode = '22023', message = 'Invalid AuraPuntos plan term';
  end if;
  perform public.aurapuntos_expire_plans(p_business_id);
  select t.plan, t.plan_expires_at into active_plan, current_end
    from public.aurapuntos_tenants t where t.business_id = p_business_id for no key update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if active_plan <> p_expected_plan or current_end is distinct from p_expected_expires_at then
    return jsonb_build_object('status', 'conflict');
  end if;
  if active_plan = 'inicial' and p_plan = 'inicial' then
    return jsonb_build_object('status', 'saved');
  end if;
  if p_plan <> 'inicial' then
    new_end := (case when active_plan = p_plan and current_end is not null then current_end
                     else date_trunc('milliseconds', now()) end) + make_interval(months => p_duration_months);
  end if;
  update public.aurapuntos_tenants t set plan = p_plan, plan_expires_at = new_end,
    plan_duration_months = p_duration_months, version = t.version + 1
    where t.business_id = p_business_id;
  insert into public.aurapuntos_plan_history
    (business_id, previous_plan, new_plan, admin_sub, admin_email, plan_expires_at, plan_duration_months)
    values (p_business_id, active_plan, p_plan, p_admin_sub, p_admin_email, new_end, p_duration_months);
  update public.aurapuntos_plan_requests r
    set status = 'approved', resolved_at = now(), resolved_by_sub = p_admin_sub
    where r.business_id = p_business_id and r.status = 'pending'
      and array_position(plans, r.requested_plan) <= array_position(plans, p_plan);
  return jsonb_build_object('status', 'saved');
end;
$$;

-- A request that started before expiry must not commit using obsolete privileges.
create or replace function public.aurapuntos_save_tenant_checked(
  p_business_id text,
  p_version integer,
  p_state jsonb,
  p_expected_version integer,
  p_owner jsonb,
  p_event_id text,
  p_event_payload jsonb,
  p_expected_plan text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_plan text;
begin
  perform public.aurapuntos_expire_plans(p_business_id);
  select t.plan into current_plan from public.aurapuntos_tenants AS t
    where t.business_id = p_business_id for no key update;
  if not found then
    current_plan := 'inicial';
  end if;
  if current_plan is distinct from p_expected_plan then
    return jsonb_build_object('status', 'conflict');
  end if;
  return public.aurapuntos_save_tenant(
    p_business_id, p_version, p_state, p_expected_version, p_owner, p_event_id, p_event_payload
  );
end;
$$;


-- During a rolling deployment an older client cannot overwrite a timed subscription.
create or replace function public.aurapuntos_change_plan(
  p_business_id text, p_plan text, p_expected_plan text, p_admin_sub text, p_admin_email text
) returns jsonb language sql security invoker set search_path = '' as $$
  select public.aurapuntos_set_plan_term(p_business_id, p_plan, p_expected_plan, p_admin_sub,
    p_admin_email, case when p_plan <> 'inicial' then 1 end, null);
$$;
revoke all on function public.aurapuntos_expire_plans(text),
  public.aurapuntos_set_plan_term(text,text,text,text,text,integer,timestamptz)
  from public, anon, authenticated;
grant execute on function public.aurapuntos_expire_plans(text),
  public.aurapuntos_set_plan_term(text,text,text,text,text,integer,timestamptz)
  to service_role;
notify pgrst, 'reload schema';
commit;
