begin;

-- The tenant key is authoritative. A stale client cannot move a dashboard or set its plan.
create or replace function public.aurapuntos_scope_dashboard()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.state #>> '{config,businessId}' is distinct from new.business_id
     or (tg_op = 'UPDATE' and old.business_id is distinct from new.business_id) then
    raise exception using errcode = '23514', message = 'Invalid dashboard business scope';
  end if;
  new.state := jsonb_set(new.state, '{config,plan}', to_jsonb(new.plan));
  return new;
end;
$$;
create trigger aurapuntos_scope_dashboard before insert or update on public.aurapuntos_tenants
for each row execute function public.aurapuntos_scope_dashboard();

-- Only editable profile fields are mirrored. Login credentials are never taken from the dashboard.
create or replace function public.aurapuntos_sync_owner_profile()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  update public.aurapuntos_owners
    set owner_name = coalesce(nullif(btrim(new.state #>> '{config,ownerName}'), ''), owner_name),
        owner_role = coalesce(nullif(btrim(new.state #>> '{config,ownerRole}'), ''), 'Dueño')
    where business_id = new.business_id;
  return new;
end;
$$;
grant update (owner_name, owner_role) on public.aurapuntos_owners to service_role;
revoke all on function public.aurapuntos_scope_dashboard(), public.aurapuntos_sync_owner_profile() from public, anon, authenticated;
create trigger aurapuntos_sync_owner_profile after update of state on public.aurapuntos_tenants
for each row when (old.state #>> '{config,ownerName}' is distinct from new.state #>> '{config,ownerName}'
  or old.state #>> '{config,ownerRole}' is distinct from new.state #>> '{config,ownerRole}')
execute function public.aurapuntos_sync_owner_profile();

update public.aurapuntos_tenants set state = jsonb_set(state, '{config,plan}', to_jsonb(plan))
where state #>> '{config,plan}' is distinct from plan;
commit;
