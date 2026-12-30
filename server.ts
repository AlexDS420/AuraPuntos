import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { WebSocket, WebSocketServer } from 'ws';
import {
  fetchAllOwnersFromSupabase,
  fetchAllTenantsFromSupabase,
  insertLandingInquiryInSupabase,
  isSupabaseConfigured,
  upsertOwnerInSupabase,
  upsertTenantInSupabase,
} from './server/supabaseStore.ts';
import { BUSINESS_TYPE_PRESETS, INITIAL_STATE } from './src/data/seed.ts';
import type {
  AppNotification,
  BusinessConfig,
  BusinessType,
  LoyaltyState,
} from './src/types/loyalty.ts';
import {
  createIndependentBusinessState,
  findCustomerMembershipsAcrossTenants,
  switchBusinessTypeInState,
} from './src/utils/loyaltyLogic.ts';
import {
  type RealtimeAction,
  executeRealtimeAction,
} from './src/utils/realtimeLogic.ts';
import {
  DEFAULT_BUSINESS_ID,
  createBusinessSlug,
  isActionAllowedWithoutOwner,
  normalizeOwnerEmail,
  sanitizeBusinessId,
  validateLogoDataUrl,
  validateOwnerLoginInput,
  validateOwnerRegisterInput,
  validateOwnerSetupInput,
} from './src/utils/ownerAuthLogic.ts';
import { isValidHexColor, normalizeAccentColor } from './src/utils/paletteLogic.ts';
import { verifyPassword } from './src/utils/auth.ts';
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
const OWNER_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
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

interface OwnerSession {
  token: string;
  ownerId: string;
  email: string;
  ownerName: string;
  ownerRole?: string;
  businessId: string;
  createdAt: number;
  expiresAt: number;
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
  if (isSupabaseConfigured()) {
    for (const owner of owners) {
      void upsertOwnerInSupabase({
        owner_id: owner.ownerId,
        email: owner.email,
        password_hash: owner.passwordHash ?? null,
        auth_provider: owner.authProvider ?? 'password',
        google_sub: owner.googleSub ?? null,
        business_id: owner.businessId,
        owner_name: owner.ownerName,
        owner_role: owner.ownerRole ?? 'Dueño',
        created_at: owner.createdAt,
      });
    }
    return;
  }
  ensureRuntimeDirs();
  const tmpFile = `${OWNERS_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(owners), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpFile, OWNERS_FILE);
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

function loadExpectedGoogleClientId(): string | null {
  const fromEnv = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  if (fromEnv) return fromEnv;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
      oAuthClientId?: unknown;
    };
    return typeof raw.oAuthClientId === 'string' && raw.oAuthClientId.trim()
      ? raw.oAuthClientId.trim()
      : null;
  } catch {
    return null;
  }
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
  const expectedClientId = loadExpectedGoogleClientId();
  if (!expectedClientId) {
    return {
      ok: false,
      status: 503,
      error: 'El acceso con Gmail aún no está configurado en el servidor.',
    };
  }
  try {
    const tokenInfoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
    );
    if (!tokenInfoRes.ok) {
      return { ok: false, status: 401, error: 'La autorización de Gmail venció o no es válida.' };
    }
    const tokenInfo = (await tokenInfoRes.json()) as {
      aud?: string;
      azp?: string;
      expires_in?: string | number;
      error?: string;
    };
    const audienceMatches =
      tokenInfo.aud === expectedClientId || tokenInfo.azp === expectedClientId;
    if (!audienceMatches) {
      return { ok: false, status: 401, error: 'La sesión de Google no pertenece a esta aplicación.' };
    }

    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!userRes.ok) {
      return { ok: false, status: 401, error: 'No se pudo obtener tu perfil de Gmail.' };
    }
    const profile = (await userRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean | string;
      name?: string;
      picture?: string;
    };
    const emailVerified =
      profile.email_verified === true || profile.email_verified === 'true';
    const email = typeof profile.email === 'string' ? normalizeOwnerEmail(profile.email) : '';
    if (!profile.sub || !email || !emailVerified) {
      return { ok: false, status: 401, error: 'Tu cuenta de Gmail debe tener el correo verificado.' };
    }
    const picture =
      typeof profile.picture === 'string' && profile.picture.startsWith('https://')
        ? profile.picture
        : undefined;
    return {
      ok: true,
      user: {
        sub: profile.sub,
        email,
        name:
          (typeof profile.name === 'string' && profile.name.trim()) ||
          email.split('@')[0] ||
          'Usuario',
        photoURL: picture,
      },
    };
  } catch {
    return { ok: false, status: 502, error: 'No se pudo validar tu cuenta con Google.' };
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
  'resetDemo',
]);

const VALID_BUSINESS_TYPES = Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[];

function hydrateTenantState(
  businessId: string,
  raw: Partial<LoyaltyState> | null | undefined,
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
      config: {
        ...baseTemplate.config,
        businessId: safeId,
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
      accentColor: normalizeAccentColor(raw.config.accentColor ?? baseTemplate.config.accentColor),
    },
    rewards: Array.isArray(raw.rewards) ? raw.rewards : baseTemplate.rewards,
    transactions: Array.isArray(raw.transactions) ? raw.transactions : baseTemplate.transactions,
    redemptions: Array.isArray(raw.redemptions) ? raw.redemptions : baseTemplate.redemptions,
    monthlyHistory: Array.isArray(raw.monthlyHistory)
      ? raw.monthlyHistory
      : baseTemplate.monthlyHistory,
    branches:
      Array.isArray(raw.branches) && raw.branches.length > 0
        ? raw.branches
        : baseTemplate.branches,
    registers:
      Array.isArray(raw.registers) && raw.registers.length > 0
        ? raw.registers
        : baseTemplate.registers,
    staffMembers:
      Array.isArray(raw.staffMembers) && raw.staffMembers.length > 0
        ? raw.staffMembers
        : baseTemplate.staffMembers,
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
    if (key === 'type' || key === 'customBusinessType' || key === 'businessId') {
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
  ensureRuntimeDirs();

  // Migrate legacy single-tenant state file into tenants/default.json if applicable
  const defaultTenantPath = getTenantFilePath(DEFAULT_BUSINESS_ID);
  if (!fs.existsSync(defaultTenantPath) && fs.existsSync(LEGACY_STATE_FILE)) {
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

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const useSupabase = isSupabaseConfigured();
  const tenantStores = new Map<string, PersistedEnvelope>();
  let ownersRegistry: StoredOwnerAccount[] = [];

  if (useSupabase) {
    try {
      const [remoteTenants, remoteOwners] = await Promise.all([
        fetchAllTenantsFromSupabase(),
        fetchAllOwnersFromSupabase(),
      ]);
      for (const row of remoteTenants) {
        const safeId = sanitizeBusinessId(row.business_id);
        tenantStores.set(safeId, {
          version: Math.max(1, Math.floor(row.version || 1)),
          state: hydrateTenantState(safeId, row.state),
        });
      }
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
  const ownerSessions = new Map<string, OwnerSession>();
  const loginAttempts = new Map<string, LoginAttemptBucket>();
  const processedEventIds: string[] = [];
  const processedEventSet = new Set<string>();
  const clientMetaMap = new WeakMap<WebSocket, ClientMeta>();

  const loadTenantStore = (rawBusinessId?: string | null): PersistedEnvelope | null => {
    const businessId = sanitizeBusinessId(rawBusinessId);
    const cached = tenantStores.get(businessId);
    if (cached) return cached;

    const filePath = getTenantFilePath(businessId);
    if (!fs.existsSync(filePath)) {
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

  const saveTenantStore = (businessId: string, envelope: PersistedEnvelope): void => {
    const safeId = sanitizeBusinessId(businessId);
    tenantStores.set(safeId, envelope);
    if (useSupabase) {
      void upsertTenantInSupabase(safeId, envelope.version, envelope.state);
      return;
    }
    try {
      ensureRuntimeDirs();
      const filePath = getTenantFilePath(safeId);
      const tmpFile = `${filePath}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(envelope), 'utf-8');
      fs.renameSync(tmpFile, filePath);
    } catch (err) {
      console.error(`[AuraPuntos] No se pudo persistir el negocio ${safeId}:`, err);
    }
  };

  const listAllTenantStores = (): Array<{ businessId: string; state: LoyaltyState }> => {
    if (useSupabase) {
      const result: Array<{ businessId: string; state: LoyaltyState }> = [];
      for (const [businessId, store] of tenantStores.entries()) {
        result.push({ businessId, state: store.state });
      }
      return result;
    }
    ensureRuntimeDirs();
    const discoveredIds = new Set<string>([DEFAULT_BUSINESS_ID]);
    try {
      const entries = fs.readdirSync(TENANTS_DIR, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
        const resolved = path.resolve(TENANTS_DIR, entry.name);
        if (!resolved.startsWith(TENANTS_DIR + path.sep)) continue;
        const rawId = entry.name.slice(0, -'.json'.length);
        const safeId = sanitizeBusinessId(rawId);
        if (safeId) discoveredIds.add(safeId);
      }
    } catch {
      // Fallback safely to known in-memory + default tenant stores
    }
    for (const cachedId of tenantStores.keys()) {
      discoveredIds.add(cachedId);
    }

    const result: Array<{ businessId: string; state: LoyaltyState }> = [];
    for (const businessId of discoveredIds) {
      const store = loadTenantStore(businessId);
      if (store) {
        result.push({ businessId, state: store.state });
      }
    }
    return result;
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

  const pruneExpiredSessions = () => {
    const now = Date.now();
    for (const [token, session] of ownerSessions.entries()) {
      if (session.expiresAt <= now) {
        ownerSessions.delete(token);
      }
    }
  };

  const getValidOwnerSession = (token: string | null | undefined): OwnerSession | null => {
    if (!token) return null;
    pruneExpiredSessions();
    const session = ownerSessions.get(token);
    if (!session || session.expiresAt <= Date.now()) {
      if (session) ownerSessions.delete(token);
      return null;
    }
    return session;
  };

  const createOwnerSession = (input: {
    ownerId: string;
    email: string;
    ownerName: string;
    ownerRole?: string;
    businessId: string;
  }): OwnerSession => {
    pruneExpiredSessions();
    const now = Date.now();
    const token = crypto.randomBytes(32).toString('hex');
    const session: OwnerSession = {
      token,
      ownerId: input.ownerId,
      email: input.email,
      ownerName: input.ownerName,
      ownerRole: input.ownerRole,
      businessId: sanitizeBusinessId(input.businessId),
      createdAt: now,
      expiresAt: now + OWNER_SESSION_TTL_MS,
    };
    ownerSessions.set(token, session);
    return session;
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
    if (typeof fwd === 'string' && fwd.trim()) {
      return fwd.split(',')[0].trim();
    }
    return req.socket.remoteAddress || 'unknown';
  };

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

  const rememberEventId = (scopedEventKey: string) => {
    processedEventSet.add(scopedEventKey);
    processedEventIds.push(scopedEventKey);
    if (processedEventIds.length > 600) {
      const oldest = processedEventIds.shift();
      if (oldest) processedEventSet.delete(oldest);
    }
  };

  const broadcastToBusiness = (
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
    const serialized = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const meta = clientMetaMap.get(client);
      if ((meta?.businessId ?? DEFAULT_BUSINESS_ID) === safeId) {
        client.send(serialized);
      }
    }
  };

  const applyActionForBusiness = (
    businessId: string,
    action: RealtimeAction,
    eventId?: string,
    originClientId?: string,
  ) => {
    const safeId = sanitizeBusinessId(businessId);
    const currentStore = loadTenantStore(safeId);
    if (!currentStore) {
      return {
        ok: false,
        notFound: true,
        error: 'Negocio no encontrado.',
        version: 0,
        state: hydrateTenantState(DEFAULT_BUSINESS_ID, INITIAL_STATE),
        notifications: [] as AppNotification[],
      };
    }

    const scopedEventKey = eventId ? `${safeId}:${eventId}` : undefined;
    if (scopedEventKey && processedEventSet.has(scopedEventKey)) {
      return {
        ok: true,
        duplicate: true,
        businessId: safeId,
        version: currentStore.version,
        state: currentStore.state,
        notifications: [] as AppNotification[],
      };
    }

    const sanitizedAction: RealtimeAction =
      action.type === 'updateConfig' && action.partial
        ? {
            ...action,
            partial: sanitizeConfigPartial(action.partial),
          }
        : action;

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

    const nextStore: PersistedEnvelope = {
      version: currentStore.version + 1,
      state: result.nextState,
    };
    if (scopedEventKey) rememberEventId(scopedEventKey);
    saveTenantStore(safeId, nextStore);

    broadcastToBusiness(safeId, {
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
  };

  // Ensure default tenant exists in cache
  loadTenantStore(DEFAULT_BUSINESS_ID);

  // Owner authentication routes
  app.get('/api/owner/status', (req, res) => {
    const cfg = getDefaultOwnerAuthConfig();
    const session = getValidOwnerSession(extractBearerToken(req));
    const requestedBusinessId =
      typeof req.query.businessId === 'string' && req.query.businessId.trim()
        ? sanitizeBusinessId(req.query.businessId)
        : DEFAULT_BUSINESS_ID;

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
  });

  // Register a brand-new independent business + owner account
  app.post('/api/owner/register', (req, res) => {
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
      logoUrl: check.logoUrl,
      accentColor: check.accentColor,
      businessType: chosenType,
      customBusinessType: check.customBusinessType,
      qrBaseUrl,
    });

    const newEnvelope: PersistedEnvelope = {
      version: 1,
      state: newBusinessState,
    };
    saveTenantStore(businessId, newEnvelope);

    const newOwner: StoredOwnerAccount = {
      ownerId: `owner-${crypto.randomBytes(6).toString('hex')}`,
      email: check.email,
      passwordHash: hashOwnerPassword(typeof body?.password === 'string' ? body.password : ''),
      businessId,
      ownerName: check.ownerName,
      ownerRole: check.ownerRole,
      createdAt: new Date().toISOString(),
    };
    ownersRegistry = [...ownersRegistry, newOwner];
    saveOwnersRegistry(ownersRegistry);

    const session = createOwnerSession({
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
      state: newEnvelope.state,
      owner: {
        email: session.email,
        name: session.ownerName,
        role: session.ownerRole,
        businessId,
      },
    });
  });

  // First-run setup route for default tenant (still preserved for compatibility)
  app.post('/api/owner/setup', (req, res) => {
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

    const defaultStore = loadTenantStore(DEFAULT_BUSINESS_ID)!;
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
    saveTenantStore(DEFAULT_BUSINESS_ID, nextEnvelope);

    const newOwner: StoredOwnerAccount = {
      ownerId: 'owner-default',
      email: check.email,
      passwordHash: hashOwnerPassword(password),
      businessId: DEFAULT_BUSINESS_ID,
      ownerName: nextState.config.ownerName || 'Dueño',
      ownerRole: nextState.config.ownerRole || 'Dueño',
      createdAt: new Date().toISOString(),
    };
    ownersRegistry = [...ownersRegistry, newOwner];
    saveOwnersRegistry(ownersRegistry);

    broadcastToBusiness(DEFAULT_BUSINESS_ID, {
      type: 'event',
      businessId: DEFAULT_BUSINESS_ID,
      version: nextEnvelope.version,
      state: nextEnvelope.state,
      notifications: [],
    });

    const session = createOwnerSession({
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
      state: nextEnvelope.state,
      owner: {
        email: session.email,
        name: session.ownerName,
        role: session.ownerRole,
        businessId: DEFAULT_BUSINESS_ID,
      },
    });
  });

  app.post('/api/owner/login', (req, res) => {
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

      const tenantStore = loadTenantStore(matchedStored.businessId);
      if (!tenantStore) {
        res.status(404).json({
          ok: false,
          error: 'No se encontró la información de este negocio.',
        });
        return;
      }

      loginAttempts.delete(ip);
      const session = createOwnerSession({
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
        state: tenantStore.state,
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
        const defaultStore = loadTenantStore(DEFAULT_BUSINESS_ID)!;
        loginAttempts.delete(ip);
        const session = createOwnerSession({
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
          state: defaultStore.state,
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
  });

  app.post('/api/owner/google-login', async (req, res) => {
    const accessToken = extractBearerToken(req);
    const verified = await verifyGoogleAccessToken(accessToken ?? '');
    if (!verified.ok) {
      res.status(verified.status).json({ ok: false, error: verified.error });
      return;
    }

    const { user } = verified;
    const matchedStored = ownersRegistry.find(
      (o) =>
        (o.googleSub && timingSafeStringEqual(o.googleSub, user.sub)) ||
        (o.email && timingSafeStringEqual(o.email, user.email)),
    );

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

    const tenantStore = loadTenantStore(matchedStored.businessId);
    if (!tenantStore) {
      res.status(404).json({
        ok: false,
        error: 'No se encontró la información de este negocio.',
      });
      return;
    }

    const session = createOwnerSession({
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
      state: tenantStore.state,
      owner: {
        email: session.email,
        name: session.ownerName,
        role: session.ownerRole,
        businessId: session.businessId,
      },
    });
  });

  app.post('/api/owner/google-register', async (req, res) => {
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
    if (existingOwner) {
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

    const qrBaseUrl = typeof body?.qrBaseUrl === 'string' ? body.qrBaseUrl.trim() : '';
    const businessId = generateUniqueBusinessId(check.businessName);
    const chosenType = check.businessType as BusinessType;
    const initialState = createIndependentBusinessState({
      businessId,
      businessName: check.businessName,
      ownerName: check.ownerName,
      ownerEmail: user.email,
      ownerRole: check.ownerRole,
      logoUrl: check.logoUrl,
      accentColor: check.accentColor,
      businessType: chosenType,
      customBusinessType:
        chosenType === 'Otro tipo de negocio' ? check.customBusinessType : undefined,
      qrBaseUrl: qrBaseUrl || undefined,
    });

    const newEnvelope: PersistedEnvelope = { version: 1, state: initialState };
    saveTenantStore(businessId, newEnvelope);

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
    ownersRegistry = [...ownersRegistry, newOwner];
    saveOwnersRegistry(ownersRegistry);

    const session = createOwnerSession({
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
      state: newEnvelope.state,
      owner: {
        email: session.email,
        name: session.ownerName,
        role: session.ownerRole,
        businessId,
      },
    });
  });

  app.post('/api/customer/google-auth', async (req, res) => {
    const accessToken = extractBearerToken(req);
    const verified = await verifyGoogleAccessToken(accessToken ?? '');
    if (!verified.ok) {
      res.status(verified.status).json({ ok: false, error: verified.error });
      return;
    }
    const { user } = verified;
    const body = req.body as { businessId?: unknown } | null;
    const businessId = sanitizeBusinessId(
      typeof body?.businessId === 'string' ? body.businessId : DEFAULT_BUSINESS_ID,
    );
    const tenantStore = loadTenantStore(businessId);
    if (!tenantStore) {
      res.status(404).json({ ok: false, error: 'Negocio no encontrado.' });
      return;
    }

    const existingMember = tenantStore.state.members.find(
      (m) => (m.email ?? '').trim().toLowerCase() === user.email,
    );
    if (existingMember) {
      res.json({
        ok: true,
        isNew: false,
        cardCode: existingMember.code,
        memberId: existingMember.id,
        memberName: existingMember.name,
        version: tenantStore.version,
        state: tenantStore.state,
      });
      return;
    }

    const result = executeRealtimeAction(tenantStore.state, {
      type: 'registerMember',
      input: {
        name: user.name,
        phone: '',
        email: user.email,
        avatarUrl: user.photoURL,
        googleAuth: true,
        whatsappOptIn: false,
      },
    });
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error ?? 'No se pudo crear tu cuenta.' });
      return;
    }

    const nextEnvelope: PersistedEnvelope = {
      version: tenantStore.version + 1,
      state: result.nextState,
    };
    saveTenantStore(businessId, nextEnvelope);

    broadcastToBusiness(businessId, {
      type: 'event',
      businessId,
      version: nextEnvelope.version,
      state: nextEnvelope.state,
      notifications: result.notifications,
    });

    res.status(201).json({
      ok: true,
      isNew: true,
      cardCode: String(result.payload?.cardCode ?? ''),
      memberId: String(result.payload?.memberId ?? ''),
      memberName: String(result.payload?.memberName ?? user.name),
      version: nextEnvelope.version,
      state: nextEnvelope.state,
    });
  });

  app.post('/api/customer/memberships', (req, res) => {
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

    const memberships = findCustomerMembershipsAcrossTenants({
      sourceBusinessId: safeBusinessId,
      sourceMember,
      tenants: listAllTenantStores(),
    });

    res.json({ ok: true, memberships });
  });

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
      inquiryId: `inq-${crypto.randomBytes(6).toString('hex')}`,
      ...check.cleaned,
      createdAt: new Date().toISOString(),
    };

    try {
      if (useSupabase) {
        await insertLandingInquiryInSupabase({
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
      message: 'Solicitud recibida. Te contactaremos pronto para activar tu cuenta.',
    });
  });

  app.post('/api/owner/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      ownerSessions.delete(token);
    }
    res.json({ ok: true });
  });

  // REST API routes (multi-tenant scoped)
  app.get('/api/health', (_req, res) => {
    const defaultStore = loadTenantStore(DEFAULT_BUSINESS_ID);
    res.json({ ok: true, version: defaultStore?.version ?? 1 });
  });

  app.get('/api/state', (req, res) => {
    const session = getValidOwnerSession(extractBearerToken(req));
    const explicitQuery =
      typeof req.query.businessId === 'string' && req.query.businessId.trim()
        ? sanitizeBusinessId(req.query.businessId)
        : null;

    const targetBusinessId = explicitQuery ?? session?.businessId ?? DEFAULT_BUSINESS_ID;
    const store = loadTenantStore(targetBusinessId);
    if (!store) {
      res.status(404).json({ ok: false, error: 'Negocio no encontrado.' });
      return;
    }

    res.json({
      businessId: targetBusinessId,
      version: store.version,
      state: store.state,
    });
  });

  app.post('/api/action', async (req, res) => {
    const body = req.body as {
      businessId?: unknown;
      action?: unknown;
      eventId?: unknown;
      originClientId?: unknown;
    } | null;

    if (!body || !isValidAction(body.action)) {
      res.status(400).json({ ok: false, error: 'Acción no válida.' });
      return;
    }

    const requestedBusinessId =
      typeof body.businessId === 'string' && body.businessId.trim()
        ? sanitizeBusinessId(body.businessId)
        : null;

    let targetBusinessId = requestedBusinessId ?? DEFAULT_BUSINESS_ID;

    if (!isActionAllowedWithoutOwner(body.action)) {
      const session = getValidOwnerSession(extractBearerToken(req));
      if (!session) {
        res.status(401).json({
          ok: false,
          error: 'Inicia sesión como dueño para realizar esta acción.',
        });
        return;
      }
      if (requestedBusinessId && requestedBusinessId !== session.businessId) {
        res.status(403).json({
          ok: false,
          error: 'No tienes permiso para modificar otro negocio.',
        });
        return;
      }
      targetBusinessId = session.businessId;
    }

    let actionToApply: RealtimeAction = body.action;

    // Authoritative server-side password check before opening any register
    if (body.action.type === 'openRegister') {
      const openAction = body.action;
      const store = loadTenantStore(targetBusinessId);
      if (!store) {
        res.status(404).json({ ok: false, error: 'Negocio no encontrado.' });
        return;
      }
      const targetReg = store.state.registers.find(
        (r) => r.id === openAction.registerId,
      );
      if (!targetReg) {
        res.status(404).json({ ok: false, error: 'Caja no encontrada.' });
        return;
      }
      if (!targetReg.passwordHash) {
        res.status(400).json({
          ok: false,
          error:
            'Esta caja no tiene contraseña configurada. Crea una contraseña antes de abrirla.',
        });
        return;
      }
      const suppliedPassword =
        typeof openAction.password === 'string' ? openAction.password : '';
      const passwordOk = await verifyPassword(
        suppliedPassword,
        targetReg.passwordHash,
      );
      if (!passwordOk) {
        res.status(403).json({
          ok: false,
          error: 'Contraseña de caja incorrecta.',
        });
        return;
      }
      // Strip plaintext password before persisting/broadcasting
      actionToApply = {
        type: 'openRegister',
        registerId: openAction.registerId,
      };
    }

    const eventId =
      typeof body.eventId === 'string' && body.eventId.length <= 120
        ? body.eventId
        : undefined;
    const originClientId =
      typeof body.originClientId === 'string' && body.originClientId.length <= 120
        ? body.originClientId
        : undefined;

    const outcome = applyActionForBusiness(
      targetBusinessId,
      actionToApply,
      eventId,
      originClientId,
    );
    if ('notFound' in outcome && outcome.notFound) {
      res.status(404).json(outcome);
      return;
    }
    res.status(outcome.ok ? 200 : 400).json(outcome);
  });

  // WebSocket handling (strictly scoped per businessId)
  wss.on('connection', (ws, req) => {
    let initialBusinessId = DEFAULT_BUSINESS_ID;
    try {
      const reqUrl = new URL(req.url || '/ws', 'http://localhost');
      const param = reqUrl.searchParams.get('businessId');
      if (param) {
        initialBusinessId = sanitizeBusinessId(param);
      }
    } catch {
      initialBusinessId = DEFAULT_BUSINESS_ID;
    }

    clientMetaMap.set(ws, { businessId: initialBusinessId });
    const initialStore = loadTenantStore(initialBusinessId);
    if (initialStore) {
      ws.send(
        JSON.stringify({
          type: 'init',
          businessId: initialBusinessId,
          version: initialStore.version,
          state: initialStore.state,
        }),
      );
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          clientId?: string;
          role?: 'staff' | 'customer';
          memberId?: string;
          businessId?: string;
          authToken?: string;
          action?: unknown;
          eventId?: string;
        };

        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
          return;
        }

        if (msg.type === 'presence:register') {
          const prevMeta = clientMetaMap.get(ws);
          const token = typeof msg.authToken === 'string' ? msg.authToken : undefined;
          const session = getValidOwnerSession(token);
          const role = msg.role === 'customer' ? 'customer' : 'staff';
          const requestedBusinessId =
            typeof msg.businessId === 'string' && msg.businessId.trim()
              ? sanitizeBusinessId(msg.businessId)
              : undefined;
          const nextBusinessId =
            role === 'staff' && session
              ? session.businessId
              : requestedBusinessId ?? prevMeta?.businessId ?? DEFAULT_BUSINESS_ID;

          clientMetaMap.set(ws, {
            clientId: typeof msg.clientId === 'string' ? msg.clientId : undefined,
            role,
            memberId: typeof msg.memberId === 'string' ? msg.memberId : undefined,
            businessId: nextBusinessId,
            authToken: token,
          });

          if (!prevMeta || prevMeta.businessId !== nextBusinessId) {
            const targetStore = loadTenantStore(nextBusinessId);
            if (targetStore) {
              ws.send(
                JSON.stringify({
                  type: 'init',
                  businessId: nextBusinessId,
                  version: targetStore.version,
                  state: targetStore.state,
                }),
              );
            }
          }
          return;
        }

        if (msg.type === 'sync:request') {
          const meta = clientMetaMap.get(ws);
          const targetId = meta?.businessId ?? DEFAULT_BUSINESS_ID;
          const targetStore = loadTenantStore(targetId);
          if (targetStore) {
            ws.send(
              JSON.stringify({
                type: 'init',
                businessId: targetId,
                version: targetStore.version,
                state: targetStore.state,
              }),
            );
          }
          return;
        }

        if (msg.type === 'action' && isValidAction(msg.action)) {
          const meta = clientMetaMap.get(ws);
          let targetBusinessId =
            typeof msg.businessId === 'string' && msg.businessId.trim()
              ? sanitizeBusinessId(msg.businessId)
              : meta?.businessId ?? DEFAULT_BUSINESS_ID;
          const eventId =
            typeof msg.eventId === 'string' && msg.eventId.length <= 120
              ? msg.eventId
              : undefined;

          if (!isActionAllowedWithoutOwner(msg.action)) {
            const candidateToken =
              typeof msg.authToken === 'string' ? msg.authToken : meta?.authToken;
            const session = getValidOwnerSession(candidateToken);
            if (!session) {
              ws.send(
                JSON.stringify({
                  type: 'action:ack',
                  eventId,
                  ok: false,
                  error: 'Inicia sesión como dueño para realizar esta acción.',
                  version: loadTenantStore(targetBusinessId)?.version ?? 0,
                }),
              );
              return;
            }
            targetBusinessId = session.businessId;
          }

          const outcome = applyActionForBusiness(
            targetBusinessId,
            msg.action,
            eventId,
            meta?.clientId,
          );
          ws.send(
            JSON.stringify({
              type: 'action:ack',
              eventId,
              businessId: targetBusinessId,
              ok: outcome.ok,
              error: outcome.error,
              version: outcome.version,
              payload: 'payload' in outcome ? outcome.payload : undefined,
            }),
          );
        }
      } catch {
        // Ignorar mensajes malformados
      }
    });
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
