import { normalizeRewardLevels } from './src/utils/rewardLevels.ts';
import { issueSession, readSession, readSessions, revokeSession, type OwnerIdentity, type BusinessSession } from './server/sessionStore.ts';
import { readSessionCookie } from './server/sessionCookies.ts';
import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { WebSocket, WebSocketServer } from 'ws';
import {
  expirePlansInSupabase,
  fetchAllOwnersFromSupabase,
  fetchAllTenantsFromSupabase,
  fetchSavedTenantEventFromSupabase,
  fetchTenantFromSupabase,
  getSupabaseAdmin,
  getPendingPlanUpgradeInSupabase,
  insertLandingInquiryInSupabase,
  isSupabaseConfigured,
  requestPlanUpgradeInSupabase,
  saveTenantInSupabase,
  updateOwnerPasswordInSupabase,
  type SupabaseOwnerRow,
  type SupabaseTenantRow,
} from './server/supabaseStore.ts';
import { customerActionAllowed } from './server/customerAccess.ts';
import { checkPlanAction, checkPlanResult, projectPlanNotifications, projectPlanState, summarizeBranchSales } from './server/planPolicy.ts';
import { registerSuperadminRoutes } from './server/admin.ts';
import { BUSINESS_TYPE_PRESETS, INITIAL_STATE } from './src/data/seed.ts';
import type {
  AppNotification,
  BusinessConfig,
  BusinessType,
  LoyaltyState,
} from './src/types/loyalty.ts';
import {
  createIndependentBusinessState,
  findMemberByPhone,
  findBusinessMembership,
  generateCsvContent,
  switchBusinessTypeInState,
  validateRewardInput,
} from './src/utils/loyaltyLogic.ts';
import {
  type RealtimeAction,
  executeRealtimeAction,
} from './src/utils/realtimeLogic.ts';
import {
  DEFAULT_BUSINESS_ID,
  createBusinessSlug,
  isValidBusinessId,
  normalizeOwnerEmail,
  sanitizeBusinessId,
  validateLogoDataUrl,
  validateOwnerLoginInput,
  validateOwnerRegisterInput,
  validateOwnerSetupInput,
} from './src/utils/ownerAuthLogic.ts';
import { isValidHexColor, normalizeAccentColor } from './src/utils/paletteLogic.ts';
import { verifyPassword } from './src/utils/auth.ts';
import { getPlanDetails, isBusinessPlanId, planIncludes, type BusinessPlanId } from './src/utils/plans.ts';
import {
  LANDING_PLANS,
  type LandingPlanId,
  validateLandingInquiryInput,
} from './src/utils/landingLogic.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const RUNTIME_DIR = path.resolve(process.cwd(), '.runtime');
const TENANTS_DIR = path.join(RUNTIME_DIR, 'tenants');
const OWNERS_FILE = path.join(RUNTIME_DIR, 'owners.json');
const LANDING_INQUIRIES_FILE = path.join(RUNTIME_DIR, 'landing-inquiries.json');
const LEGACY_STATE_FILE = path.join(RUNTIME_DIR, 'aurapuntos-state.json');
const LEGACY_OWNER_AUTH_FILE = path.join(RUNTIME_DIR, 'owner-auth.json');
const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 8;

interface StoredOwnerAccount {
  ownerId: string;
  email: string;
  passwordHash?: string;
  authProvider?: 'password' | 'google';
  googleSub?: string;
  businessId: string;
  ownerName: string;
  ownerRole?: string;
  createdAt: string;
}

interface LoginAttemptBucket {
  count: number;
  resetAt: number;
}

interface PersistedEnvelope {
  version: number;
  state: LoyaltyState;
}

interface ClientMeta {
  clientId?: string;
  role?: 'staff' | 'customer';
  memberId?: string;
  businessId: string;
  authToken?: string;
}

function ensureRuntimeDirs(): void {
  if (!fs.existsSync(RUNTIME_DIR)) {
    fs.mkdirSync(RUNTIME_DIR, { recursive: true });
  }
  if (!fs.existsSync(TENANTS_DIR)) {
    fs.mkdirSync(TENANTS_DIR, { recursive: true });
  }
}

function getTenantFilePath(businessId: string): string {
  const safeId = sanitizeBusinessId(businessId);
  const resolved = path.resolve(TENANTS_DIR, `${safeId}.json`);
  if (!resolved.startsWith(TENANTS_DIR + path.sep)) {
    throw new Error('Ruta de negocio no válida.');
  }
  return resolved;
}

function hashOwnerPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyOwnerPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function loadOwnersRegistry(): StoredOwnerAccount[] {
  ensureRuntimeDirs();

  // Migrate legacy single-owner file if present and owners.json does not exist yet
  if (!fs.existsSync(OWNERS_FILE) && fs.existsSync(LEGACY_OWNER_AUTH_FILE)) {
    try {
      const legacy = JSON.parse(fs.readFileSync(LEGACY_OWNER_AUTH_FILE, 'utf-8')) as {
        email?: string;
        passwordHash?: string;
        createdAt?: string;
      };
      if (typeof legacy.passwordHash === 'string' && legacy.passwordHash.includes(':')) {
        const migrated: StoredOwnerAccount[] = [
          {
            ownerId: 'owner-default',
            email: typeof legacy.email === 'string' ? normalizeOwnerEmail(legacy.email) : '',
            passwordHash: legacy.passwordHash,
            businessId: DEFAULT_BUSINESS_ID,
            ownerName: INITIAL_STATE.config.ownerName || 'Dueño',
            ownerRole: 'Dueño',
            createdAt:
              typeof legacy.createdAt === 'string'
                ? legacy.createdAt
                : new Date().toISOString(),
          },
        ];
        saveOwnersRegistry(migrated);
        return migrated;
      }
    } catch {
      // Ignore invalid legacy auth file
    }
  }

  try {
    if (!fs.existsSync(OWNERS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(OWNERS_FILE, 'utf-8')) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredOwnerAccount =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as StoredOwnerAccount).businessId === 'string' &&
        ((typeof (item as StoredOwnerAccount).passwordHash === 'string' &&
          (item as StoredOwnerAccount).passwordHash!.includes(':')) ||
          (item as StoredOwnerAccount).authProvider === 'google'),
    );
  } catch {
    return [];
  }
}

function saveOwnersRegistry(owners: StoredOwnerAccount[]): void {
  ensureRuntimeDirs();
  const tmpFile = `${OWNERS_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(owners), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpFile, OWNERS_FILE);
}

function ownerToRow(owner: StoredOwnerAccount): SupabaseOwnerRow {
  return {
    owner_id: owner.ownerId,
    email: owner.email,
    password_hash: owner.passwordHash ?? null,
    auth_provider: owner.authProvider ?? 'password',
    google_sub: owner.googleSub ?? null,
    business_id: owner.businessId,
    owner_name: owner.ownerName,
    owner_role: owner.ownerRole ?? 'Dueño',
    created_at: owner.createdAt,
  };
}

const SAVE_ERROR = 'No se pudo guardar el cambio. Vuelve a intentarlo.';
const CONFLICT_ERROR = 'Los datos cambiaron mientras guardabas. Vuelve a intentarlo.';

function asyncRoute(handler: (req: express.Request, res: express.Response) => Promise<void>): express.RequestHandler {
  return (req, res, next) => { void handler(req, res).catch(next); };
}

function getEnvOwnerCredentials(): { email: string; password: string } | null {
  const envPassword = process.env.OWNER_PASSWORD ?? '';
  if (!envPassword) return null;
  const envEmail = normalizeOwnerEmail(process.env.OWNER_EMAIL ?? '');
  return { email: envEmail, password: envPassword };
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

interface VerifiedGoogleUser {
  sub: string;
  email: string;
  name: string;
  photoURL?: string;
}

async function verifyGoogleAccessToken(
  accessToken: string,
): Promise<{ ok: true; user: VerifiedGoogleUser } | { ok: false; error: string; status: number }> {
  if (!accessToken || accessToken.length < 20) {
    return { ok: false, status: 401, error: 'Token de Google no válido.' };
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return {
      ok: false,
      status: 503,
      error: 'El acceso con Gmail aún no está configurado en el servidor.',
    };
  }
  try {
    const { data, error } = await supabase.auth.getUser(accessToken);
    if (error || !data.user) {
      return { ok: false, status: 401, error: 'No se pudo obtener tu perfil de Gmail.' };
    }
    const profile = data.user;
    const identity = profile.identities?.find((entry) => entry.provider === 'google');
    const identityData = identity?.identity_data as Record<string, unknown> | undefined;
    const email = typeof profile.email === 'string' ? normalizeOwnerEmail(profile.email) : '';
    const providerEmail = typeof identityData?.email === 'string' ? normalizeOwnerEmail(identityData.email) : '';
    const emailVerified = identityData?.email_verified === true || identityData?.email_verified === 'true';
    const sub = typeof identityData?.sub === 'string' ? identityData.sub : '';
    if (profile.app_metadata.provider !== 'google' || !identity || !sub || !email || email !== providerEmail || !emailVerified || !profile.email_confirmed_at) {
      return { ok: false, status: 401, error: 'Tu cuenta de Gmail debe tener el correo verificado.' };
    }
    const picture = typeof profile.user_metadata.avatar_url === 'string' && profile.user_metadata.avatar_url.startsWith('https://')
      ? profile.user_metadata.avatar_url : undefined;
    return {
      ok: true,
      user: {
        sub,
        email,
        name:
          (typeof profile.user_metadata.full_name === 'string' && profile.user_metadata.full_name.trim()) ||
          (typeof profile.user_metadata.name === 'string' && profile.user_metadata.name.trim()) ||
          email.split('@')[0] ||
          'Usuario',
        photoURL: picture,
      },
    };
  } catch {
    return { ok: false, status: 502, error: 'No se pudo validar tu cuenta con Google.' };
  }
}

async function verifyAdminAccessToken(
  accessToken: string,
): Promise<{ ok: true; user: { sub: string; email: string; name: string } } | { ok: false; error: string; status: number }> {
  if (!accessToken || accessToken.length > 4096) {
    return { ok: false, status: 401, error: 'Sesión de Supabase Auth no válida.' };
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) return { ok: false, status: 503, error: 'Supabase Auth no está configurado en el servidor.' };
  try {
    const { data, error } = await supabase.auth.getUser(accessToken);
    const user = data.user;
    if (error || !user?.id || !user.email || !user.email_confirmed_at) {
      return { ok: false, status: 401, error: 'Confirma tu correo y vuelve a iniciar sesión.' };
    }
    const email = normalizeOwnerEmail(user.email);
    return {
      ok: true,
      user: {
        sub: user.id,
        email,
        name: typeof user.user_metadata.full_name === 'string' && user.user_metadata.full_name.trim()
          ? user.user_metadata.full_name.trim()
          : email.split('@')[0] || 'Superadmin',
      },
    };
  } catch {
    return { ok: false, status: 502, error: 'No se pudo validar la sesión con Supabase Auth.' };
  }
}

const ALLOWED_ACTION_TYPES = new Set<RealtimeAction['type']>([
  'updateConfig',
  'toggleCheckIn',
  'registerMember',
  'updateMember',
  'adjustPoints',
  'deleteMember',
  'awardPoints',
  'reverseTransaction',
  'requestReward',
  'resolveRedemption',
  'addReward',
  'updateReward',
  'toggleRewardActive',
  'deleteReward',
  'createPromo',
  'togglePromoActive',
  'reservePromotion',
  'redeemReservation',
  'addBranch',
  'addRegister',
  'openRegister',
  'closeRegister',
  'setRegisterPassword',
  'toggleBranchOpen',
  'toggleRegisterMode',
  'addStaff',
  'updateStaffPin',
  'removeStaff',
  'applySuggestedRewards',
  'setActiveMember',
  'markNotificationsRead',
]);

const VALID_BUSINESS_TYPES = Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[];

function hydrateTenantState(
  businessId: string,
  raw: Partial<LoyaltyState> | null | undefined,
  plan: BusinessPlanId = 'inicial',
): LoyaltyState {
  const safeId = sanitizeBusinessId(businessId);
  const baseTemplate =
    safeId === DEFAULT_BUSINESS_ID
      ? INITIAL_STATE
      : createIndependentBusinessState({
          businessId: safeId,
          businessName: raw?.config?.name || 'Mi Negocio',
          ownerName: raw?.config?.ownerName || 'Dueño',
          ownerEmail: raw?.config?.ownerEmail || '',
          ownerRole: raw?.config?.ownerRole,
          logoUrl: raw?.config?.logoUrl,
          accentColor: raw?.config?.accentColor,
          businessType: raw?.config?.type ?? 'Café',
          customBusinessType: raw?.config?.customBusinessType,
        });

  if (!raw || !raw.config || !Array.isArray(raw.members)) {
    return {
      ...baseTemplate,
      rewards: normalizeRewardLevels(baseTemplate.rewards),
      config: {
        ...baseTemplate.config,
        businessId: safeId,
        plan,
        accentColor: normalizeAccentColor(baseTemplate.config.accentColor),
      },
      notifications: [],
    };
  }

  return {
    ...baseTemplate,
    ...raw,
    config: {
      ...baseTemplate.config,
      ...raw.config,
      businessId: safeId,
      plan,
      accentColor: normalizeAccentColor(raw.config.accentColor ?? baseTemplate.config.accentColor),
    },
    rewards: normalizeRewardLevels(Array.isArray(raw.rewards) ? raw.rewards : baseTemplate.rewards),
    transactions: Array.isArray(raw.transactions) ? raw.transactions : baseTemplate.transactions,
    redemptions: Array.isArray(raw.redemptions) ? raw.redemptions : baseTemplate.redemptions,
    monthlyHistory: Array.isArray(raw.monthlyHistory)
      ? raw.monthlyHistory
      : baseTemplate.monthlyHistory,
    branches: Array.isArray(raw.branches) ? raw.branches : baseTemplate.branches,
    registers: Array.isArray(raw.registers) ? raw.registers : baseTemplate.registers,
    staffMembers: Array.isArray(raw.staffMembers) ? raw.staffMembers : baseTemplate.staffMembers,
    promotions: Array.isArray(raw.promotions) ? raw.promotions : baseTemplate.promotions,
    promoReservations: Array.isArray(raw.promoReservations)
      ? raw.promoReservations
      : baseTemplate.promoReservations,
    notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
    activeRegisterId: raw.activeRegisterId ?? baseTemplate.activeRegisterId,
  };
}

function isValidAction(value: unknown): value is RealtimeAction {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as { type?: unknown };
  return (
    typeof candidate.type === 'string' &&
    ALLOWED_ACTION_TYPES.has(candidate.type as RealtimeAction['type'])
  );
}

function sanitizeConfigPartial(partial: Partial<BusinessConfig>): Partial<BusinessConfig> {
  const cleaned: Partial<BusinessConfig> = {};
  for (const [key, value] of Object.entries(partial)) {
    if (key === 'type' || key === 'customBusinessType' || key === 'businessId' || key === 'ownerEmail' || key === 'plan') {
      continue;
    }
    if (key === 'logoUrl') {
      if (value === undefined || value === null || value === '') {
        cleaned.logoUrl = undefined;
      } else if (typeof value === 'string') {
        const logoCheck = validateLogoDataUrl(value);
        if (logoCheck.ok) {
          cleaned.logoUrl = logoCheck.value;
        }
      }
      continue;
    }
    if (key === 'shortDescription') {
      if (typeof value === 'string') {
        cleaned.shortDescription = value.trim().slice(0, 160);
      }
      continue;
    }
    if (key === 'accentColor') {
      if (typeof value === 'string' && isValidHexColor(value)) {
        cleaned.accentColor = normalizeAccentColor(value);
      }
      continue;
    }
    (cleaned as Record<string, unknown>)[key] = value;
  }
  return cleaned;
}

async function startServer() {
  const useSupabase = isSupabaseConfigured();
  if (IS_PROD && !useSupabase) {
    throw new Error('Producción requiere la URL y una clave de servidor de Supabase.');
  }
  if (!useSupabase) ensureRuntimeDirs();

  // Migrate legacy single-tenant state file into tenants/default.json if applicable
  const defaultTenantPath = getTenantFilePath(DEFAULT_BUSINESS_ID);
  if (!useSupabase && !fs.existsSync(defaultTenantPath) && fs.existsSync(LEGACY_STATE_FILE)) {
    try {
      const legacyRaw = fs.readFileSync(LEGACY_STATE_FILE, 'utf-8');
      const parsed = JSON.parse(legacyRaw) as Partial<PersistedEnvelope>;
      const migrated: PersistedEnvelope = {
        version:
          typeof parsed.version === 'number' && parsed.version >= 1
            ? Math.floor(parsed.version)
            : 1,
        state: hydrateTenantState(DEFAULT_BUSINESS_ID, parsed.state),
      };
      fs.writeFileSync(defaultTenantPath, JSON.stringify(migrated), 'utf-8');
    } catch {
      // Fallback cleanly to seed
    }
  }

  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const tenantStores = new Map<string, PersistedEnvelope>();
  // Keep subscription dates out of the public and customer dashboard envelopes.
  const ownerTerms = new WeakMap<PersistedEnvelope, { planExpiresAt: string | null; planDurationMonths: number | null }>();
  const persistedTenants = new Set<string>();
  let ownersRegistry: StoredOwnerAccount[] = [];

  const cacheSupabaseTenant = (row: SupabaseTenantRow): PersistedEnvelope => {
    const businessId = sanitizeBusinessId(row.business_id);
    const cached = tenantStores.get(businessId);
    if (persistedTenants.has(businessId) && cached && cached.version > row.version) return cached;
    const envelope = { version: row.version, state: hydrateTenantState(businessId, row.state, row.plan) };
    ownerTerms.set(envelope, { planExpiresAt: row.plan_expires_at, planDurationMonths: row.plan_duration_months });
    persistedTenants.add(businessId);
    tenantStores.set(businessId, envelope);
    return envelope;
  };

  if (useSupabase) {
    try {
      await expirePlansInSupabase();
      const [remoteTenants, remoteOwners] = await Promise.all([
        fetchAllTenantsFromSupabase(),
        fetchAllOwnersFromSupabase(),
      ]);
      for (const row of remoteTenants) cacheSupabaseTenant(row);
      ownersRegistry = remoteOwners.map((row) => ({
        ownerId: row.owner_id,
        email: normalizeOwnerEmail(row.email),
        passwordHash: row.password_hash ?? undefined,
        authProvider: row.auth_provider,
        googleSub: row.google_sub ?? undefined,
        businessId: sanitizeBusinessId(row.business_id),
        ownerName: row.owner_name,
        ownerRole: row.owner_role ?? undefined,
        createdAt: row.created_at,
      }));
      console.log(
        `[AuraPuntos] Persistencia activa: Supabase PostgreSQL (${tenantStores.size} negocios, ${ownersRegistry.length} dueños)`,
      );
    } catch (err) {
      console.error('[AuraPuntos] No se pudo cargar datos iniciales de Supabase:', err);
      throw err;
    }
  } else {
    ownersRegistry = loadOwnersRegistry();
    console.log(
      '[AuraPuntos] Persistencia activa: archivos locales .runtime/ (configura SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY para producción)',
    );
  }
  const loginAttempts = new Map<string, LoginAttemptBucket>();
  const localEvents = new Map<string, { payload?: Record<string, unknown> }>();
  const clientMetaMap = new WeakMap<WebSocket, ClientMeta>();

  const loadTenantStore = (rawBusinessId?: string | null): PersistedEnvelope | null => {
    const businessId = sanitizeBusinessId(rawBusinessId);
    const cached = tenantStores.get(businessId);
    if (cached) return cached;

    const filePath = getTenantFilePath(businessId);
    if (useSupabase || !fs.existsSync(filePath)) {
      if (businessId === DEFAULT_BUSINESS_ID) {
        const envelope: PersistedEnvelope = {
          version: 1,
          state: hydrateTenantState(businessId, useSupabase
            ? createIndependentBusinessState({ businessId, businessName: 'AuraPuntos', ownerName: 'Dueño', ownerEmail: '', businessType: 'Café' })
            : INITIAL_STATE),
        };
        tenantStores.set(businessId, envelope);
        return envelope;
      }
      return null;
    }

    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<PersistedEnvelope>;
      const version =
        typeof parsed.version === 'number' && Number.isFinite(parsed.version) && parsed.version >= 1
          ? Math.floor(parsed.version)
          : 1;
      const envelope: PersistedEnvelope = {
        version,
        state: hydrateTenantState(businessId, parsed.state),
      };
      tenantStores.set(businessId, envelope);
      return envelope;
    } catch {
      if (businessId === DEFAULT_BUSINESS_ID) {
        const envelope: PersistedEnvelope = {
          version: 1,
          state: hydrateTenantState(DEFAULT_BUSINESS_ID, INITIAL_STATE),
        };
        tenantStores.set(businessId, envelope);
        return envelope;
      }
      return null;
    }
  };

  const refreshTenantStore = async (businessId: string): Promise<PersistedEnvelope | null> => {
    if (!useSupabase) return loadTenantStore(businessId);
    let row = await fetchTenantFromSupabase(businessId);
    if (row?.plan_expires_at && Date.parse(row.plan_expires_at) <= Date.now()) {
      await expirePlansInSupabase(businessId);
      row = await fetchTenantFromSupabase(businessId);
      if (row?.plan_expires_at && Date.parse(row.plan_expires_at) <= Date.now()) {
        throw new Error('No se pudo comprobar el vencimiento del plan.');
      }
    }
    if (row) return cacheSupabaseTenant(row);
    persistedTenants.delete(businessId);
    tenantStores.delete(businessId);
    return businessId === DEFAULT_BUSINESS_ID ? loadTenantStore(businessId) : null;
  };

  const saveTenantStore = async (
    businessId: string,
    envelope: PersistedEnvelope,
    options: { owner?: StoredOwnerAccount; eventId?: string; eventPayload?: Record<string, unknown> } = {},
  ) => {
    const safeId = sanitizeBusinessId(businessId);
    if (useSupabase) {
      const result = await saveTenantInSupabase(safeId, envelope.version, envelope.state, {
        expectedVersion: persistedTenants.has(safeId) ? envelope.version - 1 : null,
        expectedPlan: envelope.state.config.plan ?? 'inicial',
        owner: options.owner ? ownerToRow(options.owner) : undefined,
        eventId: options.eventId,
        eventPayload: options.eventPayload,
      });
      if (result.status !== 'saved') {
        await refreshTenantStore(safeId);
        return result;
      }
      persistedTenants.add(safeId);
    } else {
      const filePath = getTenantFilePath(safeId);
      const tmpFile = `${filePath}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(envelope), { encoding: 'utf-8', mode: 0o600 });
      fs.renameSync(tmpFile, filePath);
      if (options.owner) saveOwnersRegistry([...ownersRegistry, options.owner]);
    }
    if (options.owner) ownersRegistry = [...ownersRegistry, options.owner];
    tenantStores.set(safeId, envelope);
    return { status: 'saved' as const };
  };

  const pendingWrites = new Map<string, Promise<unknown>>();
  const serializeWrite = async <T,>(key: string, write: () => Promise<T>): Promise<T> => {
    const pending = (pendingWrites.get(key) ?? Promise.resolve()).catch(() => undefined).then(write);
    pendingWrites.set(key, pending);
    try {
      return await pending;
    } finally {
      if (pendingWrites.get(key) === pending) pendingWrites.delete(key);
    }
  };

  const generateUniqueBusinessId = (businessName: string): string => {
    const slug = createBusinessSlug(businessName);
    for (let attempt = 0; attempt < 12; attempt++) {
      const suffix = crypto.randomBytes(3).toString('hex');
      const candidate = sanitizeBusinessId(`biz-${slug}-${suffix}`);
      if (
        candidate !== DEFAULT_BUSINESS_ID &&
        !tenantStores.has(candidate) &&
        !fs.existsSync(getTenantFilePath(candidate))
      ) {
        return candidate;
      }
    }
    return sanitizeBusinessId(`biz-${Date.now().toString(36)}`);
  };

  const readBusinessSession = async (token?: string | null) => {
    const session = await readSession(token);
    if (session?.role === 'admin') return undefined;
    if (session?.role === 'owner' && session.ownerId === 'owner-env' && !getEnvOwnerCredentials()) return undefined;
    return session;
  };

  const getValidOwnerSession = async (token?: string | null) => {
    const session = await readBusinessSession(token);
    return session?.role === 'owner' ? session : undefined;
  };

  const getCustomerSession = async (token?: string | null) => {
    const session = await readBusinessSession(token);
    return session?.role === 'customer' ? session : undefined;
  };

  const createOwnerSession = async (res: express.Response, input: OwnerIdentity) => {
    const token = await issueSession(res, { ...input, role: 'owner' });
    return { ...input, token };
  };

  const createCustomerToken = (res: express.Response, businessId: string, memberId: string) =>
    issueSession(res, { role: 'customer', businessId, memberId });

  const getViewer = (session: BusinessSession | undefined, businessId: string) => {
    if (session?.businessId !== businessId) return undefined;
    return session.role === 'owner' ? { role: 'owner' as const }
      : { role: 'customer' as const, memberId: session.memberId };
  };

  const getDefaultOwnerAuthConfig = () => {
    const envCreds = getEnvOwnerCredentials();
    if (envCreds) {
      return {
        configured: true,
        envManaged: true,
        email: envCreds.email,
        requireEmail: Boolean(envCreds.email),
        envPassword: envCreds.password,
        defaultAccount: undefined as StoredOwnerAccount | undefined,
      };
    }
    const defaultAccount = ownersRegistry.find(
      (o) => o.businessId === DEFAULT_BUSINESS_ID,
    );
    if (defaultAccount) {
      return {
        configured: true,
        envManaged: false,
        email: defaultAccount.email,
        requireEmail: Boolean(defaultAccount.email),
        envPassword: undefined as string | undefined,
        defaultAccount,
      };
    }
    if (ownersRegistry.length > 0) {
      return {
        configured: true,
        envManaged: false,
        email: '',
        requireEmail: true,
        envPassword: undefined as string | undefined,
        defaultAccount: undefined as StoredOwnerAccount | undefined,
      };
    }
    return {
      configured: false,
      envManaged: false,
      email: '',
      requireEmail: true,
      envPassword: undefined as string | undefined,
      defaultAccount: undefined as StoredOwnerAccount | undefined,
    };
  };

  const getClientIp = (req: express.Request): string => {
    const fwd = req.headers['x-forwarded-for'];
    if (process.env.RENDER === 'true' && typeof fwd === 'string' && fwd.trim()) {
      return fwd.split(',').at(-1)!.trim();
    }
    return req.socket.remoteAddress || 'unknown';
  };

  const isCustomerBusiness = (businessId: string) => businessId !== DEFAULT_BUSINESS_ID ||
    Boolean(getEnvOwnerCredentials() || ownersRegistry.some((owner) => owner.businessId === DEFAULT_BUSINESS_ID));

  const isRateLimited = (ip: string): boolean => {
    const now = Date.now();
    const bucket = loginAttempts.get(ip);
    if (!bucket) return false;
    if (bucket.resetAt <= now) {
      loginAttempts.delete(ip);
      return false;
    }
    return bucket.count >= MAX_LOGIN_ATTEMPTS;
  };

  const recordFailedLogin = (ip: string): void => {
    const now = Date.now();
    const bucket = loginAttempts.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
      return;
    }
    bucket.count += 1;
  };

  const broadcastToBusiness = async (
    businessId: string,
    payload: {
      type: 'event';
      businessId: string;
      version: number;
      state: LoyaltyState;
      notifications: AppNotification[];
      originClientId?: string;
      eventId?: string;
    },
  ) => {
    const safeId = sanitizeBusinessId(businessId);
    const clients = [...wss.clients].filter(client => clientMetaMap.get(client)?.businessId === safeId);
    if (!clients.length) return;
    let lookup;
    try {
      lookup = await readSessions(clients.map(client => clientMetaMap.get(client)?.authToken));
    } catch {
      for (const client of clients) client.close(1011, 'No se pudo validar la sesión');
      return;
    }
    for (const client of clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const meta = clientMetaMap.get(client);
      if (!meta || meta.businessId !== safeId) continue;
      const session = lookup(meta.authToken);
      const viewer = getViewer(session?.role === 'admin' ? undefined : session, safeId);
      if (meta.authToken && !viewer) {
        client.close(1008, 'Sesión vencida');
        continue;
      }
      client.send(JSON.stringify({
        ...payload,
        state: projectPlanState(payload.state, viewer),
        notifications: projectPlanNotifications(payload.state, payload.notifications, viewer),
      }));
    }
  };

  const applyActionForBusiness = async (
    businessId: string,
    action: RealtimeAction,
    eventId?: string,
    originClientId?: string,
    customerMemberId?: string,
  ) => serializeWrite(sanitizeBusinessId(businessId), async () => {
    const safeId = sanitizeBusinessId(businessId);
    const scopedEventKey = eventId ? `${safeId}:${eventId}` : undefined;
    const [currentStore, previousEvent] = await Promise.all([
      refreshTenantStore(safeId),
      eventId && useSupabase ? fetchSavedTenantEventFromSupabase(safeId, eventId)
        : scopedEventKey ? localEvents.get(scopedEventKey) : undefined,
    ]);
    if (!currentStore) {
      return {
        ok: false,
        notFound: true,
        error: 'Negocio no encontrado.',
        version: 0,
        notifications: [] as AppNotification[],
      };
    }

    if (customerMemberId) {
      const member = currentStore.state.members.find((item) => item.id === customerMemberId);
      if (!member) {
        return { ok: false, sessionInvalid: true, error: 'Tu tarjeta ya no está disponible.', version: currentStore.version, notifications: [] as AppNotification[] };
      }
      if (action.type === 'reservePromotion') {
        action = { ...action, input: { memberId: member.id, memberName: member.name, phone: member.phone } };
      }
    }

    if (previousEvent) {
      return {
        ok: true,
        duplicate: true,
        businessId: safeId,
        version: currentStore.version,
        state: currentStore.state,
        notifications: [] as AppNotification[],
        payload: previousEvent.payload,
      };
    }

    if (action.type === 'openRegister') {
      const { registerId } = action;
      const register = currentStore.state.registers.find((item) => item.id === registerId);
      if (!register || !(await verifyPassword(action.password ?? '', register.passwordHash))) {
        return { ok: false, error: 'Caja o contraseña incorrecta.', version: currentStore.version, notifications: [] as AppNotification[] };
      }
      action = { type: 'openRegister', registerId };
    }
    if (action.type === 'updateMember') {
      const { memberId } = action;
      const member = currentStore.state.members.find((item) => item.id === memberId);
      if (member?.googleAuth) action = { ...action, updates: { ...action.updates, email: member.email } };
    }

    const sanitizedAction: RealtimeAction =
      action.type === 'updateConfig' && action.partial
        ? {
            ...action,
            partial: sanitizeConfigPartial(action.partial),
          }
        : action;

    const rejectPlanAction = (denial: { error: string; requiredPlan?: BusinessPlanId }) => ({
      ok: false, ...denial, businessId: safeId, ...currentStore, notifications: [] as AppNotification[],
    });
    const planDenial = checkPlanAction(currentStore.state, sanitizedAction);
    if (planDenial) return rejectPlanAction(planDenial);

    if (sanitizedAction.type === 'addReward') {
      const reward = sanitizedAction.reward;
      const validation = validateRewardInput({ name: typeof reward?.name === 'string' ? reward.name : '', pointsCost: reward?.pointsCost });
      if (!validation.valid) {
        return { ok: false, error: validation.error, businessId: safeId, ...currentStore, notifications: [] as AppNotification[] };
      }
    }

    let saleRegister: LoyaltyState['registers'][number] | undefined;
    if (sanitizedAction.type === 'awardPoints') {
      const { amount, registerId } = sanitizedAction;
      const activeRegisterId = registerId ?? (getPlanDetails(currentStore.state.config.plan).features.branchMetrics
        ? currentStore.state.activeRegisterId : currentStore.state.registers[0]?.id);
      saleRegister = currentStore.state.registers.find((register) => register.id === activeRegisterId && register.isOpen);
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || !saleRegister) {
        return { ok: false, error: 'Revisa el monto y confirma que la caja esté abierta.', businessId: safeId, ...currentStore, notifications: [] as AppNotification[] };
      }
      if (saleRegister && !getPlanDetails(currentStore.state.config.plan).features.branchMetrics &&
        saleRegister.id !== currentStore.state.registers[0]?.id) {
        return rejectPlanAction({ error: 'Registrar ventas en una caja adicional requiere el plan Multi-sucursal.', requiredPlan: 'multisucursal' });
      }
    }

    const result = executeRealtimeAction(currentStore.state, sanitizedAction);
    if (!result.ok) {
      return {
        ok: false,
        businessId: safeId,
        error: result.error,
        version: currentStore.version,
        state: currentStore.state,
        notifications: [] as AppNotification[],
      };
    }

    const limitDenial = checkPlanResult(currentStore.state, result.nextState);
    if (limitDenial) return rejectPlanAction(limitDenial);
    if (saleRegister) {
      const newSale = result.nextState.transactions[0];
      const { id, branchId } = saleRegister;
      result.nextState.transactions = [{ ...newSale, registerId: id, branchId }, ...result.nextState.transactions.slice(1)];
    }

    const nextStore: PersistedEnvelope = {
      version: currentStore.version + 1,
      state: result.nextState,
    };
    const saved = await saveTenantStore(safeId, nextStore, { eventId, eventPayload: result.payload });
    if (saved.status !== 'saved') {
      const latest = loadTenantStore(safeId) ?? currentStore;
      return {
        ok: saved.status === 'duplicate',
        conflict: saved.status === 'conflict',
        error: saved.status === 'conflict' ? CONFLICT_ERROR : undefined,
        businessId: safeId,
        version: latest.version,
        state: latest.state,
        notifications: [] as AppNotification[],
        payload: saved.status === 'duplicate' ? saved.payload : undefined,
      };
    }
    // Retried registrations need the original member ID to reopen the same card.
    if (scopedEventKey && !useSupabase) {
      localEvents.set(scopedEventKey, { payload: result.payload });
      if (localEvents.size > 600) {
        const oldest = localEvents.keys().next().value;
        if (oldest) localEvents.delete(oldest);
      }
    }

    await broadcastToBusiness(safeId, {
      type: 'event',
      businessId: safeId,
      version: nextStore.version,
      state: nextStore.state,
      notifications: result.notifications,
      originClientId,
      eventId,
    });

    return {
      ok: true,
      businessId: safeId,
      version: nextStore.version,
      state: nextStore.state,
      notifications: result.notifications,
      payload: result.payload,
    };
  });

  // Ensure default tenant exists in cache
  loadTenantStore(DEFAULT_BUSINESS_ID);

  const onPlanChanged = (businessId: string) => serializeWrite(businessId, async () => {
    const store = await refreshTenantStore(businessId);
    if (store) await broadcastToBusiness(businessId, { type: 'event', businessId, ...store, notifications: [] });
  });
  const expirePlans = async () => {
    if (!useSupabase) return;
    const expired = await expirePlansInSupabase();
    for (const businessId of expired) await onPlanChanged(businessId);
  };
  if (useSupabase) {
    // DB-backed checks on startup and tenant reads also cover a sleeping Render instance.
    const timer = setInterval(() => {
      void expirePlans().catch(() => console.warn('[AuraPuntos] No se pudieron actualizar las vigencias.'));
    }, 60_000);
    timer.unref();
    server.once('close', () => clearInterval(timer));
  }
  registerSuperadminRoutes(app, { verifyAdminAccessToken, onPlanChanged, expirePlans });

  const readOwnerTenant = async (req: express.Request, res: express.Response) => {
    const session = await getValidOwnerSession(extractBearerToken(req));
    if (!session) {
      res.status(401).json({ ok: false, error: 'Inicia sesión como dueño para continuar.' });
      return null;
    }
    const store = await refreshTenantStore(session.businessId);
    if (!store) {
      res.status(404).json({ ok: false, error: 'Negocio no encontrado.' });
      return null;
    }
    return { session, store, details: {
      ...getPlanDetails(store.state.config.plan),
      ...(ownerTerms.get(store) ?? { planExpiresAt: null, planDurationMonths: null }),
    } };
  };

  app.get('/api/plan', asyncRoute(async (req, res) => {
    const requested = req.query.businessId;
    if (requested !== undefined && !isValidBusinessId(requested)) {
      res.status(400).json({ ok: false, error: 'Identificador de negocio no válido.' });
      return;
    }
    const businessId = sanitizeBusinessId(typeof requested === 'string' ? requested : undefined);
    const store = await refreshTenantStore(businessId);
    if (!store) {
      res.status(404).json({ ok: false, error: 'Negocio no encontrado.' });
      return;
    }
    res.json({ ok: true, ...getPlanDetails(store.state.config.plan) });
  }));

  app.get('/api/owner/plan', asyncRoute(async (req, res) => {
    const tenant = await readOwnerTenant(req, res);
    if (!tenant) return;
    const pendingRequest = useSupabase ? await getPendingPlanUpgradeInSupabase(tenant.session.businessId) : null;
    res.json({ ok: true, ...tenant.details, pendingRequest });
  }));

  app.post('/api/owner/plan-request', asyncRoute(async (req, res) => {
    const tenant = await readOwnerTenant(req, res);
    if (!tenant) return;
    const requestedPlan: unknown = req.body?.plan;
    if (!isBusinessPlanId(requestedPlan) || planIncludes(tenant.details.plan, requestedPlan)) {
      res.status(400).json({ ok: false, error: 'Elige un plan superior al que tienes ahora.' });
      return;
    }
    if (!useSupabase || tenant.session.ownerId === 'owner-env') {
      res.status(503).json({ ok: false, error: 'Registra un negocio para solicitar un cambio de plan.' });
      return;
    }
    const pendingRequest = await requestPlanUpgradeInSupabase(tenant.session.businessId, tenant.session.ownerId, requestedPlan);
    if (!pendingRequest) {
      res.status(409).json({ ok: false, error: 'El plan ya cambió. Actualiza el panel e inténtalo de nuevo.' });
      return;
    }
    res.json({ ok: true, ...tenant.details, pendingRequest });
  }));

  app.get('/api/owner/export/customers.csv', asyncRoute(async (req, res) => {
    const tenant = await readOwnerTenant(req, res);
    if (!tenant) return;
    if (!tenant.details.features.csv) {
      res.status(403).json({ ok: false, error: 'La exportación CSV requiere el plan Multi-sucursal.', requiredPlan: 'multisucursal' });
      return;
    }
    res.type('text/csv').attachment('clientes-aurapuntos.csv').send(generateCsvContent(tenant.store.state.members));
  }));

  app.get('/api/owner/branch-metrics', asyncRoute(async (req, res) => {
    const tenant = await readOwnerTenant(req, res);
    if (!tenant) return;
    if (!tenant.details.features.branchMetrics) {
      res.status(403).json({ ok: false, error: 'Las métricas por sucursal requieren el plan Multi-sucursal.', requiredPlan: 'multisucursal' });
      return;
    }
    const { branches, transactions } = tenant.store.state;
    res.json({ ok: true, ...summarizeBranchSales(branches, transactions) });
  }));

  app.get('/api/owner/export/branch-metrics.csv', asyncRoute(async (req, res) => {
    const tenant = await readOwnerTenant(req, res);
    if (!tenant) return;
    if (!tenant.details.features.csv) {
      res.status(403).json({ ok: false, error: 'La exportación CSV requiere el plan Multi-sucursal.', requiredPlan: 'multisucursal' });
      return;
    }
    const report = summarizeBranchSales(tenant.store.state.branches, tenant.store.state.transactions);
    const escape = (value: string | number) => {
      const raw = String(value);
      const safe = /^[\s\uFEFF]*[=+\-@]/u.test(raw) ? `'${raw}` : raw;
      return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
    };
    const rows = report.branches.map((branch) => [branch.branchId, branch.name, branch.sales, branch.spend.toFixed(2), branch.points]);
    if (report.unassignedSales > 0) {
      const { sales, spend, points } = report.unassigned;
      rows.push(['', 'Sin sucursal asignada', sales, spend.toFixed(2), points]);
    }
    const csv = [['Sucursal ID', 'Sucursal', 'Ventas', 'Importe (S/)', 'Puntos'], ...rows]
      .map((row) => row.map(escape).join(',')).join('\n');
    res.type('text/csv').attachment('metricas-sucursales-aurapuntos.csv').send(csv);
  }));

  // Owner authentication routes
  app.get('/api/owner/status', asyncRoute(async (req, res) => {
    const cfg = getDefaultOwnerAuthConfig();
    const session = await getValidOwnerSession(extractBearerToken(req));
    if (req.query.businessId !== undefined && !isValidBusinessId(req.query.businessId)) {
      res.status(400).json({ ok: false, error: 'Identificador de negocio no válido.' });
      return;
    }
    const requestedBusinessId = typeof req.query.businessId === 'string' && req.query.businessId.trim()
      ? sanitizeBusinessId(req.query.businessId) : DEFAULT_BUSINESS_ID;

    res.json({
      configured: cfg.configured,
      authenticated: Boolean(session),
      requireEmail: cfg.requireEmail,
      envManaged: cfg.envManaged,
      canRegisterNew: true,
      businessId: session ? session.businessId : requestedBusinessId,
      owner: session
        ? {
            email: session.email,
            name: session.ownerName,
            role: session.ownerRole,
            businessId: session.businessId,
          }
        : undefined,
      emailHint: cfg.email
        ? `${cfg.email.slice(0, 2)}***@${cfg.email.split('@')[1] ?? ''}`
        : undefined,
    });
  }));

  // Register a brand-new independent business + owner account
  app.post('/api/owner/register', asyncRoute((req, res) => serializeWrite('owner-registration', async () => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos. Espera unos minutos antes de volver a intentar.',
      });
      return;
    }

    const body = req.body as {
      businessName?: unknown;
      ownerName?: unknown;
      ownerRole?: unknown;
      email?: unknown;
      password?: unknown;
      confirmPassword?: unknown;
      businessType?: unknown;
      customBusinessType?: unknown;
      accentColor?: unknown;
      logoUrl?: unknown;
      qrBaseUrl?: unknown;
    } | null;

    const check = validateOwnerRegisterInput({
      businessName: typeof body?.businessName === 'string' ? body.businessName : '',
      ownerName: typeof body?.ownerName === 'string' ? body.ownerName : '',
      ownerRole: typeof body?.ownerRole === 'string' ? body.ownerRole : undefined,
      email: typeof body?.email === 'string' ? body.email : '',
      password: typeof body?.password === 'string' ? body.password : '',
      confirmPassword: typeof body?.confirmPassword === 'string' ? body.confirmPassword : '',
      businessType: typeof body?.businessType === 'string' ? body.businessType : '',
      customBusinessType:
        typeof body?.customBusinessType === 'string' ? body.customBusinessType : '',
      accentColor: typeof body?.accentColor === 'string' ? body.accentColor : undefined,
      logoUrl: typeof body?.logoUrl === 'string' ? body.logoUrl : undefined,
      allowedBusinessTypes: VALID_BUSINESS_TYPES,
    });

    if (!check.ok || !check.businessType) {
      res.status(400).json({ ok: false, error: check.error ?? 'Revisa los datos ingresados.' });
      return;
    }

    if (check.logoUrl) {
      res.status(403).json({ ok: false, error: 'Empieza con el plan Inicial. Podrás subir tu logo con el plan Negocio.', requiredPlan: 'negocio' });
      return;
    }

    const envCreds = getEnvOwnerCredentials();
    const emailTaken =
      ownersRegistry.some((o) => o.email === check.email) ||
      Boolean(envCreds?.email && timingSafeStringEqual(check.email, envCreds.email));

    if (emailTaken) {
      res.status(409).json({
        ok: false,
        error: 'Ya existe una cuenta de dueño con ese correo. Inicia sesión o usa otro correo.',
      });
      return;
    }

    const businessId = generateUniqueBusinessId(check.businessName);
    const chosenType = check.businessType as BusinessType;
    const qrBaseUrl =
      typeof body?.qrBaseUrl === 'string' && body.qrBaseUrl.trim()
        ? body.qrBaseUrl.trim()
        : undefined;

    const newBusinessState = createIndependentBusinessState({
      businessId,
      businessName: check.businessName,
      ownerName: check.ownerName,
      ownerEmail: check.email,
      ownerRole: check.ownerRole,
      accentColor: check.accentColor,
      businessType: chosenType,
      customBusinessType: check.customBusinessType,
      qrBaseUrl,
    });

    const newEnvelope: PersistedEnvelope = {
      version: 1,
      state: newBusinessState,
    };
    const newOwner: StoredOwnerAccount = {
      ownerId: `owner-${crypto.randomBytes(6).toString('hex')}`,
      email: check.email,
      passwordHash: hashOwnerPassword(typeof body?.password === 'string' ? body.password : ''),
      businessId,
      ownerName: check.ownerName,
      ownerRole: check.ownerRole,
      createdAt: new Date().toISOString(),
    };
    const saved = await saveTenantStore(businessId, newEnvelope, { owner: newOwner });
    if (saved.status !== 'saved') {
      res.status(409).json({ ok: false, error: CONFLICT_ERROR });
      return;
    }

    const session = await createOwnerSession(res, {
      ownerId: newOwner.ownerId,
      email: newOwner.email,
      ownerName: newOwner.ownerName,
      ownerRole: newOwner.ownerRole,
      businessId,
    });

    res.status(201).json({
      ok: true,
      token: session.token,
      businessId,
      version: newEnvelope.version,
      state: projectPlanState(newEnvelope.state, { role: 'owner' }),
      owner: {
        email: session.email,
        name: session.ownerName,
        role: session.ownerRole,
        businessId,
      },
    });
  })));

  // First-run setup route for default tenant (still preserved for compatibility)
  app.post('/api/owner/setup', asyncRoute((req, res) => serializeWrite('owner-registration', () => serializeWrite(DEFAULT_BUSINESS_ID, async () => {
    const cfg = getDefaultOwnerAuthConfig();
    if (cfg.configured) {
      res.status(409).json({
        ok: false,
        error: 'El negocio principal ya está configurado. Registra un nuevo local o inicia sesión.',
      });
      return;
    }

    const body = req.body as {
      email?: unknown;
      password?: unknown;
      confirmPassword?: unknown;
      businessType?: unknown;
      customBusinessType?: unknown;
    } | null;

    const email = typeof body?.email === 'string' ? body.email : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const confirmPassword = typeof body?.confirmPassword === 'string' ? body.confirmPassword : '';
    const businessType = typeof body?.businessType === 'string' ? body.businessType : '';
    const customBusinessType =
      typeof body?.customBusinessType === 'string' ? body.customBusinessType : '';

    const check = validateOwnerSetupInput({
      email,
      password,
      confirmPassword,
      businessType,
      customBusinessType,
      allowedBusinessTypes: VALID_BUSINESS_TYPES,
    });
    if (!check.ok || !check.businessType) {
      res.status(400).json({ ok: false, error: check.error ?? 'Revisa los datos ingresados.' });
      return;
    }

    const defaultStore = (await refreshTenantStore(DEFAULT_BUSINESS_ID))!;
    const chosenType = check.businessType as BusinessType;
    const adaptedState = switchBusinessTypeInState(defaultStore.state, chosenType);
    const nextState: LoyaltyState = {
      ...adaptedState,
      config: {
        ...adaptedState.config,
        businessId: DEFAULT_BUSINESS_ID,
        ownerEmail: check.email,
        customBusinessType:
          chosenType === 'Otro tipo de negocio' ? check.customBusinessType : undefined,
      },
    };
    const nextEnvelope: PersistedEnvelope = {
      version: defaultStore.version + 1,
      state: nextState,
    };
    const newOwner: StoredOwnerAccount = {
      ownerId: 'owner-default',
      email: check.email,
      passwordHash: hashOwnerPassword(password),
      businessId: DEFAULT_BUSINESS_ID,
      ownerName: nextState.config.ownerName || 'Dueño',
      ownerRole: nextState.config.ownerRole || 'Dueño',
      createdAt: new Date().toISOString(),
    };
    const saved = await saveTenantStore(DEFAULT_BUSINESS_ID, nextEnvelope, { owner: newOwner });
    if (saved.status !== 'saved') {
      res.status(409).json({ ok: false, error: CONFLICT_ERROR });
      return;
    }

    await broadcastToBusiness(DEFAULT_BUSINESS_ID, {
      type: 'event',
      businessId: DEFAULT_BUSINESS_ID,
      version: nextEnvelope.version,
      state: nextEnvelope.state,
      notifications: [],
    });

    const session = await createOwnerSession(res, {
      ownerId: newOwner.ownerId,
      email: newOwner.email,
      ownerName: newOwner.ownerName,
      ownerRole: newOwner.ownerRole,
      businessId: DEFAULT_BUSINESS_ID,
    });
    res.status(201).json({
      ok: true,
      token: session.token,
      businessId: DEFAULT_BUSINESS_ID,
      version: nextEnvelope.version,
      state: projectPlanState(nextEnvelope.state, { role: 'owner' }),
      owner: {
        email: session.email,
        name: session.ownerName,
        role: session.ownerRole,
        businessId: DEFAULT_BUSINESS_ID,
      },
    });
  }))));

  app.post('/api/owner/login', asyncRoute(async (req, res) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos fallidos. Espera unos minutos antes de volver a intentar.',
      });
      return;
    }

    const cfg = getDefaultOwnerAuthConfig();
    if (!cfg.configured && ownersRegistry.length === 0) {
      res.status(400).json({
        ok: false,
        error: 'Primero crea o registra tu cuenta de dueño.',
      });
      return;
    }

    const body = req.body as {
      email?: unknown;
      password?: unknown;
    } | null;

    const email = typeof body?.email === 'string' ? body.email : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    const check = validateOwnerLoginInput({
      email,
      password,
      requireEmail: cfg.requireEmail,
    });
    if (!check.ok) {
      res.status(400).json({ ok: false, error: check.error });
      return;
    }

    // 1. Check registered owner accounts first (by normalized email)
    const matchedStored = check.email
      ? ownersRegistry.find((o) => o.email && timingSafeStringEqual(o.email, check.email))
      : ownersRegistry.length === 1 && !ownersRegistry[0].email
      ? ownersRegistry[0]
      : undefined;

    if (matchedStored) {
      if (!matchedStored.passwordHash) {
        recordFailedLogin(ip);
        res.status(401).json({
          ok: false,
          error: 'Esta cuenta se creó con Gmail. Usa el botón «Ingresar con Gmail».',
        });
        return;
      }
      if (!verifyOwnerPasswordScrypt(password, matchedStored.passwordHash)) {
        recordFailedLogin(ip);
        res.status(401).json({
          ok: false,
          error: 'Correo o contraseña incorrectos.',
        });
        return;
      }

      const tenantStore = await refreshTenantStore(matchedStored.businessId);
      if (!tenantStore) {
        res.status(404).json({
          ok: false,
          error: 'No se encontró la información de este negocio.',
        });
        return;
      }

      loginAttempts.delete(ip);
      const session = await createOwnerSession(res, {
        ownerId: matchedStored.ownerId,
        email: matchedStored.email || check.email,
        ownerName: tenantStore.state.config.ownerName || matchedStored.ownerName || 'Dueño',
        ownerRole: tenantStore.state.config.ownerRole || matchedStored.ownerRole,
        businessId: matchedStored.businessId,
      });

      res.json({
        ok: true,
        token: session.token,
        businessId: session.businessId,
        version: tenantStore.version,
        state: projectPlanState(tenantStore.state, { role: 'owner' }),
        owner: {
          email: session.email,
          name: session.ownerName,
          role: session.ownerRole,
          businessId: session.businessId,
        },
      });
      return;
    }

    // 2. Fallback to env-managed admin account (mapped to DEFAULT_BUSINESS_ID)
    const envCreds = getEnvOwnerCredentials();
    if (envCreds) {
      const emailMatches = envCreds.email
        ? timingSafeStringEqual(check.email, envCreds.email)
        : true;
      const passwordMatches = timingSafeStringEqual(password, envCreds.password);

      if (emailMatches && passwordMatches) {
        const defaultStore = (await refreshTenantStore(DEFAULT_BUSINESS_ID))!;
        loginAttempts.delete(ip);
        const session = await createOwnerSession(res, {
          ownerId: 'owner-env',
          email: envCreds.email || check.email,
          ownerName: defaultStore.state.config.ownerName || 'Dueño',
          ownerRole: defaultStore.state.config.ownerRole || 'Dueño',
          businessId: DEFAULT_BUSINESS_ID,
        });
        res.json({
          ok: true,
          token: session.token,
          businessId: DEFAULT_BUSINESS_ID,
          version: defaultStore.version,
          state: projectPlanState(defaultStore.state, { role: 'owner' }),
          owner: {
            email: session.email,
            name: session.ownerName,
            role: session.ownerRole,
            businessId: DEFAULT_BUSINESS_ID,
          },
        });
        return;
      }
    }

    recordFailedLogin(ip);
    res.status(401).json({
      ok: false,
      error: 'Correo o contraseña incorrectos.',
    });
  }));

  app.post('/api/owner/password', asyncRoute(async (req, res) => {
    const session = await getValidOwnerSession(extractBearerToken(req));
    if (!session) {
      res.status(401).json({ ok: false, error: 'Tu sesión venció. Inicia sesión de nuevo.' });
      return;
    }
    if (session.ownerId === 'owner-env') {
      res.status(403).json({ ok: false, error: 'Esta cuenta se administra con credenciales del servidor.' });
      return;
    }
    const body = req.body as { currentPassword?: unknown; newPassword?: unknown } | null;
    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ ok: false, error: 'La nueva contraseña debe tener entre 8 y 128 caracteres.' });
      return;
    }
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({ ok: false, error: 'Demasiados intentos fallidos. Espera unos minutos.' });
      return;
    }

    await serializeWrite(session.businessId, async () => {
      const index = ownersRegistry.findIndex((owner) =>
        owner.ownerId === session.ownerId && owner.businessId === session.businessId,
      );
      if (index < 0) {
        res.status(404).json({ ok: false, error: 'No se encontró la cuenta del negocio.' });
        return;
      }
      const owner = ownersRegistry[index];
      if (owner.passwordHash) {
        if (!currentPassword || !verifyOwnerPasswordScrypt(currentPassword, owner.passwordHash)) {
          recordFailedLogin(ip);
          res.status(401).json({ ok: false, error: 'La contraseña actual es incorrecta.' });
          return;
        }
      } else if (owner.authProvider !== 'google' || currentPassword) {
        res.status(401).json({ ok: false, error: 'Verifica tu contraseña actual para continuar.' });
        return;
      }

      const updated: StoredOwnerAccount = { ...owner, passwordHash: hashOwnerPassword(newPassword), authProvider: 'password' };
      try {
        if (useSupabase) {
          const changed = await updateOwnerPasswordInSupabase(owner.ownerId, owner.businessId, updated.passwordHash!);
          if (!changed) {
            res.status(404).json({ ok: false, error: 'No se encontró la cuenta del negocio.' });
            return;
          }
        } else {
          const nextOwners = ownersRegistry.slice();
          nextOwners[index] = updated;
          saveOwnersRegistry(nextOwners);
        }
        ownersRegistry[index] = updated;
        await revokeSession(extractBearerToken(req)!, true);
        loginAttempts.delete(ip);
        res.json({ ok: true });
      } catch (error) {
        console.error('[AuraPuntos] No se pudo actualizar la contraseña del dueño:', error);
        res.status(503).json({ ok: false, error: 'No se pudo guardar la contraseña. Vuelve a intentarlo.' });
      }
    });
  }));

  app.post('/api/owner/google-login', asyncRoute(async (req, res) => {
    const accessToken = extractBearerToken(req);
    const verified = await verifyGoogleAccessToken(accessToken ?? '');
    if (!verified.ok) {
      res.status(verified.status).json({ ok: false, error: verified.error });
      return;
    }

    const { user } = verified;
    const ownerByEmail = ownersRegistry.find((owner) => owner.email === user.email);
    const matchedStored = ownersRegistry.find((owner) =>
      owner.authProvider === 'google' && owner.googleSub === user.sub,
    ) ?? (ownerByEmail?.authProvider === 'google' && !ownerByEmail.googleSub ? ownerByEmail : undefined);

    if (!matchedStored && (ownerByEmail || getEnvOwnerCredentials()?.email === user.email)) {
      res.status(409).json({ ok: false, error: ownerByEmail?.authProvider === 'google'
        ? 'Ingresa con la cuenta de Google que usaste al registrar tu negocio.'
        : 'Este correo ya está registrado. Ingresa con tu correo y contraseña.' });
      return;
    }

    if (!matchedStored) {
      res.json({
        ok: false,
        needsRegistration: true,
        googleProfile: {
          email: user.email,
          name: user.name,
          photoURL: user.photoURL,
        },
        error: 'Esta cuenta de Gmail aún no tiene un negocio registrado. Complétalo en 3 pasos.',
      });
      return;
    }

    const tenantStore = await refreshTenantStore(matchedStored.businessId);
    if (!tenantStore) {
      res.status(404).json({
        ok: false,
        error: 'No se encontró la información de este negocio.',
      });
      return;
    }

    const session = await createOwnerSession(res, {
      ownerId: matchedStored.ownerId,
      email: matchedStored.email || user.email,
      ownerName: tenantStore.state.config.ownerName || matchedStored.ownerName || user.name,
      ownerRole: tenantStore.state.config.ownerRole || matchedStored.ownerRole,
      businessId: matchedStored.businessId,
    });

    res.json({
      ok: true,
      token: session.token,
      businessId: session.businessId,
      version: tenantStore.version,
      state: projectPlanState(tenantStore.state, { role: 'owner' }),
      owner: {
        email: session.email,
        name: session.ownerName,
        role: session.ownerRole,
        businessId: session.businessId,
      },
    });
  }));

  app.post('/api/owner/google-register', asyncRoute((req, res) => serializeWrite('owner-registration', async () => {
    const accessToken = extractBearerToken(req);
    const verified = await verifyGoogleAccessToken(accessToken ?? '');
    if (!verified.ok) {
      res.status(verified.status).json({ ok: false, error: verified.error });
      return;
    }
    const { user } = verified;

    const existingOwner = ownersRegistry.find(
      (o) =>
        (o.googleSub && timingSafeStringEqual(o.googleSub, user.sub)) ||
        (o.email && timingSafeStringEqual(o.email, user.email)),
    );
    if (existingOwner || getEnvOwnerCredentials()?.email === user.email) {
      res.status(409).json({
        ok: false,
        error: 'Ya existe un negocio registrado con esta cuenta de Gmail. Inicia sesión.',
      });
      return;
    }

    const body = req.body as {
      businessName?: unknown;
      ownerName?: unknown;
      ownerRole?: unknown;
      businessType?: unknown;
      customBusinessType?: unknown;
      accentColor?: unknown;
      logoUrl?: unknown;
      qrBaseUrl?: unknown;
    } | null;

    const check = validateOwnerRegisterInput({
      businessName: typeof body?.businessName === 'string' ? body.businessName : '',
      ownerName:
        typeof body?.ownerName === 'string' && body.ownerName.trim()
          ? body.ownerName
          : user.name,
      ownerRole: typeof body?.ownerRole === 'string' ? body.ownerRole : undefined,
      email: user.email,
      password: '',
      confirmPassword: '',
      businessType: typeof body?.businessType === 'string' ? body.businessType : '',
      customBusinessType:
        typeof body?.customBusinessType === 'string' ? body.customBusinessType : '',
      accentColor: typeof body?.accentColor === 'string' ? body.accentColor : undefined,
      logoUrl: typeof body?.logoUrl === 'string' ? body.logoUrl : undefined,
      googleAuthenticated: true,
      allowedBusinessTypes: VALID_BUSINESS_TYPES,
    });
    if (!check.ok || !check.businessType) {
      res.status(400).json({ ok: false, error: check.error ?? 'Revisa los datos ingresados.' });
      return;
    }

    if (check.logoUrl) {
      res.status(403).json({ ok: false, error: 'Empieza con el plan Inicial. Podrás subir tu logo con el plan Negocio.', requiredPlan: 'negocio' });
      return;
    }

    const qrBaseUrl = typeof body?.qrBaseUrl === 'string' ? body.qrBaseUrl.trim() : '';
    const businessId = generateUniqueBusinessId(check.businessName);
    const chosenType = check.businessType as BusinessType;
    const initialState = createIndependentBusinessState({
      businessId,
      businessName: check.businessName,
      ownerName: check.ownerName,
      ownerEmail: user.email,
      ownerRole: check.ownerRole,
      accentColor: check.accentColor,
      businessType: chosenType,
      customBusinessType:
        chosenType === 'Otro tipo de negocio' ? check.customBusinessType : undefined,
      qrBaseUrl: qrBaseUrl || undefined,
    });

    const newEnvelope: PersistedEnvelope = { version: 1, state: initialState };
    const newOwner: StoredOwnerAccount = {
      ownerId: `owner-${crypto.randomBytes(6).toString('hex')}`,
      email: user.email,
      authProvider: 'google',
      googleSub: user.sub,
      businessId,
      ownerName: check.ownerName,
      ownerRole: check.ownerRole,
      createdAt: new Date().toISOString(),
    };
    const saved = await saveTenantStore(businessId, newEnvelope, { owner: newOwner });
    if (saved.status !== 'saved') {
      res.status(409).json({ ok: false, error: CONFLICT_ERROR });
      return;
    }

    const session = await createOwnerSession(res, {
      ownerId: newOwner.ownerId,
      email: newOwner.email,
      ownerName: newOwner.ownerName,
      ownerRole: newOwner.ownerRole,
      businessId,
    });

    res.status(201).json({
      ok: true,
      token: session.token,
      businessId,
      version: newEnvelope.version,
      state: projectPlanState(newEnvelope.state, { role: 'owner' }),
      owner: {
        email: session.email,
        name: session.ownerName,
        role: session.ownerRole,
        businessId,
      },
    });
  })));

  const customerLoginResponse = async (res: express.Response, businessId: string, store: PersistedEnvelope, member: LoyaltyState['members'][number]) => ({
    ok: true,
    token: await createCustomerToken(res, businessId, member.id),
    memberId: member.id,
    memberName: member.name,
    cardCode: member.code,
    version: store.version,
    state: projectPlanState(store.state, { role: 'customer', memberId: member.id }),
  });

  app.post('/api/customer/login', asyncRoute(async (req, res) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({ ok: false, error: 'Demasiados intentos. Espera unos minutos.' });
      return;
    }
    const { businessId: requested, phone, password } = req.body ?? {};
    if (requested !== undefined && !isValidBusinessId(requested)) {
      res.status(400).json({ ok: false, error: 'Identificador de negocio no válido.' });
      return;
    }
    if (typeof phone !== 'string' || phone.length > 40 || typeof password !== 'string' || password.length > 128) {
      res.status(400).json({ ok: false, error: 'Revisa el celular y la contraseña.' });
      return;
    }
    const businessId = sanitizeBusinessId(typeof requested === 'string' ? requested : undefined);
    const store = await refreshTenantStore(businessId);
    const member = store && findMemberByPhone(store.state.members, phone);
    if (!store || !member || !(await verifyPassword(password, member.passwordHash))) {
      recordFailedLogin(ip);
      res.status(401).json({ ok: false, error: 'Celular o contraseña incorrectos. Si te registraste con Google, entra con Google.' });
      return;
    }
    loginAttempts.delete(ip);
    res.json(await customerLoginResponse(res, businessId, store, member));
  }));

  app.post('/api/customer/password', asyncRoute(async (req, res) => {
    const session = await getCustomerSession(extractBearerToken(req));
    if (!session) {
      res.status(401).json({ ok: false, error: 'Tu sesión venció. Inicia sesión de nuevo.' });
      return;
    }
    const body = req.body as { businessId?: unknown; currentPassword?: unknown; newPasswordHash?: unknown } | null;
    if (body?.businessId !== undefined && !isValidBusinessId(body.businessId)) {
      res.status(400).json({ ok: false, error: 'Identificador de negocio no válido.' });
      return;
    }
    if (body?.businessId !== undefined && body.businessId !== session.businessId) {
      res.status(403).json({ ok: false, error: 'La sesión no corresponde a este negocio.' });
      return;
    }
    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPasswordHash = typeof body?.newPasswordHash === 'string' ? body.newPasswordHash : '';
    if (currentPassword.length > 128 || !/^[a-f0-9]{32}\$[a-f0-9]{64}$/i.test(newPasswordHash)) {
      res.status(400).json({ ok: false, error: 'Los datos de contraseña no son válidos.' });
      return;
    }
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({ ok: false, error: 'Demasiados intentos fallidos. Espera unos minutos.' });
      return;
    }
    await serializeWrite(session.businessId, async () => {
      const store = await refreshTenantStore(session.businessId);
      const member = store?.state.members.find((item) => item.id === session.memberId);
      if (!store || !member) {
        res.status(404).json({ ok: false, error: 'No se encontró tu cuenta de cliente.' });
        return;
      }
      if (member.passwordHash && (!currentPassword || !(await verifyPassword(currentPassword, member.passwordHash)))) {
        recordFailedLogin(ip);
        res.status(401).json({ ok: false, error: 'La contraseña actual es incorrecta.' });
        return;
      }
      const nextStore = {
        version: store.version + 1,
        state: {
          ...store.state,
          members: store.state.members.map((item) => item.id === member.id
            ? { ...item, passwordHash: newPasswordHash }
            : item),
        },
      };
      try {
        const saved = await saveTenantStore(session.businessId, nextStore);
        if (saved.status !== 'saved') {
          res.status(saved.status === 'conflict' ? 409 : 503).json({
            ok: false,
            error: saved.status === 'conflict' ? CONFLICT_ERROR : SAVE_ERROR,
          });
          return;
        }
        await revokeSession(extractBearerToken(req)!, true);
        loginAttempts.delete(ip);
        res.json({ ok: true });
      } catch (error) {
        console.error('[AuraPuntos] No se pudo actualizar la contraseña del cliente:', error);
        res.status(503).json({ ok: false, error: 'No se pudo guardar la contraseña. Vuelve a intentarlo.' });
      }
    });
  }));

  app.post('/api/customer/google-auth', asyncRoute(async (req, res) => {
    const verified = await verifyGoogleAccessToken(extractBearerToken(req) ?? '');
    if (!verified.ok) {
      res.status(verified.status).json({ ok: false, error: verified.error });
      return;
    }
    const { user } = verified;
    if (req.body?.businessId !== undefined && !isValidBusinessId(req.body.businessId)) {
      res.status(400).json({ ok: false, error: 'Identificador de negocio no válido.' });
      return;
    }
    const businessId = sanitizeBusinessId(typeof req.body?.businessId === 'string' ? req.body.businessId : undefined);
    if (!isCustomerBusiness(businessId)) {
      res.status(404).json({ ok: false, error: 'Negocio no encontrado.' });
      return;
    }
    await serializeWrite(businessId, async () => {
      const store = await refreshTenantStore(businessId);
      if (!store) {
        res.status(404).json({ ok: false, error: 'Negocio no encontrado.' });
        return;
      }
      const existing = store.state.members.find((member) => member.googleAuth && member.googleSub === user.sub)
        ?? store.state.members.find((member) => normalizeOwnerEmail(member.email ?? '') === user.email);
      if (existing) {
        if (!existing.googleAuth || (existing.googleSub && existing.googleSub !== user.sub)) {
          res.status(409).json({ ok: false, error: 'Esta cuenta se registró con celular. Entra con tu celular y contraseña.' });
          return;
        }
        if (existing.googleSub) {
          res.json({ ...await customerLoginResponse(res, businessId, store, existing), isNew: false });
          return;
        }
        const boundMember = { ...existing, googleSub: user.sub };
        const nextStore = {
          version: store.version + 1,
          state: { ...store.state, members: store.state.members.map((member) => member.id === existing.id ? boundMember : member) },
        };
        const saved = await saveTenantStore(businessId, nextStore);
        if (saved.status !== 'saved') {
          res.status(409).json({ ok: false, error: CONFLICT_ERROR });
          return;
        }
        res.json({ ...await customerLoginResponse(res, businessId, nextStore, boundMember), isNew: false });
        return;
      }
      if (!getPlanDetails(store.state.config.plan).features.customerGoogle) {
        res.status(403).json({ ok: false, error: 'El registro de clientes con Google está disponible desde el plan Negocio.', requiredPlan: 'negocio' });
        return;
      }
      const result = executeRealtimeAction(store.state, {
        type: 'registerMember',
        input: { name: user.name, phone: '', email: user.email, avatarUrl: user.photoURL, googleAuth: true, whatsappOptIn: false },
      });
      const member = result.nextState.members.find((item) => item.id === result.payload?.memberId);
      if (!result.ok || !member) {
        res.status(400).json({ ok: false, error: result.error ?? 'No se pudo crear tu cuenta.' });
        return;
      }
      member.googleSub = user.sub;
      const nextStore = { version: store.version + 1, state: result.nextState };
      const saved = await saveTenantStore(businessId, nextStore);
      if (saved.status !== 'saved') {
        res.status(409).json({ ok: false, error: CONFLICT_ERROR });
        return;
      }
      await broadcastToBusiness(businessId, { type: 'event', businessId, ...nextStore, notifications: result.notifications });
      res.status(201).json({ ...await customerLoginResponse(res, businessId, nextStore, member), isNew: true });
    });
  }));

  app.post('/api/customer/memberships', asyncRoute(async (req, res) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos. Espera unos minutos antes de volver a intentar.',
      });
      return;
    }

    const body = req.body as {
      businessId?: unknown;
      memberId?: unknown;
      cardCode?: unknown;
    } | null;

    const rawBusinessId = typeof body?.businessId === 'string' ? body.businessId : DEFAULT_BUSINESS_ID;
    const memberId = typeof body?.memberId === 'string' ? body.memberId.trim() : '';
    const cardCode = typeof body?.cardCode === 'string' ? body.cardCode.trim().toUpperCase() : '';

    if (!memberId || !cardCode || memberId.length > 120 || cardCode.length > 40) {
      res.status(400).json({ ok: false, error: 'Datos de tarjeta no válidos.' });
      return;
    }

    const safeBusinessId = sanitizeBusinessId(rawBusinessId);
    const session = await getCustomerSession(extractBearerToken(req));
    if (session?.businessId !== safeBusinessId || session.memberId !== memberId) {
      res.status(401).json({ ok: false, error: 'Inicia sesión para ver tus membresías.' });
      return;
    }
    const currentStore = loadTenantStore(safeBusinessId);
    if (!currentStore) {
      res.status(404).json({ ok: false, error: 'Negocio no encontrado.' });
      return;
    }

    const sourceMember = currentStore.state.members.find(
      (m) => m.id === memberId && m.code.trim().toUpperCase() === cardCode,
    );
    if (!sourceMember) {
      recordFailedLogin(ip);
      res.status(404).json({ ok: false, error: 'Tarjeta no encontrada en este negocio.' });
      return;
    }

    const memberships = findBusinessMembership({
      sourceBusinessId: safeBusinessId,
      sourceMember,
      tenants: [{ businessId: safeBusinessId, state: currentStore.state }],
    });

    res.json({ ok: true, memberships });
  }));

  app.post('/api/landing/inquiry', async (req, res) => {
    const body = req.body as {
      name?: unknown;
      businessName?: unknown;
      email?: unknown;
      phone?: unknown;
      businessType?: unknown;
      planId?: unknown;
      notes?: unknown;
    } | null;

    const rawBusinessType = typeof body?.businessType === 'string' ? body.businessType : 'Café';
    const businessType: BusinessType = VALID_BUSINESS_TYPES.includes(
      rawBusinessType as BusinessType,
    )
      ? (rawBusinessType as BusinessType)
      : 'Otro tipo de negocio';

    const rawPlan = typeof body?.planId === 'string' ? body.planId : 'negocio';
    const planId: LandingPlanId = LANDING_PLANS.some((p) => p.id === rawPlan)
      ? (rawPlan as LandingPlanId)
      : 'negocio';

    const check = validateLandingInquiryInput({
      name: typeof body?.name === 'string' ? body.name : '',
      businessName: typeof body?.businessName === 'string' ? body.businessName : '',
      email: typeof body?.email === 'string' ? body.email : '',
      phone: typeof body?.phone === 'string' ? body.phone : '',
      businessType,
      planId,
      notes: typeof body?.notes === 'string' ? body.notes : undefined,
    });

    if (!check.ok || !check.cleaned) {
      res.status(400).json({ ok: false, error: check.error ?? 'Revisa los datos ingresados.' });
      return;
    }

    const inquiryRecord = {
      inquiryId: crypto.randomUUID(),
      ...check.cleaned,
      createdAt: new Date().toISOString(),
    };

    try {
      if (useSupabase) {
        await insertLandingInquiryInSupabase({
          id: inquiryRecord.inquiryId,
          plan_id: check.cleaned.planId ?? null,
          business_name: check.cleaned.businessName,
          contact_name: check.cleaned.name,
          email: check.cleaned.email,
          phone: check.cleaned.phone ?? null,
          message: check.cleaned.notes ?? null,
        });
      } else {
        ensureRuntimeDirs();
        let existing: unknown[] = [];
        if (fs.existsSync(LANDING_INQUIRIES_FILE)) {
          try {
            const parsed = JSON.parse(fs.readFileSync(LANDING_INQUIRIES_FILE, 'utf-8'));
            if (Array.isArray(parsed)) existing = parsed;
          } catch {
            existing = [];
          }
        }
        const nextList = [...existing.slice(-199), inquiryRecord];
        const tmpFile = `${LANDING_INQUIRIES_FILE}.tmp`;
        fs.writeFileSync(tmpFile, JSON.stringify(nextList), { encoding: 'utf-8', mode: 0o600 });
        fs.renameSync(tmpFile, LANDING_INQUIRIES_FILE);
      }
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudo guardar tu solicitud. Intenta nuevamente.' });
      return;
    }

    res.status(201).json({
      ok: true,
      inquiryId: inquiryRecord.inquiryId,
      message: 'Recibimos tu consulta. Te responderemos al correo o WhatsApp que indicaste.',
    });
  });

  app.post('/api/session/resume', asyncRoute(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { role, businessId, cardCode } = req.body ?? {};
    if ((role !== 'owner' && role !== 'customer') || !isValidBusinessId(businessId)) {
      res.status(400).json({ error: 'Solicitud de sesión inválida.' });
      return;
    }
    const token = readSessionCookie(req, role + '_' + businessId);
    const viewer = getViewer(await readBusinessSession(token), businessId);
    if (!token || !viewer || viewer.role !== role) {
      res.json({ token: null });
      return;
    }
    const store = await refreshTenantStore(businessId);
    if (!store || (viewer.role === 'customer' &&
      !store.state.members.some(member => member.id === viewer.memberId && member.code.trim().toUpperCase() === cardCode))) {
      res.json({ token: null });
      return;
    }
    res.json({ token, state: projectPlanState(store.state, viewer) });
  }));

  app.post('/api/owner/logout', asyncRoute(async (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      await revokeSession(token);
    }
    res.json({ ok: true });
  }));

  // REST API routes (multi-tenant scoped)
  app.get('/api/auth/config', (_req, res) => {
    const url = process.env.SUPABASE_URL?.trim();
    const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.SUPABASE_ANON_KEY?.trim();
    if (!IS_PROD && !url && !publishableKey) {
      res.json({ googleEnabled: false });
      return;
    }
    const isPublishable = Boolean(publishableKey?.startsWith('sb_publishable_'));
    const isLegacyAnonKey = (() => {
      if (!publishableKey) return false;
      try {
        const payload = publishableKey.split('.')[1];
        if (!payload) return false;
        const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { role?: unknown };
        return claims.role === 'anon';
      } catch {
        return false;
      }
    })();
    if (!url || !publishableKey || (!isPublishable && !isLegacyAnonKey)) {
      res.status(503).json({ error: 'Supabase Auth no está configurado.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      url,
      publishableKey,
      googleEnabled: process.env.SUPABASE_GOOGLE_AUTH_ENABLED?.trim().toLowerCase() === 'true',
    });
  });

  app.get('/api/health', (_req, res) => {
    const defaultStore = loadTenantStore(DEFAULT_BUSINESS_ID);
    res.json({ ok: true, version: defaultStore?.version ?? 1 });
  });

  app.get('/api/state', asyncRoute(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const token = extractBearerToken(req);
    const session = await readBusinessSession(token);
    if (req.query.businessId !== undefined && !isValidBusinessId(req.query.businessId)) {
      res.status(400).json({ ok: false, error: 'Identificador de negocio no válido.' });
      return;
    }
    const explicitQuery = typeof req.query.businessId === 'string' && req.query.businessId.trim()
      ? sanitizeBusinessId(req.query.businessId) : null;

    if (token && (!session || (explicitQuery && explicitQuery !== session.businessId))) {
      res.status(session ? 403 : 401).json({ ok: false, error: 'Inicia sesión en este negocio.' });
      return;
    }
    const targetBusinessId = explicitQuery ?? session?.businessId ?? DEFAULT_BUSINESS_ID;
    const store = await refreshTenantStore(targetBusinessId);
    if (!store) {
      res.status(404).json({ ok: false, error: 'Negocio no encontrado.' });
      return;
    }

    res.json({
      businessId: targetBusinessId,
      version: store.version,
      state: projectPlanState(store.state, getViewer(session, targetBusinessId)),
    });
  }));

  app.post('/api/action', asyncRoute(async (req, res) => {
    const body = req.body as { businessId?: unknown; action?: unknown; eventId?: unknown; originClientId?: unknown } | null;
    if (!body || !isValidAction(body.action)) {
      res.status(400).json({ ok: false, error: 'Acción no válida.' });
      return;
    }
    if (body.businessId !== undefined && !isValidBusinessId(body.businessId)) {
      res.status(400).json({ ok: false, error: 'Identificador de negocio no válido.' });
      return;
    }

    const token = extractBearerToken(req);
    const session = await readBusinessSession(token);
    const owner = session?.role === 'owner' ? session : undefined;
    const customer = session?.role === 'customer' ? session : undefined;
    const requested = typeof body.businessId === 'string' && body.businessId.trim()
      ? sanitizeBusinessId(body.businessId) : undefined;
    if (token && !session) {
      res.status(401).json({ ok: false, error: 'Tu sesión venció. Inicia sesión de nuevo.' });
      return;
    }
    if (requested && session && requested !== session.businessId) {
      res.status(403).json({ ok: false, error: 'Tu cuenta pertenece a otro negocio.' });
      return;
    }

    const businessId = session?.businessId ?? requested ?? DEFAULT_BUSINESS_ID;
    let action = body.action;
    if (!owner && !customerActionAllowed(action, customer?.memberId)) {
      res.status(401).json({ ok: false, error: 'Inicia sesión para realizar esta acción.' });
      return;
    }
    if (!owner && !isCustomerBusiness(businessId)) {
      res.status(404).json({ ok: false, error: 'Negocio no encontrado.' });
      return;
    }

    if (action.type === 'registerMember') {
      if (!action.input || (!owner && !/^[a-f0-9]{32}\$[a-f0-9]{64}$/i.test(action.input.passwordHash ?? ''))) {
        res.status(400).json({ ok: false, error: 'Crea una contraseña para tu tarjeta.' });
        return;
      }
      action = { ...action, input: { ...action.input, googleAuth: false } };
    }

    const rawEvent = typeof body.eventId === 'string' && body.eventId.length <= 120 ? body.eventId : undefined;
    const principal = owner?.ownerId ?? customer?.memberId ?? (action.type === 'registerMember' ? action.input.passwordHash : 'guest');
    const eventId = rawEvent ? crypto.createHash('sha256').update(JSON.stringify([principal, action.type, rawEvent])).digest('hex') : undefined;
    const originClientId = typeof body.originClientId === 'string' && body.originClientId.length <= 120 ? body.originClientId : undefined;
    const outcome = await applyActionForBusiness(businessId, action, eventId, originClientId, customer?.memberId);
    if ('notFound' in outcome && outcome.notFound || 'sessionInvalid' in outcome && outcome.sessionInvalid) {
      res.status(outcome.notFound ? 404 : 401).json({ ok: false, error: outcome.error });
      return;
    }

    let viewer = getViewer(session, businessId);
    let payload = 'payload' in outcome ? outcome.payload : undefined;
    if (outcome.ok && !owner && action.type === 'registerMember') {
      const member = outcome.state?.members.find((item) => item.id === payload?.memberId);
      if (!member || !member.passwordHash || member.passwordHash !== action.input.passwordHash) {
        res.status(409).json({ ok: false, error: 'Entra con tu celular y contraseña para abrir la tarjeta registrada.' });
        return;
      }
      viewer = { role: 'customer', memberId: member.id };
      payload = { ...payload, token: await createCustomerToken(res, businessId, member.id) };
    }
    res.set('Cache-Control', 'no-store');
    const requiredPlan = 'requiredPlan' in outcome ? outcome.requiredPlan : undefined;
    res.status(outcome.ok ? 200 : requiredPlan ? 403 : ('conflict' in outcome && outcome.conflict) ? 409 : 400).json({
      ...outcome,
      error: !requiredPlan && !owner && !outcome.ok && (action.type === 'registerMember' || action.type === 'updateMember')
        ? 'No se pudieron guardar esos datos. Revisa el celular y el correo. Si ya tienes cuenta, inicia sesión.'
        : outcome.error,
      payload,
      state: outcome.state ? projectPlanState(outcome.state, viewer) : undefined,
      notifications: outcome.state ? projectPlanNotifications(outcome.state, outcome.notifications, viewer) : [],
    });
  }));

  // Clients register their session before receiving snapshots. Writes use the HTTP API.
  wss.on('connection', (ws) => {
    ws.on('error', () => ws.terminate());
    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
          return;
        }
        if (msg.type === 'presence:register') {
          const token = typeof msg.authToken === 'string' ? msg.authToken : undefined;
          const id = sanitizeBusinessId(typeof msg.businessId === 'string' ? msg.businessId : undefined);
          clientMetaMap.set(ws, { businessId: id, authToken: token });
        } else if (msg.type !== 'sync:request') {
          return;
        }
        const meta = clientMetaMap.get(ws);
        if (!meta) return;
        const viewer = getViewer(await readBusinessSession(meta.authToken), meta.businessId);
        if (clientMetaMap.get(ws) !== meta || ws.readyState !== WebSocket.OPEN) return;
        if (meta.authToken && !viewer) {
          ws.close(1008, 'Sesión vencida');
          return;
        }
        const store = await refreshTenantStore(meta.businessId);
        if (clientMetaMap.get(ws) !== meta || ws.readyState !== WebSocket.OPEN) return;
        if (store) {
          ws.send(JSON.stringify({
            type: 'init',
            businessId: meta.businessId,
            version: store.version,
            state: projectPlanState(store.state, viewer),
          }));
        }
      } catch {
        ws.close(1007, 'Mensaje no válido');
      }
    });
  });

  app.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : undefined;
    if (code === '23505') {
      res.status(409).json({ ok: false, error: 'Esta cuenta ya está registrada. Inicia sesión para continuar.' });
      return;
    }
    const invalidBody = error instanceof SyntaxError;
    console.error('[AuraPuntos] Error de solicitud', code ?? (invalidBody ? 'JSON no válido' : 'Operación fallida'));
    res.status(invalidBody ? 400 : 503).json({ ok: false, error: invalidBody ? 'Datos no válidos.' : SAVE_ERROR });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[AuraPuntos] Servidor en tiempo real escuchando en http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[AuraPuntos] Error al iniciar el servidor:', err);
  process.exit(1);
});
