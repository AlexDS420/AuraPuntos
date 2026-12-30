-- Apply after supabase/schema.sql and before deploying the updated server.
begin;

create table if not exists public.aurapuntos_tenant_events (
  business_id text not null references public.aurapuntos_tenants (business_id) on delete cascade,
  event_id text not null check (length(event_id) between 1 and 256),
  payload jsonb,
  created_at timestamptz not null default now(),
  primary key (business_id, event_id)
);

alter table public.aurapuntos_tenant_events enable row level security;
revoke all on public.aurapuntos_tenant_events from public, anon, authenticated;
grant select, insert on public.aurapuntos_tenant_events to service_role;

create or replace function public.aurapuntos_save_tenant(
  p_business_id text,
  p_version integer,
  p_state jsonb,
  p_expected_version integer,
  p_owner jsonb,
  p_event_id text,
  p_event_payload jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_version integer;
  saved_payload jsonb;
  tenant_inserted boolean := false;
begin
  if p_business_id is null or p_state #>> '{config,businessId}' is distinct from p_business_id
     or jsonb_typeof(p_state -> 'members') is distinct from 'array'
     or p_version is null or p_version < 1
     or (p_expected_version is not null and (p_expected_version < 1 or p_version - 1 <> p_expected_version))
     or (p_owner is not null and p_owner ->> 'business_id' is distinct from p_business_id) then
    raise exception using errcode = '22023', message = 'Invalid AuraPuntos tenant write';
  end if;

  if p_expected_version is null then
    insert into public.aurapuntos_tenants (business_id, business_name, business_type, owner_email, version, state)
    values (
      p_business_id, p_state #>> '{config,name}', p_state #>> '{config,type}',
      nullif(p_state #>> '{config,ownerEmail}', ''), p_version, p_state
    )
    on conflict (business_id) do nothing;
    tenant_inserted := found;
  end if;

  if not tenant_inserted then
    -- Hold the lock through event lookup and the remaining writes for this business.
    select t.version into current_version
    from public.aurapuntos_tenants as t
    where t.business_id = p_business_id
    for no key update;
    if not found then
      return jsonb_build_object('status', 'conflict');
    end if;

    if p_event_id is not null then
      select e.payload into saved_payload
      from public.aurapuntos_tenant_events as e
      where e.business_id = p_business_id and e.event_id = p_event_id;
      if found then
        return jsonb_build_object('status', 'duplicate', 'payload', saved_payload);
      end if;
    end if;

    if p_expected_version is distinct from current_version then
      return jsonb_build_object('status', 'conflict');
    end if;

    update public.aurapuntos_tenants
    set business_name = p_state #>> '{config,name}',
        business_type = p_state #>> '{config,type}',
        owner_email = nullif(p_state #>> '{config,ownerEmail}', ''),
        version = p_version,
        state = p_state
    where business_id = p_business_id;
  end if;

  if p_owner is not null then
    insert into public.aurapuntos_owners (
      owner_id, email, password_hash, auth_provider, google_sub, business_id, owner_name, owner_role, created_at
    ) values (
      p_owner ->> 'owner_id',
      lower(btrim(p_owner ->> 'email')),
      p_owner ->> 'password_hash',
      p_owner ->> 'auth_provider',
      p_owner ->> 'google_sub',
      p_business_id,
      p_owner ->> 'owner_name',
      p_owner ->> 'owner_role',
      (p_owner ->> 'created_at')::timestamptz
    );
  end if;

  -- Index is derived from the committed state. Reconcile it inside the same transaction.
  with next_members as (
    select m.id, m.code, nullif(btrim(m.phone), '') as phone,
           nullif(lower(btrim(m.email)), '') as email
    from jsonb_to_recordset(p_state -> 'members') as m(id text, code text, phone text, email text)
  ), removed as (
    delete from public.aurapuntos_memberships_index as current_member
    where current_member.business_id = p_business_id
      and not exists (select 1 from next_members where id = current_member.member_id)
  )
  insert into public.aurapuntos_memberships_index as current_member (business_id, member_id, card_code, phone, email)
  select p_business_id, id, code, phone, email from next_members
  on conflict (business_id, member_id) do update
    set card_code = excluded.card_code, phone = excluded.phone, email = excluded.email, updated_at = now()
    where (current_member.card_code, current_member.phone, current_member.email)
      is distinct from (excluded.card_code, excluded.phone, excluded.email);

  if p_event_id is not null then
    insert into public.aurapuntos_tenant_events (business_id, event_id, payload)
    values (p_business_id, p_event_id, p_event_payload);
  end if;

  return jsonb_build_object('status', 'saved');
end;
$$;

revoke all on function public.aurapuntos_save_tenant(text, integer, jsonb, integer, jsonb, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.aurapuntos_save_tenant(text, integer, jsonb, integer, jsonb, text, jsonb)
  to service_role;

-- These tables were already protected by RLS. Make the server's required grants explicit.
grant select, insert, update on public.aurapuntos_tenants to service_role;
grant select, insert on public.aurapuntos_owners to service_role;
grant select, insert, update, delete on public.aurapuntos_memberships_index to service_role;
grant insert on public.aurapuntos_landing_inquiries to service_role;

notify pgrst, 'reload schema';
commit;
