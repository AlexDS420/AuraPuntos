-- =====================================================================
-- AuraPuntos — Esquema de base de datos para producción (Supabase Free)
-- =====================================================================
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- En una instalación nueva, ejecutar después los archivos de supabase/migrations/
-- en orden para habilitar el guardado transaccional del servidor.
--
-- Seguridad:
--   - RLS (Row Level Security) habilitado en todas las tablas.
--   - Sin políticas para `anon` ni `authenticated`: solo el backend
--     Node/Express con SUPABASE_SERVICE_ROLE_KEY puede leer o escribir.
-- =====================================================================

-- 1. Negocios (Tenants) y estado versionado en tiempo real
create table if not exists public.aurapuntos_tenants (
  business_id   text primary key,
  business_name text not null,
  business_type text not null default 'Café',
  owner_email   text,
  version       integer not null default 1 check (version >= 1),
  state         jsonb not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists idx_aurapuntos_tenants_owner_email
  on public.aurapuntos_tenants (lower(owner_email));

-- 2. Cuentas de dueños de negocio
create table if not exists public.aurapuntos_owners (
  owner_id      text primary key,
  email         text not null,
  password_hash text,
  auth_provider text not null default 'password'
                check (auth_provider in ('password', 'google')),
  google_sub    text,
  business_id   text not null
                references public.aurapuntos_tenants (business_id)
                on delete cascade,
  owner_name    text not null,
  owner_role    text default 'Dueño',
  created_at    timestamptz not null default now()
);

create unique index if not exists idx_aurapuntos_owners_email_lower
  on public.aurapuntos_owners (lower(email));

create unique index if not exists idx_aurapuntos_owners_google_sub
  on public.aurapuntos_owners (google_sub)
  where google_sub is not null;

create index if not exists idx_aurapuntos_owners_business_id
  on public.aurapuntos_owners (business_id);

-- 3. Índice de membresías de clientes (búsqueda rápida entre negocios)
create table if not exists public.aurapuntos_memberships_index (
  business_id text not null
              references public.aurapuntos_tenants (business_id)
              on delete cascade,
  member_id   text not null,
  card_code   text not null,
  phone       text,
  email       text,
  updated_at  timestamptz not null default now(),
  primary key (business_id, member_id)
);

create index if not exists idx_aurapuntos_memberships_phone
  on public.aurapuntos_memberships_index (phone)
  where phone is not null and phone <> '';

create index if not exists idx_aurapuntos_memberships_email_lower
  on public.aurapuntos_memberships_index (lower(email))
  where email is not null and email <> '';

create index if not exists idx_aurapuntos_memberships_card_code
  on public.aurapuntos_memberships_index (card_code);

-- 4. Solicitudes de contacto desde la landing comercial
create table if not exists public.aurapuntos_landing_inquiries (
  id            uuid primary key default gen_random_uuid(),
  plan_id       text,
  business_name text not null,
  contact_name  text not null,
  email         text not null,
  phone         text,
  message       text,
  created_at    timestamptz not null default now()
);

create index if not exists idx_aurapuntos_inquiries_created_at
  on public.aurapuntos_landing_inquiries (created_at desc);

-- 5. Trigger automático para updated_at
create or replace function public.aurapuntos_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_aurapuntos_tenants_updated_at on public.aurapuntos_tenants;
create trigger trg_aurapuntos_tenants_updated_at
  before update on public.aurapuntos_tenants
  for each row
  execute function public.aurapuntos_set_updated_at();

-- 6. Row Level Security (bloqueo total para acceso público directo)
alter table public.aurapuntos_tenants enable row level security;
alter table public.aurapuntos_owners enable row level security;
alter table public.aurapuntos_memberships_index enable row level security;
alter table public.aurapuntos_landing_inquiries enable row level security;
