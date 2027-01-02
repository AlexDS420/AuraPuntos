import { highestReached, REWARDS_PER_LEVEL, claimedLevels, publishedRewards, levelProgress, purchasePoints, rewardLevelError } from './rewardLevels.ts';
import type {
  AppEntryMode,
  Branch,
  BusinessConfig,
  BusinessType,
  CustomerBusinessMembership,
  LimitedPromotion,
  LoyaltyState,
  Member,
  PromoReservation,
  RedemptionRequest,
  RegisterStation,
  Reward,
  StaffMember,
  Transaction,
} from '../types/loyalty.ts';
import {
  BUSINESS_TYPE_PRESETS,
  getBusinessTypePreset,
  getStarterRewardsForBusinessType,
} from '../data/seed.ts';
import {
  DEFAULT_BUSINESS_ID,
  sanitizeBusinessId,
  validateAvatarUrl,
} from './ownerAuthLogic.ts';
import { normalizeAccentColor } from './paletteLogic.ts';

export interface NextRewardInfo {
  targetReward: Reward | null;
  progressPercent: number;
  pointsMissing: number;
  isUnlocked: boolean;
  unlockedCount: number;
}

export interface DashboardMetrics {
  totalMembers: number;
  repeatRatePercent: number;
  averageTicket: number;
  approvedRedemptions: number;
  pendingRedemptions: number;
  pointsInCirculation: number;
  checkedInCount: number;
  todaySales: number;
  todayPointsIssued: number;
  todayTransactions: number;
  todayPurchases: number;
  todayCustomers: number;
}

export function parseBusinessIdFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  const raw = params.get('business') ?? params.get('negocio');
  if (!raw || !raw.trim()) return DEFAULT_BUSINESS_ID;
  return sanitizeBusinessId(raw);
}

export function parseAppEntryMode(search: string): AppEntryMode {
  const params = new URLSearchParams(search);
  const card = params.get('card')?.trim();
  if (card && card.length >= 3) {
    return { kind: 'customer', cardCode: card.toUpperCase() };
  }
  const view = params.get('vista')?.trim().toLowerCase();
  if (view === 'landing' || view === 'inicio') {
    return { kind: 'landing' };
  }
  if (view === 'registro' || view === 'register') {
    return { kind: 'register' };
  }
  if (view === 'cliente' || view === 'guest' || params.get('promo')) {
    return { kind: 'guest' };
  }
  if (
    view === 'panel' ||
    view === 'login' ||
    view === 'staff' ||
    Boolean(params.get('business')?.trim() || params.get('negocio')?.trim())
  ) {
    return { kind: 'staff' };
  }
  return { kind: 'landing' };
}

export function findMemberByCardCode(
  members: Member[],
  cardCode: string | undefined,
): Member | undefined {
  const normalized = (cardCode ?? '').trim().toUpperCase();
  if (!normalized) return undefined;
  return members.find((m) => m.code.trim().toUpperCase() === normalized);
}

export function calculatePointsForPurchase(
  amountSpent: number,
  spendPerPoint: number,
  doublePointsActive: boolean,
): number {
  if (!Number.isFinite(amountSpent) || amountSpent <= 0) {
    return 0;
  }
  // Work in céntimos so exact multiples such as 3.30 / 1.10 don't lose a point.
  const cents = Math.round(amountSpent * 100);
  const rateCents = Math.round((spendPerPoint > 0 ? spendPerPoint : 5) * 100);
  if (!Number.isSafeInteger(cents) || !Number.isSafeInteger(rateCents) || rateCents < 1) return 0;
  const points = Math.floor(cents / rateCents) * (doublePointsActive ? 2 : 1);
  return Number.isSafeInteger(points) ? points : 0;
}

export function calculatePurchaseRewards(amount: number, config: BusinessConfig) {
  const blocks = calculatePointsForPurchase(amount, config.spendPerPoint, false);
  const points = blocks * (config.pointsPerBlock ?? 1) * (config.doublePointsActive ? 2 : 1);
  // Existing businesses earned XP equal to points, including during promotions.
  const legacy = config.pointsPerBlock === undefined && config.xpPerBlock === undefined;
  const xp = legacy ? points : blocks * (config.xpPerBlock ?? 1);
  return Number.isSafeInteger(points) && Number.isSafeInteger(xp)
    ? { points, xp } : { points: 0, xp: 0 };
}

export function calculateRewardBudget(
  pointsCost: number,
  spendPerPoint: number,
  reservePercent: number,
  pointsPerBlock = 1,
): { customerSpend: number; reservedBudget: number } {
  const safePoints = Math.max(0, pointsCost);
  const safeRate = Math.max(1, spendPerPoint);
  const safeReserve = Math.min(100, Math.max(0, reservePercent));
  const customerSpend = Math.ceil(safePoints / pointsPerBlock) * Math.round(safeRate * 100) / 100;
  const reservedBudget = Math.round(customerSpend * safeReserve) / 100;
  return { customerSpend, reservedBudget };
}

export function getNextRewardProgress(
  memberPoints: number,
  rewards: Reward[],
): NextRewardInfo {
  const activeRewards = [...rewards]
    .filter((reward) => reward.active)
    .sort((a, b) => a.pointsCost - b.pointsCost);

  if (activeRewards.length === 0) {
    return {
      targetReward: null,
      progressPercent: 0,
      pointsMissing: 0,
      isUnlocked: false,
      unlockedCount: 0,
    };
  }

  const unlockedCount = activeRewards.filter(
    (reward) => memberPoints >= reward.pointsCost,
  ).length;
  const nextLocked = activeRewards.find(
    (reward) => memberPoints < reward.pointsCost,
  );
  const targetReward = nextLocked ?? activeRewards[activeRewards.length - 1];
  const pointsMissing = Math.max(0, targetReward.pointsCost - memberPoints);
  const progressPercent = Math.min(
    100,
    Math.round((Math.max(0, memberPoints) / targetReward.pointsCost) * 100),
  );

  return {
    targetReward,
    progressPercent,
    pointsMissing,
    isUnlocked: memberPoints >= targetReward.pointsCost,
    unlockedCount,
  };
}

function reservedPointsFor(requests: RedemptionRequest[], memberId: string): number {
  return requests.reduce((sum, req) =>
    req.memberId === memberId && req.status === 'pending' ? sum + req.pointsCost : sum, 0);
}

export function canRedeemReward(
  memberPoints: number,
  reward: Reward,
  pendingRequests: RedemptionRequest[],
  memberId: string,
): { allowed: boolean; reason?: string } {
  if (!reward.active) {
    return { allowed: false, reason: 'Este premio no está disponible.' };
  }
  if (!Number.isSafeInteger(reward.pointsCost) || reward.pointsCost < 1) {
    return { allowed: false, reason: 'El costo del premio no es válido.' };
  }
  const reservedPoints = reservedPointsFor(pendingRequests, memberId);

  if (memberPoints < reward.pointsCost) {
    const missing = reward.pointsCost - memberPoints;
    return {
      allowed: false,
      reason: `Te faltan ${missing} punto${missing === 1 ? '' : 's'}.`,
    };
  }
  if (memberPoints - reservedPoints < reward.pointsCost) {
    return {
      allowed: false,
      reason: 'Tienes un canje pendiente que reserva estos puntos.',
    };
  }
  return { allowed: true };
}

// Receipts are stored as UTC instants. Group them by the same local date
// shown by formatDateTime, including at month boundaries.
export function localDay(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

export function parsePurchaseAmount(input: string): number {
  const value = input.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value)) return 0;
  const amount = Number(value.replace(',', '.'));
  return Number.isSafeInteger(Math.round(amount * 100)) ? amount : 0;
}

export function computeDashboardMetrics(
  state: LoyaltyState,
  referenceDayIso = localDay(new Date()),
): DashboardMetrics {
  const totalMembers = state.members.length;
  const returningMembers = state.members.filter((m) => m.visits >= 2).length;
  const repeatRatePercent =
    totalMembers > 0 ? Math.round((returningMembers / totalMembers) * 100) : 0;

  const purchaseTransactions = state.transactions.filter(
    (tx) => tx.type === 'earn' && tx.amountSpent > 0 && !tx.reversedById,
  );
  const revenueCents = purchaseTransactions.reduce(
    (sum, tx) => sum + Math.round(tx.amountSpent * 100),
    0,
  );
  const averageTicket =
    purchaseTransactions.length > 0
      ? Math.round(revenueCents / purchaseTransactions.length) / 100
      : 0;

  const todayTx = state.transactions.filter(
    (tx) => localDay(new Date(tx.createdAt)) === referenceDayIso && !tx.reversedById,
  );
  const purchases = todayTx.filter((tx) => tx.type === 'earn' && tx.amountSpent > 0);
  const todaySales = purchases.reduce((sum, tx) => sum + Math.round(tx.amountSpent * 100), 0) / 100;
  const todayPointsIssued = todayTx
    .filter((tx) => tx.pointsDelta > 0 && tx.type !== 'reversal')
    .reduce((sum, tx) => sum + tx.pointsDelta, 0);

  const approvedRedemptions = state.transactions.filter(
    (tx) => tx.type === 'redeem' && !tx.reversedById,
  ).length;
  const pendingRedemptions = state.redemptions.filter(
    (r) => r.status === 'pending',
  ).length;
  const pointsInCirculation = state.members.reduce(
    (sum, m) => sum + Math.max(0, m.points),
    0,
  );
  const checkedInCount = state.members.filter((m) => m.checkedIn).length;

  return {
    totalMembers,
    repeatRatePercent,
    averageTicket,
    approvedRedemptions,
    pendingRedemptions,
    pointsInCirculation,
    checkedInCount,
    todaySales,
    todayPointsIssued,
    todayTransactions: todayTx.length,
    todayPurchases: purchases.length,
    todayCustomers: new Set(purchases.map(tx => tx.memberId)).size,
  };
}

export function formatCurrency(amount: number, symbol = 'S/'): string {
  const absFormatted = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  const sign = amount < 0 ? '-' : '';
  const prefix = symbol === 'S/' ? 'S/ ' : symbol;
  return `${sign}${prefix}${absFormatted}`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Reciente';
  }
  return date.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
  });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Reciente';
  }
  return date.toLocaleString('es-PE', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function sanitizePhoneForWhatsApp(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

function appendBusinessQuery(url: string, businessId?: string): string {
  if (!businessId || businessId === DEFAULT_BUSINESS_ID) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}business=${encodeURIComponent(businessId)}`;
}

export function buildCardUrl(
  baseUrl: string,
  cardCode: string,
  businessId?: string,
): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  const base = !clean
    ? `?card=${encodeURIComponent(cardCode)}`
    : `${clean}/?card=${encodeURIComponent(cardCode)}`;
  return appendBusinessQuery(base, businessId);
}

export function buildRegisterUrl(baseUrl: string, businessId?: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  const base = !clean ? '?vista=registro' : `${clean}/?vista=registro`;
  return appendBusinessQuery(base, businessId);
}

export function renderWhatsAppTemplate(
  templateBody: string,
  member: Member,
  config: BusinessConfig,
  rewards: Reward[],
): string {
  const firstName = member.name.trim().split(/\s+/)[0] || member.name;
  const progress = getNextRewardProgress(member.points, rewards);
  const targetName = progress.targetReward?.name ?? 'tu premio';
  const targetPoints = progress.targetReward?.pointsCost ?? 30;

  return templateBody
    .replaceAll('[nombre]', firstName)
    .replaceAll('[negocio]', config.name)
    .replaceAll('[puntos]', String(member.points))
    .replaceAll('[faltan]', String(progress.pointsMissing))
    .replaceAll('[premio]', targetName)
    .replaceAll('[meta_puntos]', String(targetPoints))
    .replaceAll('[codigo]', member.code);
}

export function validateMemberInput(
  input: {
    name: string;
    phone: string;
    email?: string;
  },
  options?: { allowEmptyPhone?: boolean },
): { valid: boolean; error?: string } {
  const cleanName = input.name.trim();
  const digits = sanitizePhoneForWhatsApp(input.phone);

  if (cleanName.length < 2) {
    return { valid: false, error: 'Escribe el nombre del cliente (mínimo 2 letras).' };
  }
  if (digits.length < 7) {
    if (!options?.allowEmptyPhone || digits.length > 0) {
      return { valid: false, error: 'Ingresa un número de WhatsApp válido.' };
    }
  }
  if (input.email && input.email.trim().length > 0) {
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim());
    if (!emailOk) {
      return { valid: false, error: 'El correo electrónico no tiene un formato válido.' };
    }
  }
  return { valid: true };
}

export function validateRewardInput(input: {
  name: string;
  pointsCost: number;
}): { valid: boolean; error?: string } {
  if (input.name.trim().length < 2) {
    return { valid: false, error: 'Escribe un nombre para el premio.' };
  }
  if (!Number.isSafeInteger(input.pointsCost) || input.pointsCost < 1) {
    return { valid: false, error: 'Ingresa una cantidad entera de puntos mayor a 0.' };
  }
  return { valid: true };
}

export function generateMemberCode(existingMembers: Member[]): string {
  const used = new Set(existingMembers.map((m) => m.code.trim().toUpperCase()));
  let number = 800 + existingMembers.length * 17;
  while (used.has(`AP-${String(number).padStart(4, '0')}`)) {
    number += 13;
  }
  return `AP-${String(number).padStart(4, '0')}`;
}

export function findMemberByPhone(
  members: Member[],
  phone: string,
): Member | undefined {
  const digits = sanitizePhoneForWhatsApp(phone);
  if (digits.length < 7) return undefined;
  return members.find((m) => sanitizePhoneForWhatsApp(m.phone) === digits);
}

export function registerMemberInState(
  state: LoyaltyState,
  input: {
    name: string;
    phone: string;
    passwordHash?: string;
    referredByCode?: string;
    email?: string;
    birthday?: string;
    avatarUrl?: string;
    googleAuth?: boolean;
    whatsappOptIn: boolean;
  },
  nowIso = new Date().toISOString(),
): { nextState: LoyaltyState; member?: Member; error?: string } {
  const check = validateMemberInput(input, { allowEmptyPhone: input.googleAuth });
  if (!check.valid) {
    return { nextState: state, error: check.error };
  }

  const avatarCheck = validateAvatarUrl(input.avatarUrl);
  if (!avatarCheck.ok) {
    return { nextState: state, error: avatarCheck.error };
  }

  const normalizedDigits = sanitizePhoneForWhatsApp(input.phone);
  if (normalizedDigits.length >= 7) {
    const duplicate = state.members.find(
      (m) => sanitizePhoneForWhatsApp(m.phone) === normalizedDigits,
    );
    if (duplicate) {
      return {
        nextState: state,
        error: `Ya existe un cliente con ese WhatsApp (${duplicate.name} · ${duplicate.code}).`,
      };
    }
  }

  const normalizedEmail = input.email?.trim().toLowerCase() || '';
  if (normalizedEmail) {
    const dupEmail = state.members.find(
      (m) => (m.email ?? '').trim().toLowerCase() === normalizedEmail,
    );
    if (dupEmail) {
      return {
        nextState: state,
        error: `Ya existe un cliente con ese correo (${dupEmail.name} · ${dupEmail.code}).`,
      };
    }
  }

  const code = generateMemberCode(state.members);
  const lastFour = code.slice(-4);
  const referrerCode = input.referredByCode?.trim().toUpperCase() || undefined;
  const referrer = referrerCode
    ? state.members.find((m) => m.code.trim().toUpperCase() === referrerCode)
    : undefined;
  const friendBonus = referrer ? Math.max(0, state.config.referralFriendPoints ?? 5) : 0;
  const inviterBonus = referrer ? Math.max(0, state.config.referralInviterPoints ?? 10) : 0;
  const welcome = Math.max(0, Math.round(state.config.welcomePoints)) + friendBonus;
  const id = `mem-${crypto.randomUUID()}`;

  const member: Member = {
    id,
    code,
    cardLastFour: lastFour,
    name: input.name.trim(),
    phone: input.phone.trim(),
    passwordHash: input.passwordHash,
    referredByCode: referrer?.code,
    email: input.email?.trim() || undefined,
    birthday: input.birthday?.trim() || undefined,
    avatarUrl: avatarCheck.value,
    googleAuth: input.googleAuth || undefined,
    points: welcome,
    totalEarned: welcome,
    totalSpent: 0,
    visits: 1,
    checkedIn: true,
    checkedInAt: nowIso,
    whatsappOptIn: input.whatsappOptIn,
    joinedAt: nowIso,
    lastVisitAt: nowIso,
  };

  const newTransactions: Transaction[] = [];
  if (welcome > 0) {
    newTransactions.push({
      id: `tx-${crypto.randomUUID()}`,
      memberId: member.id,
      memberName: member.name,
      type: 'welcome',
      amountSpent: 0,
      pointsDelta: welcome,
      note: referrer ? `Regalo de bienvenida + referido (${referrer.code})` : 'Regalo de bienvenida',
      createdAt: nowIso,
    });
  }
  if (referrer && inviterBonus > 0) {
    newTransactions.push({
      id: `tx-${crypto.randomUUID()}`,
      memberId: referrer.id,
      memberName: referrer.name,
      type: 'adjust',
      amountSpent: 0,
      pointsDelta: inviterBonus,
      note: `Referido: invitaste a ${member.name}`,
      createdAt: nowIso,
    });
  }

  const nextMembers = state.members.map((m) =>
    referrer && m.id === referrer.id && inviterBonus > 0
      ? { ...m, points: m.points + inviterBonus, totalEarned: m.totalEarned + inviterBonus }
      : m,
  );

  return {
    member,
    nextState: {
      ...state,
      activeMemberId: member.id,
      members: [member, ...nextMembers],
      transactions:
        newTransactions.length > 0
          ? [...newTransactions, ...state.transactions]
          : state.transactions,
    },
  };
}

export function updateMemberProfile(
  state: LoyaltyState,
  memberId: string,
  updates: {
    name: string;
    phone: string;
    email?: string;
    birthday?: string;
    avatarUrl?: string | null;
    whatsappOptIn: boolean;
  },
): { nextState: LoyaltyState; error?: string } {
  const existing = state.members.find((m) => m.id === memberId);
  if (!existing) {
    return { nextState: state, error: 'Cliente no encontrado.' };
  }
  const allowEmptyPhone = Boolean(existing.googleAuth);
  const check = validateMemberInput(updates, { allowEmptyPhone });
  if (!check.valid) {
    return { nextState: state, error: check.error };
  }

  if (updates.avatarUrl !== undefined) {
    const avatarCheck = validateAvatarUrl(updates.avatarUrl);
    if (!avatarCheck.ok) {
      return { nextState: state, error: avatarCheck.error };
    }
  }

  const normalizedDigits = sanitizePhoneForWhatsApp(updates.phone);
  if (normalizedDigits.length >= 7) {
    const duplicate = state.members.find(
      (m) =>
        m.id !== memberId && sanitizePhoneForWhatsApp(m.phone) === normalizedDigits,
    );
    if (duplicate) {
      return {
        nextState: state,
        error: `Ese número ya pertenece a ${duplicate.name}.`,
      };
    }
  }

  const normalizedEmail = updates.email?.trim().toLowerCase() || '';
  if (normalizedEmail) {
    const dupEmail = state.members.find(
      (m) => m.id !== memberId && (m.email ?? '').trim().toLowerCase() === normalizedEmail,
    );
    if (dupEmail) {
      return {
        nextState: state,
        error: `Ese correo ya pertenece a ${dupEmail.name}.`,
      };
    }
  }

  const resolvedAvatar =
    updates.avatarUrl === undefined
      ? existing.avatarUrl
      : updates.avatarUrl === null || updates.avatarUrl.trim() === ''
      ? undefined
      : updates.avatarUrl.trim();

  const cleanName = updates.name.trim();
  return {
    nextState: {
      ...state,
      members: state.members.map((m) =>
        m.id === memberId
          ? {
              ...m,
              name: cleanName,
              phone: updates.phone.trim(),
              email: updates.email?.trim() || undefined,
              birthday: updates.birthday?.trim() || undefined,
              avatarUrl: resolvedAvatar,
              whatsappOptIn: updates.whatsappOptIn,
            }
          : m,
      ),
      transactions: state.transactions.map((tx) =>
        tx.memberId === memberId ? { ...tx, memberName: cleanName } : tx,
      ),
      redemptions: state.redemptions.map((r) =>
        r.memberId === memberId ? { ...r, memberName: cleanName } : r,
      ),
    },
  };
}

export function deleteMemberFromState(
  state: LoyaltyState,
  memberId: string,
): LoyaltyState {
  const remaining = state.members.filter((m) => m.id !== memberId);
  return {
    ...state,
    members: remaining,
    redemptions: state.redemptions.filter((r) => r.memberId !== memberId || r.status !== 'pending'),
    activeMemberId:
      state.activeMemberId === memberId ? remaining[0]?.id ?? '' : state.activeMemberId,
  };
}

export function toggleMemberCheckIn(
  state: LoyaltyState,
  memberId: string,
  checkedIn: boolean,
  nowIso = new Date().toISOString(),
): LoyaltyState {
  return {
    ...state,
    members: state.members.map((member) =>
      member.id === memberId
        ? {
            ...member,
            checkedIn,
            checkedInAt: checkedIn ? nowIso : undefined,
          }
        : member,
    ),
  };
}

export function awardPurchasePoints(
  state: LoyaltyState,
  memberId: string,
  amountSpent: number,
  note = 'Compra en mostrador',
  nowIso = new Date().toISOString(),
): { nextState: LoyaltyState; pointsEarned: number; error?: string } {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) {
    return { nextState: state, pointsEarned: 0, error: 'Cliente no encontrado.' };
  }
  const amount = parsePurchaseAmount(String(amountSpent));
  if (!amount) {
    return { nextState: state, pointsEarned: 0, error: 'Ingresa un monto positivo con hasta dos decimales.' };
  }
  const { points: pointsEarned, xp } = calculatePurchaseRewards(amount, state.config);
  if (pointsEarned <= 0) {
    return {
      nextState: state,
      pointsEarned: 0,
      error: `El monto debe ser al menos ${formatCurrency(state.config.spendPerPoint, state.config.currencySymbol)} para sumar puntos.`,
    };
  }

  const previousXP = purchasePoints(state.transactions).get(member.id) ?? 0;
  if (![previousXP + xp, member.points + pointsEarned, member.totalEarned + pointsEarned].every(Number.isSafeInteger)) {
    return { nextState: state, pointsEarned: 0, error: 'La compra supera el límite de puntos o experiencia.' };
  }
  const before = levelProgress(previousXP, state.config.plan).level;
  const after = levelProgress(previousXP + xp, state.config.plan).level;
  const transaction: Transaction = {
    id: `tx-${crypto.randomUUID()}`,
    memberId: member.id,
    memberName: member.name,
    type: 'earn',
    xpDelta: xp,
    reachedLevel: after,
    levelUps: Array.from({ length: after - before }, (_, i) => before + i + 1),
    amountSpent: amount,
    pointsDelta: pointsEarned,
    note: state.config.doublePointsActive ? `${note} (Puntos dobles)` : note,
    createdAt: nowIso,
  };

  return {
    pointsEarned,
    nextState: {
      ...state,
      members: state.members.map((item) =>
        item.id === memberId
          ? {
              ...item,
              points: item.points + pointsEarned,
              totalEarned: item.totalEarned + pointsEarned,
              totalSpent: Math.round((item.totalSpent + amount) * 100) / 100,
              visits: item.visits + 1,
              checkedIn: false,
              checkedInAt: undefined,
              lastVisitAt: nowIso,
            }
          : item,
      ),
      transactions: [transaction, ...state.transactions],
    },
  };
}

export function adjustMemberPoints(
  state: LoyaltyState,
  memberId: string,
  delta: number,
  reason: string,
  nowIso = new Date().toISOString(),
): { nextState: LoyaltyState; appliedDelta: number; error?: string } {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) {
    return { nextState: state, appliedDelta: 0, error: 'Cliente no encontrado.' };
  }
  if (!Number.isSafeInteger(delta) || delta === 0) {
    return { nextState: state, appliedDelta: 0, error: 'Ingresa un número entero de puntos distinto de 0.' };
  }
  const cleanReason = typeof reason === 'string' ? reason.trim() : '';
  if (cleanReason.length < 3) {
    return { nextState: state, appliedDelta: 0, error: 'Escribe el motivo del ajuste para el registro.' };
  }
  const nextPoints = Math.max(0, member.points + delta);
  if (!Number.isSafeInteger(nextPoints) || !Number.isSafeInteger(member.totalEarned + Math.max(0, delta))) {
    return { nextState: state, appliedDelta: 0, error: 'La cantidad de puntos excede el máximo permitido.' };
  }
  if (delta < 0 && nextPoints < reservedPointsFor(state.redemptions, memberId)) {
    return { nextState: state, appliedDelta: 0, error: 'Hay puntos reservados. Resuelve los canjes pendientes antes de descontarlos.' };
  }
  const appliedDelta = nextPoints - member.points;
  if (appliedDelta === 0) {
    return { nextState: state, appliedDelta: 0, error: 'El saldo ya está en 0 puntos.' };
  }

  const tx: Transaction = {
    id: `tx-${crypto.randomUUID()}`,
    memberId: member.id,
    memberName: member.name,
    type: 'adjust',
    amountSpent: 0,
    pointsDelta: appliedDelta,
    note: `Ajuste: ${cleanReason}`,
    createdAt: nowIso,
  };

  return {
    appliedDelta,
    nextState: {
      ...state,
      members: state.members.map((m) =>
        m.id === memberId
          ? {
              ...m,
              points: nextPoints,
              totalEarned: appliedDelta > 0 ? m.totalEarned + appliedDelta : m.totalEarned,
            }
          : m,
      ),
      transactions: [tx, ...state.transactions],
    },
  };
}

export function reverseTransaction(
  state: LoyaltyState,
  transactionId: string,
  nowIso = new Date().toISOString(),
): { nextState: LoyaltyState; error?: string } {
  const target = state.transactions.find((t) => t.id === transactionId);
  if (!target) {
    return { nextState: state, error: 'Movimiento no encontrado.' };
  }
  if (target.type === 'reversal') {
    return { nextState: state, error: 'No se puede anular una reversión.' };
  }
  if (target.reversedById) {
    return { nextState: state, error: 'Este movimiento ya fue anulado.' };
  }
  const member = state.members.find((m) => m.id === target.memberId);
  if (!member) {
    return { nextState: state, error: 'El cliente asociado ya no existe.' };
  }

  const nextPoints = member.points - target.pointsDelta;
  if (nextPoints < 0) {
    return { nextState: state, error: 'El saldo actual no alcanza para anular este movimiento.' };
  }
  if (target.pointsDelta > 0 && nextPoints < reservedPointsFor(state.redemptions, member.id)) {
    return { nextState: state, error: 'Hay puntos reservados. Resuelve los canjes pendientes antes de anular este movimiento.' };
  }
  const reversalId = `tx-${crypto.randomUUID()}`;
  const reversalTx: Transaction = {
    id: reversalId,
    memberId: member.id,
    memberName: member.name,
    type: 'reversal',
    amountSpent: target.amountSpent > 0 ? -target.amountSpent : 0,
    pointsDelta: nextPoints - member.points,
    note: `Anulación: ${target.note}`,
    createdAt: nowIso,
    reversesId: target.id,
    reachedLevel: target.type === 'earn'
      ? levelProgress(purchasePoints(state.transactions).get(member.id) ?? 0, state.config.plan).level
      : undefined,
  };

  return {
    nextState: {
      ...state,
      members: state.members.map((m) =>
        m.id === member.id
          ? {
              ...m,
              points: nextPoints,
              totalEarned: Math.max(0, m.totalEarned - Math.max(0, target.pointsDelta)),
              totalSpent: Math.max(0, Math.round((m.totalSpent - Math.max(0, target.amountSpent)) * 100) / 100),
              visits: target.type === 'earn' ? Math.max(0, m.visits - 1) : m.visits,
            }
          : m,
      ),
      transactions: [
        reversalTx,
        ...state.transactions.map((t) =>
          t.id === target.id ? { ...t, reversedById: reversalId } : t,
        ),
      ],
    },
  };
}

export function createRedemptionRequest(
  state: LoyaltyState,
  memberId: string,
  rewardId: string,
  nowIso = new Date().toISOString(),
): { nextState: LoyaltyState; request?: RedemptionRequest; error?: string } {
  const member = state.members.find((m) => m.id === memberId);
  const reward = state.rewards.find((r) => r.id === rewardId);
  if (!member || !reward) {
    return { nextState: state, error: 'Cliente o premio no válido.' };
  }
  const { level } = levelProgress(purchasePoints(state.transactions).get(memberId) ?? 0, state.config.plan);
  if (Math.max(level, highestReached(state.transactions, memberId)) > (reward.minimumLevel ?? 1)) {
    return { nextState: state, error: `El premio venció cuando subiste de nivel.` };
  }
  if (level < (reward.minimumLevel ?? 1)) {
    return { nextState: state, error: `Alcanza el nivel ${reward.minimumLevel} para solicitar este premio.` };
  }
  if (!publishedRewards(state.rewards).includes(reward)) {
    return { nextState: state, error: 'Este nivel necesita tres premios activos para poder elegir.' };
  }
  if (claimedLevels(state, memberId).has(reward.minimumLevel!)) {
    return { nextState: state, error: 'Ya elegiste un premio de este nivel. Revisa tus canjes.' };
  }
  const eligibility = canRedeemReward(
    member.points,
    reward,
    state.redemptions,
    memberId,
  );
  if (!eligibility.allowed) {
    return { nextState: state, error: eligibility.reason };
  }

  const request: RedemptionRequest = {
    id: `red-${crypto.randomUUID()}`,
    memberId: member.id,
    memberName: member.name,
    minimumLevel: reward.minimumLevel,
    rewardId: reward.id,
    rewardName: reward.name,
    pointsCost: reward.pointsCost,
    status: 'pending',
    createdAt: nowIso,
  };

  return {
    request,
    nextState: {
      ...state,
      redemptions: [request, ...state.redemptions],
    },
  };
}

export function resolveRedemptionRequest(
  state: LoyaltyState,
  requestId: string,
  decision: 'approved' | 'rejected',
  nowIso = new Date().toISOString(),
): { nextState: LoyaltyState; error?: string } {
  const target = state.redemptions.find((r) => r.id === requestId);
  if (!target || target.status !== 'pending') {
    return { nextState: state, error: 'La solicitud ya fue procesada.' };
  }

  if (decision === 'rejected') {
    return {
      nextState: {
        ...state,
        redemptions: state.redemptions.map((r) =>
          r.id === requestId ? { ...r, status: 'rejected', resolvedAt: nowIso } : r,
        ),
      },
    };
  }

  if (decision !== 'approved' || !Number.isSafeInteger(target.pointsCost) || target.pointsCost < 1) {
    return { nextState: state, error: 'No se pudo validar la decisión o el costo del canje.' };
  }

  const approved = state.redemptions.filter(r => r.status === 'approved');
  const requestedLevel = target.minimumLevel ?? state.rewards.find(r => r.id === target.rewardId)?.minimumLevel;
  if (requestedLevel && claimedLevels({ ...state, redemptions: approved }, target.memberId).has(requestedLevel)) {
    return { nextState: state, error: 'El cliente ya recibió un premio de este nivel. Rechaza la solicitud duplicada.' };
  }
  const member = state.members.find((m) => m.id === target.memberId);
  if (!member || member.points < target.pointsCost) {
    return {
      nextState: state,
      error: 'El cliente ya no cuenta con saldo suficiente para este premio.',
    };
  }

  const redeemTx: Transaction = {
    id: `tx-${crypto.randomUUID()}`,
    memberId: member.id,
    memberName: member.name,
    type: 'redeem',
    amountSpent: 0,
    pointsDelta: -target.pointsCost,
    note: `Canje: ${target.rewardName}`,
    createdAt: nowIso,
  };

  return {
    nextState: {
      ...state,
      members: state.members.map((m) =>
        m.id === member.id
          ? {
              ...m,
              points: m.points - target.pointsCost,
              lastVisitAt: nowIso,
            }
          : m,
      ),
      redemptions: state.redemptions.map((r) =>
        r.id === requestId ? { ...r, status: 'approved', resolvedAt: nowIso } : r,
      ),
      transactions: [redeemTx, ...state.transactions],
    },
  };
}

export function generateCsvContent(members: Member[]): string {
  const headers = [
    'Codigo',
    'Nombre',
    'WhatsApp',
    'Correo',
    'Puntos',
    'Total Ganado',
    'Total Gastado',
    'Visitas',
    'Opt-In WhatsApp',
    'Ultima Visita',
  ];
  const escape = (val: string | number | boolean | undefined): string => {
    const raw = String(val ?? '');
    const str = typeof val === 'string' && /^[\s\uFEFF]*[=+\-@]/u.test(raw) ? `'${raw}` : raw;
    if (/[",\r\n]/.test(str)) {
      return `"${str.replaceAll('"', '""')}"`;
    }
    return str;
  };
  const rows = members.map((m) =>
    [
      m.code,
      m.name,
      m.phone,
      m.email ?? '',
      m.points,
      m.totalEarned,
      m.totalSpent,
      m.visits,
      m.whatsappOptIn ? 'Si' : 'No',
      m.lastVisitAt.slice(0, 10),
    ]
      .map(escape)
      .join(','),
  );
  return [headers.join(','), ...rows].join('\n');
}

const INITIAL_STARTER_REWARD_IDS = new Set([
  'rew-cappuccino',
  'rew-coldbrew',
  'rew-cake',
  'rew-brunch',
]);

export function isPresetRewardId(rewardId: string): boolean {
  return INITIAL_STARTER_REWARD_IDS.has(rewardId) || rewardId.startsWith('rew-preset-');
}

export function mergeSuggestedRewards(current: Reward[], suggestions: Reward[]) {
  const custom = current.filter(r => !isPresetRewardId(r.id));
  const catalog = [...custom];
  for (const item of suggestions) {
    const siblings = catalog.filter(r => (r.minimumLevel ?? 1) === item.minimumLevel);
    if (siblings.length < REWARDS_PER_LEVEL && !siblings.some(r => r.name === item.name)) catalog.push(item);
  }
  return catalog;
}

export function switchBusinessTypeInState(
  state: LoyaltyState,
  nextType: BusinessType,
): LoyaltyState {
  const nextPreset = getBusinessTypePreset(nextType);
  const currentName = state.config.name.trim();
  const isDefaultPresetName =
    currentName.length === 0 ||
    Object.values(BUSINESS_TYPE_PRESETS).some(
      (preset) => preset.defaultBusinessName.toLowerCase() === currentName.toLowerCase(),
    );

  const starterRewards = getStarterRewardsForBusinessType(
    nextType,
    nextPreset.spendPerPoint,
    state.config.rewardReservePercent,
  );

  return {
    ...state,
    config: {
      ...state.config,
      type: nextType,
      name: isDefaultPresetName ? nextPreset.defaultBusinessName : state.config.name,
      spendPerPoint: nextPreset.spendPerPoint,
    },
    rewards: mergeSuggestedRewards(state.rewards, starterRewards),
  };
}

export function updateRewardInState(
  state: LoyaltyState,
  rewardId: string,
  updates: Partial<Omit<Reward, 'id'>>,
): { nextState: LoyaltyState; error?: string } {
  const target = state.rewards.find((r) => r.id === rewardId);
  if (!target) {
    return { nextState: state, error: 'Premio no encontrado.' };
  }

  const nextName = (updates.name ?? target.name).trim();
  const nextPointsCost = updates.pointsCost ?? target.pointsCost;
  const check = validateRewardInput({ name: nextName, pointsCost: nextPointsCost });
  if (!check.valid) {
    return { nextState: state, error: check.error };
  }

  const levelError = rewardLevelError(state, { ...target, ...updates, pointsCost: nextPointsCost }, rewardId);
  if (levelError) return { nextState: state, error: levelError };

  if (nextPointsCost > target.pointsCost) {
    const reserved = new Map<string, number>();
    const affected = new Set<string>();
    for (const req of state.redemptions) {
      if (req.status !== 'pending') continue;
      if (req.rewardId === rewardId) affected.add(req.memberId);
      const cost = req.rewardId === rewardId ? nextPointsCost : req.pointsCost;
      reserved.set(req.memberId, (reserved.get(req.memberId) ?? 0) + cost);
    }
    if (state.members.some((m) => affected.has(m.id) && (reserved.get(m.id) ?? 0) > m.points)) {
      return { nextState: state, error: 'El nuevo costo supera el saldo de un cliente. Resuelve los canjes pendientes antes de subirlo.' };
    }
  }

  const budget = calculateRewardBudget(
    nextPointsCost,
    state.config.spendPerPoint,
    state.config.rewardReservePercent,
    state.config.pointsPerBlock,
  );

  const hasImageKey = Object.prototype.hasOwnProperty.call(updates, 'imageUrl');
  const nextImageUrl = hasImageKey
    ? updates.imageUrl?.trim() || undefined
    : target.imageUrl;

  const updatedReward: Reward = {
    ...target,
    ...updates,
    name: nextName,
    description:
      (updates.description ?? target.description).trim() ||
      'Premio disponible para canje desde la tarjeta digital.',
    pointsCost: nextPointsCost,
    levelLabel: (updates.levelLabel ?? target.levelLabel).trim() || 'Premio',
    estimatedCost: updates.estimatedCost ?? budget.reservedBudget,
    imageUrl: nextImageUrl,
  };

  return {
    nextState: {
      ...state,
      rewards: state.rewards.map((r) => (r.id === rewardId ? updatedReward : r)),
      // A confirmed level choice keeps its original terms until the register resolves it.
      redemptions: state.redemptions.map((req) =>
        req.rewardId === rewardId && req.status === 'pending' && req.minimumLevel == null
          ? {
              ...req,
              rewardName: updatedReward.name,
              pointsCost: updatedReward.pointsCost,
            }
          : req,
      ),
    },
  };
}

// ============================================================
// INICIO DASHBOARD: MEMBER SEGMENTS & DAILY SALES
// ============================================================

export interface MemberSegments {
  regulars: Member[];
  newcomers: Member[];
  atRisk: Member[];
}

export function computeMemberSegments(
  members: Member[],
  referenceDate = new Date(),
): MemberSegments {
  const msPerDay = 1000 * 60 * 60 * 24;
  const regulars: Member[] = [];
  const newcomers: Member[] = [];
  const atRisk: Member[] = [];

  for (const member of members) {
    const lastVisit = new Date(member.lastVisitAt);
    const daysSince = Number.isNaN(lastVisit.getTime())
      ? 0
      : Math.floor((referenceDate.getTime() - lastVisit.getTime()) / msPerDay);

    if (daysSince >= 14) {
      atRisk.push(member);
    } else if (member.visits >= 3) {
      regulars.push(member);
    } else {
      newcomers.push(member);
    }
  }
  return { regulars, newcomers, atRisk };
}

export interface DailySalesBar {
  day: number;
  total: number;
  isBest: boolean;
}

export function computeDailySalesSeries(
  transactions: Transaction[],
  referenceDate = new Date(),
): DailySalesBar[] {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totals = new Array<number>(daysInMonth).fill(0);

  for (const tx of transactions) {
    if (tx.type !== 'earn' || tx.reversedById || tx.amountSpent <= 0) continue;
    const d = new Date(tx.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    if (d.getFullYear() === year && d.getMonth() === month) {
      totals[d.getDate() - 1] += Math.round(tx.amountSpent * 100);
    }
  }

  const maxTotal = Math.max(...totals, 0);
  const bestDayIdx = maxTotal > 0 ? totals.indexOf(maxTotal) : -1;

  return totals.map((total, idx) => ({
    day: idx + 1,
    total: total / 100,
    isBest: idx === bestDayIdx,
  }));
}

export function monthlyActivity(transactions: Transaction[], now = new Date()) {
  const months = Array.from({ length: 4 }, (_, i) => ({
    date: new Date(now.getFullYear(), now.getMonth() - 3 + i, 1),
    visits: new Map<string, number>(), sales: 0, cents: 0, redemptions: 0,
  }));
  for (const tx of transactions) {
    if (tx.reversedById) continue;
    const date = new Date(tx.createdAt);
    const offset = (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth();
    const month = months[3 - offset];
    if (!month) continue;
    if (tx.type === 'redeem') month.redemptions++;
    if (tx.type !== 'earn' || tx.amountSpent <= 0) continue;
    month.sales++;
    month.cents += Math.round(tx.amountSpent * 100);
    month.visits.set(tx.memberId, (month.visits.get(tx.memberId) ?? 0) + 1);
  }
  return months.map(({ date, visits, sales, cents, redemptions }) => ({
    month: date.toLocaleDateString('es-PE', { month: 'short' }),
    repeatRate: visits.size ? Math.round(100 * [...visits.values()].filter(count => count > 1).length / visits.size) : 0,
    avgTicket: sales ? Math.round(cents / sales) / 100 : 0,
    redemptions,
  }));
}

export function buildCustomerPortalUrl(baseUrl: string, businessId?: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  const base = !clean ? '?vista=cliente' : `${clean}/?vista=cliente`;
  return appendBusinessQuery(base, businessId);
}

export function buildPromoUrl(
  baseUrl: string,
  promoId: string,
  businessId?: string,
): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  const base = !clean
    ? `?promo=${encodeURIComponent(promoId)}`
    : `${clean}/?promo=${encodeURIComponent(promoId)}`;
  return appendBusinessQuery(base, businessId);
}

export function buildRegisterStationUrl(
  baseUrl: string,
  registerCode: string,
  businessId?: string,
): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  const base = !clean
    ? `?caja=${encodeURIComponent(registerCode)}`
    : `${clean}/?caja=${encodeURIComponent(registerCode)}`;
  return appendBusinessQuery(base, businessId);
}

export function createIndependentBusinessState(
  input: {
    businessId: string;
    businessName: string;
    ownerName: string;
    ownerEmail: string;
    ownerRole?: string;
    logoUrl?: string;
    accentColor?: string;
    businessType: BusinessType;
    customBusinessType?: string;
    qrBaseUrl?: string;
  },
  referenceDate = new Date(),
): LoyaltyState {
  const preset = getBusinessTypePreset(input.businessType);
  const reservePercent = 5;
  const spendPerPoint = preset.spendPerPoint;
  const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const currentMonth = referenceDate.getUTCMonth();
  const monthlyHistory = [3, 2, 1, 0].map((offset) => {
    const idx = (currentMonth - offset + 12) % 12;
    return {
      month: monthNames[idx],
      repeatRate: 0,
      avgTicket: 0,
      redemptions: 0,
    };
  });

  const cleanBusinessId = sanitizeBusinessId(input.businessId);
  const branchId = `branch-${cleanBusinessId}-main`;
  const registerId = `reg-${cleanBusinessId}-main`;

  return {
    config: {
      businessId: cleanBusinessId,
      name: input.businessName.trim() || preset.defaultBusinessName,
      ownerName: input.ownerName.trim() || 'Dueño',
      ownerEmail: input.ownerEmail.trim().toLowerCase(),
      ownerRole: input.ownerRole?.trim() || 'Dueño',
      logoUrl: input.logoUrl?.trim() || undefined,
      accentColor: normalizeAccentColor(input.accentColor),
      aspectMode: 'dark',
      type: input.businessType,
      customBusinessType:
        input.businessType === 'Otro tipo de negocio'
          ? input.customBusinessType?.trim() || undefined
          : undefined,
      currencySymbol: 'S/',
      currencyCode: 'PEN',
      spendPerPoint,
      welcomePoints: 5,
      doublePointsActive: false,
      theme: 'grafito',
      rewardReservePercent: reservePercent,
      cashierPin: '1234',
      requirePinInCashier: false,
      qrBaseUrl: input.qrBaseUrl?.trim() || 'https://tu-dominio.com/puntos/',
      referralInviterPoints: 10,
      referralFriendPoints: 5,
      storageMode: 'local',
      phpApiUrl: './api.php',
    },
    activeMemberId: '',
    activeRegisterId: registerId,
    rewards: getStarterRewardsForBusinessType(
      input.businessType,
      spendPerPoint,
      reservePercent,
    ),
    members: [],
    redemptions: [],
    transactions: [],
    monthlyHistory,
    branches: [
      {
        id: branchId,
        name: 'Local principal',
        isOpen: false,
      },
    ],
    registers: [
      {
        id: registerId,
        branchId,
        name: 'Caja principal',
        code: 'CAJA-1',
        isOpen: false,
        mode: 'live',
      },
    ],
    staffMembers: [
      {
        id: `staff-${cleanBusinessId}-owner`,
        name: input.ownerName.trim() || 'Dueño',
        role: 'Dueño',
        pin: '1234',
        active: true,
      },
    ],
    promotions: [],
    promoReservations: [],
    notifications: [],
  };
}

// ============================================================
// PROMOTIONS ("REGALO CON CUPO")
// ============================================================

export function getPromotionRemaining(promo: LimitedPromotion): number {
  if (promo.totalQuota === null) return Number.POSITIVE_INFINITY;
  return Math.max(0, promo.totalQuota - promo.reservedCount - promo.redeemedCount);
}

export function createLimitedPromotion(
  state: LoyaltyState,
  input: {
    title: string;
    rewardName: string;
    description?: string;
    imageUrl?: string;
    totalQuota: number | null;
  },
  nowIso = new Date().toISOString(),
): { nextState: LoyaltyState; promo?: LimitedPromotion; error?: string } {
  const title = input.title.trim();
  const rewardName = input.rewardName.trim();
  const totalQuota = input.totalQuota === null ? null : Math.round(input.totalQuota);

  if (title.length < 3) {
    return { nextState: state, error: 'Escribe un título claro para la promoción.' };
  }
  if (rewardName.length < 2) {
    return { nextState: state, error: 'Indica qué regalo incluye el cupo.' };
  }
  if (totalQuota !== null && (!Number.isFinite(totalQuota) || totalQuota < 1)) {
    return { nextState: state, error: 'El cupo total debe ser al menos 1.' };
  }

  const promo: LimitedPromotion = {
    id: `promo-${crypto.randomUUID()}`,
    title,
    rewardName,
    description: input.description?.trim() || undefined,
    imageUrl: input.imageUrl?.trim() || undefined,
    totalQuota,
    reservedCount: 0,
    redeemedCount: 0,
    active: true,
    createdAt: nowIso,
  };

  return {
    promo,
    nextState: {
      ...state,
      promotions: [promo, ...state.promotions],
    },
  };
}

export function togglePromotionActive(
  state: LoyaltyState,
  promoId: string,
  active: boolean,
): LoyaltyState {
  return {
    ...state,
    promotions: state.promotions.map((p) => (p.id === promoId ? { ...p, active } : p)),
  };
}

export function reservePromotionQuota(
  state: LoyaltyState,
  promoId: string,
  input: { memberId?: string; memberName: string; phone: string },
  nowIso = new Date().toISOString(),
): { nextState: LoyaltyState; reservation?: PromoReservation; error?: string } {
  const promo = state.promotions.find((p) => p.id === promoId);
  if (!promo || !promo.active) {
    return { nextState: state, error: 'Esta promoción ya no está activa.' };
  }
  if (getPromotionRemaining(promo) <= 0) {
    return { nextState: state, error: 'Ya se agotaron todos los cupos.' };
  }
  const member = input.memberId ? state.members.find((item) => item.id === input.memberId) : undefined;
  if (input.memberId && !member) {
    return { nextState: state, error: 'Cliente no encontrado.' };
  }
  const phone = member?.phone ?? input.phone;
  const normalizedPhone = normalizePhoneMatchKey(phone);
  if (normalizedPhone.length < 7 && !member?.googleAuth) {
    return { nextState: state, error: 'Ingresa un celular válido para reservar tu cupo.' };
  }
  const alreadyReserved = state.promoReservations.some(
    (r) =>
      r.promoId === promoId &&
      ((member && r.memberId === member.id) ||
        (normalizedPhone.length >= 7 && normalizePhoneMatchKey(r.phone) === normalizedPhone)),
  );
  if (alreadyReserved) {
    return { nextState: state, error: 'Ya reservaste un cupo en esta promoción.' };
  }

  const reservation: PromoReservation = {
    id: `pres-${crypto.randomUUID()}`,
    promoId,
    memberId: member?.id,
    memberName: member?.name ?? (input.memberName.trim() || 'Cliente invitado'),
    phone: phone.trim(),
    code: `CP-${String(100 + state.promoReservations.length + 1)}`,
    status: 'reserved',
    createdAt: nowIso,
  };

  return {
    reservation,
    nextState: {
      ...state,
      promotions: state.promotions.map((p) =>
        p.id === promoId ? { ...p, reservedCount: p.reservedCount + 1 } : p,
      ),
      promoReservations: [reservation, ...state.promoReservations],
    },
  };
}

export function redeemPromotionReservation(
  state: LoyaltyState,
  reservationId: string,
): { nextState: LoyaltyState; error?: string } {
  const target = state.promoReservations.find((r) => r.id === reservationId);
  if (!target || target.status !== 'reserved') {
    return { nextState: state, error: 'La reserva ya fue entregada.' };
  }
  return {
    nextState: {
      ...state,
      promoReservations: state.promoReservations.map((r) =>
        r.id === reservationId ? { ...r, status: 'redeemed' } : r,
      ),
      promotions: state.promotions.map((p) =>
        p.id === target.promoId
          ? {
              ...p,
              reservedCount: Math.max(0, p.reservedCount - 1),
              redeemedCount: p.redeemedCount + 1,
            }
          : p,
      ),
    },
  };
}

// ============================================================
// BRANCHES, REGISTERS & STAFF ("CAJAS Y EQUIPO")
// ============================================================

export function validateRegisterPasswordInput(
  password: string,
  confirmPassword: string,
): { ok: boolean; error?: string } {
  if (!password || password.length < 4) {
    return {
      ok: false,
      error: 'La contraseña de la caja debe tener al menos 4 caracteres.',
    };
  }
  if (password.length > 64) {
    return {
      ok: false,
      error: 'La contraseña de la caja no puede superar 64 caracteres.',
    };
  }
  if (password !== confirmPassword) {
    return { ok: false, error: 'Las contraseñas no coinciden.' };
  }
  return { ok: true };
}

export function addBranchInState(
  state: LoyaltyState,
  input: {
    name: string;
    address?: string;
    initialRegisterPasswordHash?: string;
  },
): { nextState: LoyaltyState; branch?: Branch; error?: string } {
  const name = input.name.trim();
  if (name.length < 2) {
    return { nextState: state, error: 'Escribe el nombre de la sucursal.' };
  }
  const passwordHash = input.initialRegisterPasswordHash?.trim() || '';
  if (!passwordHash || !passwordHash.includes('$')) {
    return {
      nextState: state,
      error: 'Debes crear una contraseña para la caja principal de esta sucursal.',
    };
  }
  const branch: Branch = {
    id: `branch-${crypto.randomUUID()}`,
    name,
    address: input.address?.trim() || undefined,
    isOpen: false,
  };
  const register: RegisterStation = {
    id: `reg-${crypto.randomUUID()}`,
    branchId: branch.id,
    name: 'Caja principal',
    code: `CAJA-${state.registers.length + 1}`,
    isOpen: false,
    mode: 'test',
    passwordHash,
  };
  return {
    branch,
    nextState: {
      ...state,
      branches: [...state.branches, branch],
      registers: [...state.registers, register],
    },
  };
}

export function addRegisterInState(
  state: LoyaltyState,
  branchId: string,
  name: string,
  passwordHash?: string,
): { nextState: LoyaltyState; register?: RegisterStation; error?: string } {
  const branchExists = state.branches.some((b) => b.id === branchId);
  if (!branchExists) {
    return { nextState: state, error: 'Sucursal no encontrada.' };
  }
  const cleanName = name.trim();
  if (cleanName.length < 2) {
    return { nextState: state, error: 'Escribe el nombre de la caja.' };
  }
  const cleanHash = passwordHash?.trim() || '';
  if (!cleanHash || !cleanHash.includes('$')) {
    return {
      nextState: state,
      error: 'Debes crear una contraseña para esta caja.',
    };
  }
  const register: RegisterStation = {
    id: `reg-${crypto.randomUUID()}`,
    branchId,
    name: cleanName,
    code: `CAJA-${state.registers.length + 1}`,
    isOpen: false,
    mode: 'test',
    passwordHash: cleanHash,
  };
  return {
    register,
    nextState: {
      ...state,
      registers: [...state.registers, register],
    },
  };
}

export function setRegisterPasswordInState(
  state: LoyaltyState,
  registerId: string,
  passwordHash: string,
): { nextState: LoyaltyState; error?: string } {
  const cleanHash = passwordHash.trim();
  if (!cleanHash || !cleanHash.includes('$')) {
    return {
      nextState: state,
      error: 'Debes crear una contraseña válida para esta caja.',
    };
  }
  const exists = state.registers.some((r) => r.id === registerId);
  if (!exists) {
    return { nextState: state, error: 'Caja no encontrada.' };
  }
  return {
    nextState: {
      ...state,
      registers: state.registers.map((r) =>
        r.id === registerId ? { ...r, passwordHash: cleanHash } : r,
      ),
    },
  };
}

export function toggleBranchOpenInState(
  state: LoyaltyState,
  branchId: string,
  isOpen: boolean,
): { nextState: LoyaltyState; error?: string } {
  const exists = state.branches.some((b) => b.id === branchId);
  if (!exists) {
    return { nextState: state, error: 'Sucursal no encontrada.' };
  }
  return {
    nextState: {
      ...state,
      branches: state.branches.map((b) =>
        b.id === branchId ? { ...b, isOpen } : b,
      ),
      registers: isOpen
        ? state.registers
        : state.registers.map((r) =>
            r.branchId === branchId ? { ...r, isOpen: false } : r,
          ),
      activeRegisterId:
        !isOpen &&
        state.registers.some(
          (r) => r.id === state.activeRegisterId && r.branchId === branchId,
        )
          ? undefined
          : state.activeRegisterId,
    },
  };
}

export function toggleRegisterModeInState(
  state: LoyaltyState,
  registerId: string,
): LoyaltyState {
  return {
    ...state,
    registers: state.registers.map((r) =>
      r.id === registerId ? { ...r, mode: r.mode === 'live' ? 'test' : 'live' } : r,
    ),
  };
}

export function toggleRegisterOpenInState(
  state: LoyaltyState,
  registerId: string,
  isOpen: boolean,
): { nextState: LoyaltyState; error?: string } {
  const target = state.registers.find((r) => r.id === registerId);
  if (!target) {
    return { nextState: state, error: 'Caja no encontrada.' };
  }
  if (isOpen && !target.passwordHash) {
    return {
      nextState: state,
      error:
        'Esta caja no tiene contraseña configurada. Crea una contraseña antes de abrirla.',
    };
  }
  return {
    nextState: {
      ...state,
      activeRegisterId: isOpen
        ? registerId
        : state.activeRegisterId === registerId
        ? undefined
        : state.activeRegisterId,
      branches: isOpen
        ? state.branches.map((b) =>
            b.id === target.branchId ? { ...b, isOpen: true } : b,
          )
        : state.branches,
      registers: state.registers.map((r) =>
        r.id === registerId ? { ...r, isOpen } : r,
      ),
    },
  };
}

export function addStaffMemberInState(
  state: LoyaltyState,
  input: { name: string; role: 'Dueño' | 'Cajero'; pin: string },
): { nextState: LoyaltyState; staff?: StaffMember; error?: string } {
  const name = input.name.trim();
  const pin = input.pin.trim();
  if (name.length < 2) {
    return { nextState: state, error: 'Escribe el nombre de la persona.' };
  }
  if (!/^\d{4,8}$/.test(pin)) {
    return { nextState: state, error: 'El PIN debe tener entre 4 y 8 números.' };
  }
  const staff: StaffMember = {
    id: `staff-${crypto.randomUUID()}`,
    name,
    role: input.role,
    pin,
    active: true,
  };
  return {
    staff,
    nextState: {
      ...state,
      staffMembers: [...state.staffMembers, staff],
    },
  };
}

export function updateStaffPinInState(
  state: LoyaltyState,
  staffId: string,
  newPin: string,
): { nextState: LoyaltyState; error?: string } {
  const pin = newPin.trim();
  if (!/^\d{4,8}$/.test(pin)) {
    return { nextState: state, error: 'El PIN debe tener entre 4 y 8 números.' };
  }
  const target = state.staffMembers.find((s) => s.id === staffId);
  if (!target) {
    return { nextState: state, error: 'Integrante no encontrado.' };
  }
  return {
    nextState: {
      ...state,
      config:
        target.role === 'Dueño' ? { ...state.config, cashierPin: pin } : state.config,
      staffMembers: state.staffMembers.map((s) =>
        s.id === staffId ? { ...s, pin } : s,
      ),
    },
  };
}

export function removeStaffMemberInState(
  state: LoyaltyState,
  staffId: string,
): LoyaltyState {
  return {
    ...state,
    staffMembers: state.staffMembers.filter(
      (s) => s.id !== staffId || s.role === 'Dueño',
    ),
  };
}

function normalizePhoneMatchKey(phone: string): string {
  const digits = sanitizePhoneForWhatsApp(phone);
  if (digits.length === 9 && digits.startsWith('9')) {
    return `51${digits}`;
  }
  return digits;
}

export function findBusinessMembership(params: {
  sourceBusinessId: string;
  sourceMember: Pick<Member, 'id' | 'code'>;
  tenants: Array<{ businessId: string; state: LoyaltyState }>;
}): CustomerBusinessMembership[] {
  const { sourceBusinessId, sourceMember, tenants } = params;
  const tenant = tenants.find(item => item.businessId === sourceBusinessId &&
    item.state.config.businessId === sourceBusinessId);
  if (!tenant) return [];
  const matched = tenant.state.members.find(member => member.id === sourceMember.id &&
    member.code.trim().toUpperCase() === sourceMember.code.trim().toUpperCase());
  if (!matched) return [];

  const preset = getBusinessTypePreset(tenant.state.config.type);
  const businessType =
    tenant.state.config.type === 'Otro tipo de negocio' &&
    tenant.state.config.customBusinessType?.trim()
      ? tenant.state.config.customBusinessType.trim()
      : tenant.state.config.type;
  const claimed = claimedLevels(tenant.state, matched.id);
  const { level } = levelProgress(purchasePoints(tenant.state.transactions).get(matched.id) ?? 0, tenant.state.config.plan);
  const available = matched.points - reservedPointsFor(tenant.state.redemptions, matched.id);
  const progress = getNextRewardProgress(available, publishedRewards(tenant.state.rewards)
    .filter(r => r.minimumLevel === level && level >= highestReached(tenant.state.transactions, matched.id) && !claimed.has(level)));

  return [{
    businessId: tenant.businessId,
    businessName: tenant.state.config.name,
    businessType,
    businessIcon: preset.icon,
    logoUrl: tenant.state.config.logoUrl,
    accentColor: normalizeAccentColor(tenant.state.config.accentColor),
    aspectMode: tenant.state.config.aspectMode === 'color' ? 'color' : 'dark',
    memberId: matched.id,
    cardCode: matched.code,
    points: matched.points,
    visits: matched.visits,
    unlockedRewardsCount: progress.unlockedCount,
    isCurrent: true,
  }];
}

