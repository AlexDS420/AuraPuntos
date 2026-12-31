create or replace function public.aurapuntos_change_owner_password(
  p_owner_id text,
  p_business_id text,
  p_password_hash text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  changed boolean;
begin
  if p_owner_id is null or length(p_owner_id) > 120
     or p_business_id is null or length(p_business_id) > 120
     or p_password_hash is null or p_password_hash !~ '^[a-f0-9]{32}:[a-f0-9]{128}$' then
    raise exception 'Invalid owner password change input';
  end if;

  update public.aurapuntos_owners
     set password_hash = p_password_hash
   where owner_id = p_owner_id
     and business_id = p_business_id;
  changed := found;
  return changed;
end;
$$;

revoke all on function public.aurapuntos_change_owner_password(text, text, text) from public, anon, authenticated;
grant execute on function public.aurapuntos_change_owner_password(text, text, text) to service_role;
