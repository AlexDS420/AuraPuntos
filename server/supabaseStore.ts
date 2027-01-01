import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { LoyaltyState } from '../src/types/loyalty.ts';
import type { BusinessPlanId, PlanUpgradeRequest } from '../src/utils/plans.ts';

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

interface PlanTermRow {
  plan_expires_at: string | null;
  plan_duration_months: number | null;
}

export interface SupabaseTenantRow extends PlanTermRow {
  business_id: string;
  business_name: string;
  business_type: string;
  owner_email: string | null;
  plan: BusinessPlanId;
  version: number;
  state: LoyaltyState;
  updated_at?: string;
}

export interface SupabaseInquiryInput {
  id: string;
  plan_id?: string | null;
  business_name: string;
  contact_name: string;
  email: string;
  phone?: string | null;
  message?: string | null;
}

interface TenantWriteOptions {
  expectedVersion: number | null;
  expectedPlan?: BusinessPlanId;
  owner?: SupabaseOwnerRow;
  eventId?: string;
  eventPayload?: Record<string, unknown>;
}

type TenantWriteResult =
  | { status: 'saved' }
  | { status: 'conflict' }
  | { status: 'duplicate'; payload?: Record<string, unknown> };

const TENANT_COLUMNS = 'business_id, business_name, business_type, owner_email, plan, plan_expires_at, plan_duration_months, version, state, updated_at';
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

export async function expirePlansInSupabase(businessId: string | null = null): Promise<string[]> {
  const { data, error } = await requireSupabaseAdmin().rpc('aurapuntos_expire_plans', { p_business_id: businessId });
  if (error) throw error;
  return data;
}

export function fetchAllTenantsFromSupabase(): Promise<SupabaseTenantRow[]> {
  return fetchAllRowsFromSupabase('aurapuntos_tenants', TENANT_COLUMNS, 'business_id');
}

export function fetchAllOwnersFromSupabase(): Promise<SupabaseOwnerRow[]> {
  return fetchAllRowsFromSupabase('aurapuntos_owners', OWNER_COLUMNS, 'owner_id');
}

export async function updateOwnerPasswordInSupabase(
  ownerId: string,
  businessId: string,
  passwordHash: string,
): Promise<boolean> {
  const { data, error } = await requireSupabaseAdmin().rpc('aurapuntos_change_owner_password', {
    p_owner_id: ownerId,
    p_business_id: businessId,
    p_password_hash: passwordHash,
  });
  if (error) throw error;
  return data === true;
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
  const { data, error } = await requireSupabaseAdmin().rpc('aurapuntos_save_tenant_checked', {
    p_business_id: businessId,
    p_version: version,
    p_state: state,
    p_expected_version: options.expectedVersion,
    p_owner: options.owner ?? null,
    p_event_id: options.eventId ?? null,
    p_event_payload: options.eventPayload ?? null,
    p_expected_plan: options.expectedPlan ?? 'inicial',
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

interface PlanUpgradeRow {
  id: string;
  business_id: string;
  current_plan: BusinessPlanId;
  requested_plan: BusinessPlanId;
  status: 'pending' | 'approved' | 'rejected' | 'superseded';
  created_at: string;
  resolved_at: string | null;
}

const PLAN_REQUEST_COLUMNS = 'id, business_id, current_plan, requested_plan, status, created_at, resolved_at';

function toPlanUpgradeRequest(row: PlanUpgradeRow): PlanUpgradeRequest {
  return {
    id: row.id,
    businessId: row.business_id,
    currentPlan: row.current_plan,
    requestedPlan: row.requested_plan,
    status: row.status,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
  };
}

export async function getPendingPlanUpgradeInSupabase(businessId: string): Promise<PlanUpgradeRequest | null> {
  const { data, error } = await requireSupabaseAdmin()
    .from('aurapuntos_plan_requests')
    .select(PLAN_REQUEST_COLUMNS)
    .eq('business_id', businessId)
    .eq('status', 'pending')
    .maybeSingle();
  if (error) throw error;
  return data ? toPlanUpgradeRequest(data as PlanUpgradeRow) : null;
}

export async function requestPlanUpgradeInSupabase(
  businessId: string,
  ownerId: string,
  requestedPlan: BusinessPlanId,
): Promise<PlanUpgradeRequest | null> {
  const { data, error } = await requireSupabaseAdmin().rpc('aurapuntos_request_plan_upgrade', {
    p_business_id: businessId,
    p_owner_id: ownerId,
    p_requested_plan: requestedPlan,
  });
  if (error) throw error;
  return data ? toPlanUpgradeRequest(data as PlanUpgradeRow) : null;
}

interface AdminBusinessRow extends PlanTermRow {
  business_id: string;
  business_name: string;
  business_type: string;
  owner_email: string | null;
  plan: BusinessPlanId;
  created_at: string;
  updated_at: string;
}

interface PlanHistoryRow extends PlanTermRow {
  id: string;
  business_id: string;
  previous_plan: BusinessPlanId;
  new_plan: BusinessPlanId;
  admin_email: string;
  created_at: string;
}

export async function fetchAdminDashboardFromSupabase() {
  const client = requireSupabaseAdmin();
  const [businesses, requests, history, inquiries] = await Promise.all([
    fetchAllRowsFromSupabase<AdminBusinessRow>(
      'aurapuntos_tenants',
      'business_id, business_name, business_type, owner_email, plan, plan_expires_at, plan_duration_months, created_at, updated_at',
      'business_id',
    ),
    fetchAllRowsFromSupabase<PlanUpgradeRow>('aurapuntos_plan_requests', PLAN_REQUEST_COLUMNS, 'id'),
    client.from('aurapuntos_plan_history').select('id, business_id, previous_plan, new_plan, plan_expires_at, plan_duration_months, admin_email, created_at')
      .order('created_at', { ascending: false }).limit(100),
    client.from('aurapuntos_landing_inquiries').select('id, plan_id, business_name, contact_name, email, phone, message, created_at')
      .order('created_at', { ascending: false }).limit(100),
  ]);
  if (history.error) throw history.error;
  if (inquiries.error) throw inquiries.error;

  return {
    businesses: businesses.map((row) => ({
      businessId: row.business_id,
      businessName: row.business_name,
      businessType: row.business_type,
      ownerEmail: row.owner_email,
      plan: row.plan,
      planExpiresAt: row.plan_expires_at,
      planDurationMonths: row.plan_duration_months,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
    requests: requests.map(toPlanUpgradeRequest).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    history: (history.data as PlanHistoryRow[]).map((row) => ({
      id: row.id,
      businessId: row.business_id,
      previousPlan: row.previous_plan,
      newPlan: row.new_plan,
      planExpiresAt: row.plan_expires_at,
      planDurationMonths: row.plan_duration_months,
      adminEmail: row.admin_email,
      createdAt: row.created_at,
    })),
    inquiries: inquiries.data.map((row) => ({
      id: row.id,
      plan: row.plan_id,
      businessName: row.business_name,
      contactName: row.contact_name,
      email: row.email,
      phone: row.phone,
      message: row.message,
      createdAt: row.created_at,
    })),
  };
}

export async function changeBusinessPlanInSupabase(
  businessId: string,
  plan: BusinessPlanId,
  expectedPlan: BusinessPlanId,
  durationMonths: number | null,
  expectedExpiresAt: string | null,
  admin: { sub: string; email: string },
): Promise<'saved' | 'conflict' | 'not_found'> {
  const { data, error } = await requireSupabaseAdmin().rpc('aurapuntos_set_plan_term', {
    p_duration_months: durationMonths,
    p_expected_expires_at: expectedExpiresAt,
    p_business_id: businessId,
    p_plan: plan,
    p_expected_plan: expectedPlan,
    p_admin_sub: admin.sub,
    p_admin_email: admin.email,
  });
  if (error) throw error;
  if (data?.status === 'saved' || data?.status === 'conflict' || data?.status === 'not_found') {
    return data.status;
  }
  throw new Error('Supabase no confirmó el cambio de plan de AuraPuntos.');
}

export async function rejectPlanRequestInSupabase(requestId: string, adminSub: string): Promise<boolean> {
  const { data, error } = await requireSupabaseAdmin().rpc('aurapuntos_reject_plan_request', {
    p_request_id: requestId,
    p_admin_sub: adminSub,
  });
  if (error) throw error;
  return data === true;
}
