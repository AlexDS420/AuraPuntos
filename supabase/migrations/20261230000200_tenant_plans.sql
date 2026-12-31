-- Apply after 20261230000100_durable_tenant_writes.sql, before deploying the app.
begin;

alter table public.aurapuntos_tenants
  add column if not exists plan text not null default 'inicial'
    check (plan in ('inicial', 'negocio', 'multisucursal'));

create table if not exists public.aurapuntos_plan_requests (
  id uuid primary key default gen_random_uuid(),
  business_id text not null references public.aurapuntos_tenants (business_id) on delete cascade,
  owner_id text not null,
  current_plan text not null check (current_plan in ('inicial', 'negocio', 'multisucursal')),
  requested_plan text not null check (requested_plan in ('negocio', 'multisucursal')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'superseded')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by_sub text,
  check ((status = 'pending') = (resolved_at is null))
);

create unique index if not exists idx_aurapuntos_pending_plan_request
  on public.aurapuntos_plan_requests (business_id) where status = 'pending';
create index if not exists idx_aurapuntos_plan_requests_created_at
  on public.aurapuntos_plan_requests (created_at desc);

create table if not exists public.aurapuntos_plan_history (
  id uuid primary key default gen_random_uuid(),
  business_id text not null,
  previous_plan text not null check (previous_plan in ('inicial', 'negocio', 'multisucursal')),
  new_plan text not null check (new_plan in ('inicial', 'negocio', 'multisucursal')),
  admin_sub text not null,
  admin_email text not null,
  created_at timestamptz not null default now(),
  check (previous_plan <> new_plan)
);

create index if not exists idx_aurapuntos_plan_history_created_at
  on public.aurapuntos_plan_history (created_at desc);

alter table public.aurapuntos_plan_requests enable row level security;
alter table public.aurapuntos_plan_history enable row level security;
revoke all on public.aurapuntos_plan_requests, public.aurapuntos_plan_history
  from public, anon, authenticated, service_role;
grant select, insert, update on public.aurapuntos_plan_requests to service_role;
grant select, insert on public.aurapuntos_plan_history to service_role;
grant select on public.aurapuntos_landing_inquiries to service_role;

-- Acquire the same tenant row lock as a plan change before allowing a tenant write.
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

create or replace function public.aurapuntos_request_plan_upgrade(
  p_business_id text, p_owner_id text, p_requested_plan text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  plans constant text[] := array['inicial', 'negocio', 'multisucursal'];
  active_plan text;
  pending_request public.aurapuntos_plan_requests%rowtype;
begin
  select t.plan into active_plan from public.aurapuntos_tenants AS t
    where t.business_id = p_business_id for no key update;
  if not found or array_position(plans, p_requested_plan) is null
     or array_position(plans, p_requested_plan) <= array_position(plans, active_plan)
     or not exists (
       select 1 from public.aurapuntos_owners as o
       where o.owner_id = p_owner_id and o.business_id = p_business_id
     ) then
    return null;
  end if;

  select r.* into pending_request from public.aurapuntos_plan_requests AS r
    where r.business_id = p_business_id and r.status = 'pending';
  if found then
    if pending_request.requested_plan = p_requested_plan then
      return to_jsonb(pending_request);
    end if;
    update public.aurapuntos_plan_requests set status = 'superseded', resolved_at = now()
      where id = pending_request.id;
  end if;

  insert into public.aurapuntos_plan_requests (business_id, owner_id, current_plan, requested_plan)
    values (p_business_id, p_owner_id, active_plan, p_requested_plan)
    returning * into pending_request;
  return to_jsonb(pending_request);
end;
$$;

create or replace function public.aurapuntos_change_plan(
  p_business_id text, p_plan text, p_expected_plan text, p_admin_sub text, p_admin_email text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  plans constant text[] := array['inicial', 'negocio', 'multisucursal'];
  active_plan text;
begin
  if array_position(plans, p_plan) is null or array_position(plans, p_expected_plan) is null
     or coalesce(p_admin_sub, '') = '' or coalesce(p_admin_email, '') = '' then
    raise exception using errcode = '22023', message = 'Invalid AuraPuntos plan change';
  end if;
  select t.plan into active_plan from public.aurapuntos_tenants AS t
    where t.business_id = p_business_id for no key update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if active_plan is distinct from p_expected_plan then
    return jsonb_build_object('status', 'conflict');
  end if;

  if active_plan <> p_plan then
    -- Advancing the version also invalidates any in-flight mutation computed on the old plan.
    update public.aurapuntos_tenants AS t set plan = p_plan, version = t.version + 1
      where t.business_id = p_business_id;
    insert into public.aurapuntos_plan_history (business_id, previous_plan, new_plan, admin_sub, admin_email)
      values (p_business_id, active_plan, p_plan, p_admin_sub, p_admin_email);
    update public.aurapuntos_plan_requests AS r
      set status = 'approved', resolved_at = now(), resolved_by_sub = p_admin_sub
      where r.business_id = p_business_id and r.status = 'pending'
        and array_position(plans, r.requested_plan) <= array_position(plans, p_plan);
  end if;
  return jsonb_build_object('status', 'saved');
end;
$$;

create or replace function public.aurapuntos_reject_plan_request(
  p_request_id uuid, p_admin_sub text
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  request_business_id text;
begin
  if coalesce(p_admin_sub, '') = '' then
    raise exception using errcode = '22023', message = 'Missing AuraPuntos administrator';
  end if;
  select r.business_id into request_business_id from public.aurapuntos_plan_requests AS r
    where r.id = p_request_id and r.status = 'pending';
  if not found then
    return false;
  end if;
  perform 1 from public.aurapuntos_tenants AS t
    where t.business_id = request_business_id for no key update;
  update public.aurapuntos_plan_requests AS r
    set status = 'rejected', resolved_at = now(), resolved_by_sub = p_admin_sub
    where r.id = p_request_id and r.status = 'pending';
  return found;
end;
$$;

revoke all on function public.aurapuntos_save_tenant_checked(text, integer, jsonb, integer, jsonb, text, jsonb, text),
  public.aurapuntos_request_plan_upgrade(text, text, text),
  public.aurapuntos_change_plan(text, text, text, text, text),
  public.aurapuntos_reject_plan_request(uuid, text)
  from public, anon, authenticated;
grant execute on function public.aurapuntos_save_tenant_checked(text, integer, jsonb, integer, jsonb, text, jsonb, text),
  public.aurapuntos_request_plan_upgrade(text, text, text),
  public.aurapuntos_change_plan(text, text, text, text, text),
  public.aurapuntos_reject_plan_request(uuid, text)
  to service_role;

notify pgrst, 'reload schema';
commit;
