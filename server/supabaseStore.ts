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

interface TenantWriteOptions {
  expectedVersion: number | null;
  owner?: SupabaseOwnerRow;
  eventId?: string;
  eventPayload?: Record<string, unknown>;
}

type TenantWriteResult =
  | { status: 'saved' }
  | { status: 'conflict' }
  | { status: 'duplicate'; payload?: Record<string, unknown> };

const TENANT_COLUMNS = 'business_id, business_name, business_type, owner_email, version, state, updated_at';
const OWNER_COLUMNS = 'owner_id, email, password_hash, auth_provider, google_sub, business_id, owner_name, owner_role, created_at';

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

function requireSupabaseAdmin(): SupabaseClient {
  const client = getSupabaseAdmin();
  if (!client) {
    throw new Error('Falta configurar la conexión de AuraPuntos a Supabase.');
  }
  return client;
}

async function fetchAllRowsFromSupabase<Row>(
  table: string,
  columns: string,
  key: string,
): Promise<Row[]> {
  const client = requireSupabaseAdmin();
  const rows: Row[] = [];
  const pageSize = 100;
  let lastKey: string | undefined;

  while (true) {
    const query = client.from(table).select(columns).order(key).limit(pageSize);
    if (lastKey !== undefined) query.gt(key, lastKey);
    const { data, error } = await query;
    if (error) throw error;
    if (!data.length) return rows;
    rows.push(...(data as unknown as Row[]));
    lastKey = (data[data.length - 1] as unknown as Record<string, string>)[key];
  }
}

export function fetchAllTenantsFromSupabase(): Promise<SupabaseTenantRow[]> {
  return fetchAllRowsFromSupabase('aurapuntos_tenants', TENANT_COLUMNS, 'business_id');
}

export function fetchAllOwnersFromSupabase(): Promise<SupabaseOwnerRow[]> {
  return fetchAllRowsFromSupabase('aurapuntos_owners', OWNER_COLUMNS, 'owner_id');
}

export async function fetchTenantFromSupabase(businessId: string): Promise<SupabaseTenantRow | null> {
  const { data, error } = await requireSupabaseAdmin()
    .from('aurapuntos_tenants')
    .select(TENANT_COLUMNS)
    .eq('business_id', businessId)
    .maybeSingle();
  if (error) throw error;
  return data as SupabaseTenantRow | null;
}

export async function saveTenantInSupabase(
  businessId: string,
  version: number,
  state: LoyaltyState,
  options: TenantWriteOptions,
): Promise<TenantWriteResult> {
  const { data, error } = await requireSupabaseAdmin().rpc('aurapuntos_save_tenant', {
    p_business_id: businessId,
    p_version: version,
    p_state: state,
    p_expected_version: options.expectedVersion,
    p_owner: options.owner ?? null,
    p_event_id: options.eventId ?? null,
    p_event_payload: options.eventPayload ?? null,
  });
  if (error) throw error;

  if (data?.status === 'saved') return { status: 'saved' };
  if (data?.status === 'conflict') return { status: 'conflict' };
  if (data?.status === 'duplicate') {
    return { status: 'duplicate', payload: data.payload ?? undefined };
  }
  throw new Error('Supabase no confirmó la escritura de AuraPuntos.');
}

export async function fetchSavedTenantEventFromSupabase(
  businessId: string,
  eventId: string,
): Promise<{ payload?: Record<string, unknown> } | null> {
  const { data, error } = await requireSupabaseAdmin()
    .from('aurapuntos_tenant_events')
    .select('payload')
    .eq('business_id', businessId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (error) throw error;
  return data ? { payload: data.payload ?? undefined } : null;
}

export async function insertLandingInquiryInSupabase(
  inquiry: SupabaseInquiryInput,
): Promise<void> {
  const { error } = await requireSupabaseAdmin()
    .from('aurapuntos_landing_inquiries')
    .insert(inquiry);

  if (error) throw error;
}
