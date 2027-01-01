begin;

create table public.aurapuntos_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  kind text not null check (kind in ('customer','owner','admin')),
  business_id text,
  subject_id text not null check (length(subject_id) > 0),
  identity_info jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check ((kind = 'admin') = (business_id is null)),
  check (expires_at <= created_at + case when kind = 'admin' then interval '2 hours' else interval '12 hours' end)
);
create index aurapuntos_sessions_expiry on public.aurapuntos_sessions(expires_at);
create index aurapuntos_sessions_subject on public.aurapuntos_sessions(kind, business_id, subject_id);
alter table public.aurapuntos_sessions enable row level security;
revoke all on public.aurapuntos_sessions from public, anon, authenticated, service_role;
grant select, insert, delete on public.aurapuntos_sessions to service_role;

create function public.aurapuntos_issue_session(p_hash text, p_kind text, p_business text, p_subject text, p_info jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.aurapuntos_sessions where expires_at <= now();
  if p_kind = 'admin' then
    perform pg_catalog.pg_advisory_xact_lock(9925081);
    delete from public.aurapuntos_sessions where token_hash in (
      select token_hash from public.aurapuntos_sessions where kind = 'admin'
      order by created_at desc, token_hash offset 11
    );
  end if;
  insert into public.aurapuntos_sessions(token_hash,kind,business_id,subject_id,identity_info,expires_at)
    values (p_hash,p_kind,p_business,p_subject,p_info,
      now() + case when p_kind = 'admin' then interval '2 hours' else interval '12 hours' end);
  return true;
end;
$$;

-- One lookup per WebSocket fan-out. Membership and owner joins enforce business scope
-- and stop returning sessions when the underlying account is removed.
create function public.aurapuntos_read_sessions(p_hashes jsonb)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_object_agg(s.token_hash,
    case
      when s.kind = 'admin' or (s.kind = 'owner' and s.subject_id = 'owner-env') then s.identity_info
      when s.kind = 'customer' then jsonb_build_object('role','customer','businessId',s.business_id,'memberId',s.subject_id)
      else jsonb_build_object('role','owner','businessId',s.business_id,'ownerId',s.subject_id,
        'email',o.email,'ownerName',o.owner_name,'ownerRole',o.owner_role)
    end), '{}'::jsonb)
  from public.aurapuntos_sessions s
  left join public.aurapuntos_owners o on s.kind = 'owner' and o.business_id = s.business_id and o.owner_id = s.subject_id
  left join public.aurapuntos_memberships_index m on s.kind = 'customer' and m.business_id = s.business_id and m.member_id = s.subject_id
  where s.token_hash in (select jsonb_array_elements_text(p_hashes)) and s.expires_at > now()
    and (s.kind = 'admin' or (s.kind = 'owner' and s.subject_id = 'owner-env')
         or o.owner_id is not null or m.member_id is not null);
$$;

create function public.aurapuntos_revoke_session(p_hash text, p_others boolean)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_others then
    delete from public.aurapuntos_sessions s using public.aurapuntos_sessions current_session
    where current_session.token_hash = p_hash and s.token_hash <> p_hash
      and s.business_id = current_session.business_id and s.kind = current_session.kind
      and s.subject_id = current_session.subject_id;
  else
    delete from public.aurapuntos_sessions where token_hash = p_hash;
  end if;
  return true;
end;
$$;
revoke all on function public.aurapuntos_issue_session(text,text,text,text,jsonb),
  public.aurapuntos_read_sessions(jsonb), public.aurapuntos_revoke_session(text,boolean) from public, anon, authenticated;
grant execute on function public.aurapuntos_issue_session(text,text,text,text,jsonb),
  public.aurapuntos_read_sessions(jsonb), public.aurapuntos_revoke_session(text,boolean) to service_role;
notify pgrst, 'reload schema';
commit;
