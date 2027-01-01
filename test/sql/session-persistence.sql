-- Execute as one transaction. No live user or password is needed.
begin;
do $$
begin
  if exists (
    select from (values ('anon'), ('authenticated')) as r(name)
    where has_table_privilege(r.name, 'public.aurapuntos_sessions', 'select,insert,update,delete')
       or has_function_privilege(r.name, 'public.aurapuntos_read_sessions(jsonb)', 'execute')
       or has_function_privilege(r.name, 'public.aurapuntos_issue_session(text,text,text,text,jsonb)', 'execute')
       or has_function_privilege(r.name, 'public.aurapuntos_revoke_session(text,boolean)', 'execute')
  ) then raise exception 'unsafe grants'; end if;
end $$;
set local role service_role;
do $$
declare
  tenant text := 'qa-' || gen_random_uuid()::text;
  a text := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  b text := reverse(a);
  c text := substr(a,2) || left(a,1);
  hashes jsonb := jsonb_build_array(a,b,c);
  sessions jsonb;
begin
  perform public.aurapuntos_save_tenant_checked(tenant,1,jsonb_build_object(
    'config',jsonb_build_object('businessId',tenant,'name','Sesiones QA','type','Café'),
    'members',jsonb_build_array(jsonb_build_object('id','member-qa','code','AP-QA'))),
    null,jsonb_build_object('owner_id',tenant,'business_id',tenant,'owner_name','QA','email',tenant || '@example.test',
      'auth_provider','password','created_at',now()),null,null,'inicial');
  perform public.aurapuntos_issue_session(a,'owner',tenant,tenant,null);
  perform public.aurapuntos_issue_session(b,'customer',tenant,'member-qa',null);
  perform public.aurapuntos_issue_session(c,'admin',null,tenant,'{"role":"admin","email":"qa@example.test"}');
  sessions := public.aurapuntos_read_sessions(hashes);
  if sessions->a->>'businessId' is distinct from tenant or sessions->a->>'ownerId' is distinct from tenant
     or sessions->b->>'memberId' is distinct from 'member-qa' or sessions->c->>'role' is distinct from 'admin'
     then raise exception 'restore failed'; end if;
  perform public.aurapuntos_revoke_session(b,false);
  if public.aurapuntos_read_sessions(hashes) is distinct from (sessions - b) then raise exception 'logout failed'; end if;
end $$;
rollback;
