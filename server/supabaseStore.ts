import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { LoyaltyState } from '../src/types/loyalty.ts';

export interface SupabaseOwnerRow {
  owner_id: string;
  email: string;
  password_hash: string | null;
  auth_provider: 'password' | 'google';
  google_sub: string | null;
  business_id: string;
  owner_name: string;
  owner_role: string | null;
  created_at: string;
}

export interface SupabaseTenantRow {
  business_id: string;
  business_name: string;
  business_type: string;
  owner_email: string | null;
  version: number;
  state: LoyaltyState;
  updated_at?: string;
}

export interface SupabaseInquiryInput {
  plan_id?: string | null;
  business_name: string;
  contact_name: string;
  email: string;
  phone?: string | null;
  message?: string | null;
}

function getSupabaseServerKey(): string | null {
  const key =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    '';
  return key || null;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL?.trim() && getSupabaseServerKey());
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  const serverKey = getSupabaseServerKey();
  if (!process.env.SUPABASE_URL?.trim() || !serverKey) return null;
  if (cachedClient) return cachedClient;

  cachedClient = createClient(process.env.SUPABASE_URL!.trim(), serverKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return cachedClient;
}

export async function fetchAllTenantsFromSupabase(): Promise<SupabaseTenantRow[]> {
  const client = getSupabaseAdmin();
  if (!client) return [];

  const { data, error } = await client
    .from('aurapuntos_tenants')
    .select('business_id, business_name, business_type, owner_email, version, state, updated_at');

  if (error) {
    console.error('[AuraPuntos/Supabase] Error cargando negocios:', error.message);
    throw error;
  }
  return (data ?? []) as SupabaseTenantRow[];
}

export async function fetchAllOwnersFromSupabase(): Promise<SupabaseOwnerRow[]> {
  const client = getSupabaseAdmin();
  if (!client) return [];

  const { data, error } = await client
    .from('aurapuntos_owners')
    .select(
      'owner_id, email, password_hash, auth_provider, google_sub, business_id, owner_name, owner_role, created_at',
    );

  if (error) {
    console.error('[AuraPuntos/Supabase] Error cargando dueños:', error.message);
    throw error;
  }
  return (data ?? []) as SupabaseOwnerRow[];
}

export async function upsertTenantInSupabase(
  businessId: string,
  version: number,
  state: LoyaltyState,
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;

  const { error } = await client.from('aurapuntos_tenants').upsert(
    {
      business_id: businessId,
      business_name: state.config.name,
      business_type: state.config.type,
      owner_email: state.config.ownerEmail || null,
      version,
      state,
    },
    { onConflict: 'business_id' },
  );

  if (error) {
    console.error(`[AuraPuntos/Supabase] Error guardando negocio ${businessId}:`, error.message);
    return;
  }

  // Sync compact customer membership index for fast cross-business lookup
  if (Array.isArray(state.members) && state.members.length > 0) {
    const rows = state.members.map((m) => ({
      business_id: businessId,
      member_id: m.id,
      card_code: m.code,
      phone: m.phone?.trim() || null,
      email: m.email?.trim().toLowerCase() || null,
      updated_at: new Date().toISOString(),
    }));
    const { error: idxErr } = await client
      .from('aurapuntos_memberships_index')
      .upsert(rows, { onConflict: 'business_id,member_id' });
    if (idxErr) {
      console.error(
        `[AuraPuntos/Supabase] Error actualizando índice de clientes (${businessId}):`,
        idxErr.message,
      );
    }
  }
}

export async function upsertOwnerInSupabase(owner: SupabaseOwnerRow): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;

  const { error } = await client.from('aurapuntos_owners').upsert(
    {
      owner_id: owner.owner_id,
      email: owner.email.toLowerCase(),
      password_hash: owner.password_hash ?? null,
      auth_provider: owner.auth_provider,
      google_sub: owner.google_sub ?? null,
      business_id: owner.business_id,
      owner_name: owner.owner_name,
      owner_role: owner.owner_role ?? 'Dueño',
      created_at: owner.created_at,
    },
    { onConflict: 'owner_id' },
  );

  if (error) {
    console.error(`[AuraPuntos/Supabase] Error guardando dueño ${owner.email}:`, error.message);
  }
}

export async function insertLandingInquiryInSupabase(
  inquiry: SupabaseInquiryInput,
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;

  const { error } = await client
    .from('aurapuntos_landing_inquiries')
    .insert(inquiry);

  if (error) {
    console.error('[AuraPuntos/Supabase] Error guardando solicitud comercial:', error.message);
  }
}
