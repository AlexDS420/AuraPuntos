import { recommendRate } from './profitability.ts';
import { rewardLevelError, withRedemptionLevels } from './rewardLevels.ts';
import type {
  AppNotification,
  BusinessConfig,
  BusinessType,
  LoyaltyState,
  NotificationAudience,
  NotificationEventType,
  Reward,
  TransactionType,
} from '../types/loyalty.ts';
import {
  INITIAL_STATE,
  getStarterRewardsForBusinessType,
} from '../data/seed.ts';
import {
  mergeSuggestedRewards,
  addBranchInState,
  addRegisterInState,
  addStaffMemberInState,
  adjustMemberPoints,
  awardPurchasePoints,
  createIndependentBusinessState,
  createLimitedPromotion,
  createRedemptionRequest,
  deleteMemberFromState,
  redeemPromotionReservation,
  registerMemberInState,
  removeStaffMemberInState,
  reservePromotionQuota,
  resolveRedemptionRequest,
  reverseTransaction,
  setRegisterPasswordInState,
  switchBusinessTypeInState,
  toggleBranchOpenInState,
  toggleMemberCheckIn,
  togglePromotionActive,
  toggleRegisterModeInState,
  toggleRegisterOpenInState,
  updateMemberProfile,
  updateRewardInState,
  updateStaffPinInState,
} from './loyaltyLogic.ts';
import { DEFAULT_BUSINESS_ID } from './ownerAuthLogic.ts';

export type RealtimeAction =
  | { type: 'updateConfig'; partial: Partial<BusinessConfig> }
  | { type: 'toggleCheckIn'; memberId: string; checkedIn: boolean }
  | {
      type: 'registerMember';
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
      };
    }
  | {
      type: 'updateMember';
      memberId: string;
      source?: 'owner' | 'customer';
      updates: {
        name: string;
        phone: string;
        email?: string;
        birthday?: string;
        avatarUrl?: string | null;
        whatsappOptIn: boolean;
      };
    }
  | { type: 'adjustPoints'; memberId: string; delta: number; reason: string }
  | { type: 'deleteMember'; memberId: string }
  | { type: 'awardPoints'; memberId: string; amount: number; note?: string; registerId?: string }
  | { type: 'reverseTransaction'; transactionId: string }
  | { type: 'requestReward'; memberId: string; rewardId: string }
  | { type: 'resolveRedemption'; requestId: string; decision: 'approved' | 'rejected' }
  | { type: 'addReward'; reward: Omit<Reward, 'id'> }
  | { type: 'updateReward'; rewardId: string; updates: Partial<Omit<Reward, 'id'>> }
  | { type: 'toggleRewardActive'; rewardId: string; active: boolean }
  | { type: 'deleteReward'; rewardId: string }
  | {
      type: 'createPromo';
      input: {
        title: string;
        rewardName: string;
        description?: string;
        imageUrl?: string;
        totalQuota: number | null;
      };
    }
  | { type: 'togglePromoActive'; promoId: string; active: boolean }
  | {
      type: 'reservePromotion';
      promoId: string;
      input: { memberId?: string; memberName: string; phone: string };
    }
  | { type: 'redeemReservation'; reservationId: string }
  | {
      type: 'addBranch';
      input: {
        name: string;
        address?: string;
        initialRegisterPasswordHash: string;
      };
    }
  | {
      type: 'addRegister';
      branchId: string;
      name: string;
      passwordHash: string;
    }
  | { type: 'openRegister'; registerId: string; password?: string }
  | { type: 'closeRegister'; registerId: string }
  | { type: 'setRegisterPassword'; registerId: string; passwordHash: string }
  | { type: 'toggleBranchOpen'; branchId: string; isOpen: boolean }
  | { type: 'toggleRegisterMode'; registerId: string }
  | { type: 'addStaff'; input: { name: string; role: 'Dueño' | 'Cajero'; pin: string } }
  | { type: 'updateStaffPin'; staffId: string; newPin: string }
  | { type: 'removeStaff'; staffId: string }
  | { type: 'selectBusinessType'; businessType: BusinessType }
  | { type: 'applySuggestedRewards'; businessType: BusinessType }
  | { type: 'setActiveMember'; memberId: string }
  | { type: 'markNotificationsRead'; role: 'owner' | 'customer'; memberId?: string }
  | { type: 'resetDemo' };

export interface ActionExecutionResult {
  ok: boolean;
  error?: string;
  nextState: LoyaltyState;
  notifications: AppNotification[];
  payload?: Record<string, unknown>;
}

export interface UnifiedMovementItem {
  id: string;
  source: 'transaction' | 'redemption' | 'promo';
  transactionId?: string;
  memberId?: string;
  memberName: string;
  typeLabel: string;
  txType?: TransactionType;
  note: string;
  amountSpent: number;
  pointsDelta: number | null;
  statusTag?: 'pending' | 'rejected' | 'reserved' | 'redeemed' | 'reversed';
  createdAt: string;
  canReverse: boolean;
}

const MAX_NOTIFICATIONS = 120;

let notifCounter = 0;

function makeNotification(input: {
  eventType: NotificationEventType;
  audience: NotificationAudience;
  memberId?: string;
  memberName?: string;
  title: string;
  message: string;
  pointsDelta?: number;
  statusLabel?: string;
  targetTab?: AppNotification['targetTab'];
  createdAt: string;
}): AppNotification {
  notifCounter = (notifCounter + 1) % 100000;
  return {
    id: `ntf-${Date.now()}-${notifCounter}-${Math.floor(Math.random() * 1000)}`,
    eventType: input.eventType,
    audience: input.audience,
    memberId: input.memberId,
    memberName: input.memberName,
    title: input.title,
    message: input.message,
    pointsDelta: input.pointsDelta,
    statusLabel: input.statusLabel,
    targetTab: input.targetTab,
    createdAt: input.createdAt,
    readByOwner: input.audience === 'customer',
    readByCustomer: input.audience === 'owner',
  };
}

export function appendNotificationsIdempotent(
  existing: AppNotification[] | undefined,
  incoming: AppNotification[],
  maxItems = MAX_NOTIFICATIONS,
): AppNotification[] {
  const base = Array.isArray(existing) ? existing : [];
  if (incoming.length === 0) return base.slice(0, maxItems);
  const existingIds = new Set(base.map((n) => n.id));
  const fresh = incoming.filter((n) => !existingIds.has(n.id));
  if (fresh.length === 0) return base.slice(0, maxItems);
  return [...fresh, ...base].slice(0, maxItems);
}

export function shouldDisplayPopup(
  notification: AppNotification,
  view: { role: 'staff' | 'customer'; memberId?: string },
): boolean {
  if (view.role === 'staff') {
    return notification.audience === 'owner' || notification.audience === 'both';
  }
  if (view.role === 'customer') {
    if (!view.memberId) return false;
    return (
      (notification.audience === 'customer' || notification.audience === 'both') &&
      (!notification.memberId || notification.memberId === view.memberId)
    );
  }
  return false;
}

export function getNotificationsForView(
  notifications: AppNotification[] | undefined,
  role: 'owner' | 'customer',
  memberId?: string,
): AppNotification[] {
  const list = Array.isArray(notifications) ? notifications : [];
  if (role === 'owner') {
    return list.filter((n) => n.audience === 'owner' || n.audience === 'both');
  }
  if (!memberId) return [];
  return list.filter(
    (n) =>
      (n.audience === 'customer' || n.audience === 'both') &&
      (!n.memberId || n.memberId === memberId),
  );
}

export function getUnreadNotificationCount(
  notifications: AppNotification[] | undefined,
  role: 'owner' | 'customer',
  memberId?: string,
): number {
  const items = getNotificationsForView(notifications, role, memberId);
  return items.filter((n) => (role === 'owner' ? !n.readByOwner : !n.readByCustomer))
    .length;
}

export function executeRealtimeAction(
  state: LoyaltyState,
  action: RealtimeAction,
  nowIso = new Date().toISOString(),
): ActionExecutionResult {
  state = withRedemptionLevels(state);
  const attach = (
    nextState: LoyaltyState,
    notifications: AppNotification[],
    payload?: Record<string, unknown>,
  ): ActionExecutionResult => ({
    ok: true,
    nextState: {
      ...nextState,
      notifications: appendNotificationsIdempotent(
        nextState.notifications ?? state.notifications,
        notifications,
      ),
    },
    notifications,
    payload,
  });

  switch (action.type) {
    case 'updateConfig': {
      const partial = { ...action.partial };
      for (const value of [partial.pointsPerBlock, partial.xpPerBlock]) {
        if (value !== undefined && (!Number.isInteger(value) || value < 1 || value > 10000)) {
          return { ok: false, error: 'Usa puntos y XP enteros entre 1 y 10 000.', nextState: state, notifications: [] };
        }
      }
      if (Object.hasOwn(partial, 'profitability')) {
        const result = recommendRate({ ...state, config: { ...state.config, pointsPerBlock: partial.pointsPerBlock ?? state.config.pointsPerBlock } }, partial.profitability!);
        if ('error' in result) return { ok: false, error: result.error, nextState: state, notifications: [] };
        partial.profitability = result.profitability;
        partial.spendPerPoint = result.spendPerPoint;
        partial.rewardReservePercent = result.rewardReservePercent;
      } else if (partial.spendPerPoint !== undefined && (!Number.isFinite(partial.spendPerPoint) ||
          partial.spendPerPoint < 1 || partial.spendPerPoint > 99999999 ||
          Math.round(partial.spendPerPoint * 100) / 100 !== partial.spendPerPoint)) {
        return { ok: false, error: 'Ingresa un gasto desde 1 con hasta dos decimales.', nextState: state, notifications: [] };
      }
      const nextState: LoyaltyState = {
        ...state,
        config: {
          ...state.config,
          ...partial,
          businessId: state.config.businessId,
          type: state.config.type,
          customBusinessType: state.config.customBusinessType,
        },
      };
      return attach(nextState, []);
    }

    case 'setActiveMember': {
      return {
        ok: true,
        nextState: { ...state, activeMemberId: action.memberId },
        notifications: [],
      };
    }

    case 'toggleCheckIn': {
      const target = state.members.find((m) => m.id === action.memberId);
      if (!target) {
        return { ok: false, error: 'Cliente no encontrado.', nextState: state, notifications: [] };
      }
      const nextState = toggleMemberCheckIn(state, action.memberId, action.checkedIn, nowIso);
      const notifs = action.checkedIn
        ? [
            makeNotification({
              eventType: 'checkin:updated',
              audience: 'owner',
              memberId: target.id,
              memberName: target.name,
              title: 'Cliente en la caja',
              message: `${target.name} avisó que está listo para sumar puntos.`,
              statusLabel: 'En fila',
              targetTab: 'cashier',
              createdAt: nowIso,
            }),
          ]
        : [];
      return attach(nextState, notifs, { memberName: target.name, checkedIn: action.checkedIn });
    }

    case 'registerMember': {
      const res = registerMemberInState(state, action.input, nowIso);
      if (res.error || !res.member) {
        return { ok: false, error: res.error, nextState: state, notifications: [] };
      }
      const welcome = Math.max(0, Math.round(state.config.welcomePoints));
      const notifs: AppNotification[] = [
        makeNotification({
          eventType: 'member:registered',
          audience: 'owner',
          memberId: res.member.id,
          memberName: res.member.name,
          title: 'Nuevo cliente registrado',
          message: `${res.member.name} se unió al club (${res.member.code}).`,
          pointsDelta: res.member.points > 0 ? res.member.points : undefined,
          statusLabel: 'Nuevo',
          targetTab: 'members',
          createdAt: nowIso,
        }),
      ];
      if (welcome > 0) {
        notifs.push(
          makeNotification({
            eventType: 'points:awarded',
            audience: 'customer',
            memberId: res.member.id,
            memberName: res.member.name,
            title: '¡Bienvenido al club!',
            message: `Recibiste +${res.member.points} pts de regalo inicial en ${state.config.name}.`,
            pointsDelta: res.member.points,
            statusLabel: 'Bienvenida',
            createdAt: nowIso,
          }),
        );
      }
      return attach(res.nextState, notifs, {
        cardCode: res.member.code,
        memberId: res.member.id,
        memberName: res.member.name,
      });
    }

    case 'updateMember': {
      const res = updateMemberProfile(state, action.memberId, action.updates);
      if (res.error) {
        return { ok: false, error: res.error, nextState: state, notifications: [] };
      }
      const isCustomerEdit = action.source === 'customer';
      const notif = isCustomerEdit
        ? makeNotification({
            eventType: 'member:updated',
            audience: 'owner',
            memberId: action.memberId,
            memberName: action.updates.name.trim(),
            title: 'Cliente actualizó su perfil',
            message: `${action.updates.name.trim()} actualizó sus datos de perfil.`,
            statusLabel: 'Perfil',
            targetTab: 'members',
            createdAt: nowIso,
          })
        : makeNotification({
            eventType: 'member:updated',
            audience: 'customer',
            memberId: action.memberId,
            memberName: action.updates.name.trim(),
            title: 'Datos actualizados',
            message: 'El comercio actualizó los datos de tu perfil de socio.',
            statusLabel: 'Perfil',
            createdAt: nowIso,
          });
      return attach(res.nextState, [notif]);
    }

    case 'adjustPoints': {
      const prevMember = state.members.find((m) => m.id === action.memberId);
      const res = adjustMemberPoints(state, action.memberId, action.delta, action.reason, nowIso);
      if (res.error) {
        return { ok: false, error: res.error, nextState: state, notifications: [] };
      }
      const updatedMember = res.nextState.members.find((m) => m.id === action.memberId);
      const sign = res.appliedDelta > 0 ? `+${res.appliedDelta}` : `${res.appliedDelta}`;
      const notif = makeNotification({
        eventType: 'points:adjusted',
        audience: 'customer',
        memberId: action.memberId,
        memberName: updatedMember?.name ?? prevMember?.name,
        title: res.appliedDelta > 0 ? '¡Puntos recibidos!' : 'Puntos actualizados',
        message: `Se aplicó un ajuste de ${sign} pts (${action.reason.trim()}). Saldo actual: ${updatedMember?.points ?? 0} pts.`,
        pointsDelta: res.appliedDelta,
        statusLabel: 'Ajuste',
        createdAt: nowIso,
      });
      return attach(res.nextState, [notif], {
        appliedDelta: res.appliedDelta,
        newPoints: updatedMember?.points ?? 0,
      });
    }

    case 'deleteMember': {
      return attach(deleteMemberFromState(state, action.memberId), []);
    }

    case 'awardPoints': {
      const prevMember = state.members.find((m) => m.id === action.memberId);
      const res = awardPurchasePoints(state, action.memberId, action.amount, action.note, nowIso);
      if (res.error) {
        return { ok: false, error: res.error, nextState: state, notifications: [] };
      }
      const updatedMember = res.nextState.members.find((m) => m.id === action.memberId);
      const xpEarned = res.nextState.transactions[0].xpDelta;
      const notif = makeNotification({
        eventType: 'points:awarded',
        audience: 'customer',
        memberId: action.memberId,
        memberName: updatedMember?.name ?? prevMember?.name,
        title: '¡Puntos recibidos!',
        message: `Ganaste ${res.pointsEarned} puntos y ${xpEarned} XP en ${state.config.name}. Saldo actual: ${updatedMember?.points ?? 0} pts.`,
        pointsDelta: res.pointsEarned,
        statusLabel: 'Compra',
        createdAt: nowIso,
      });
      return attach(res.nextState, [notif], {
        pointsEarned: res.pointsEarned,
        xpEarned,
        memberName: updatedMember?.name ?? prevMember?.name,
        newPoints: updatedMember?.points ?? 0,
      });
    }

    case 'reverseTransaction': {
      const targetTx = state.transactions.find((t) => t.id === action.transactionId);
      const res = reverseTransaction(state, action.transactionId, nowIso);
      if (res.error) {
        return { ok: false, error: res.error, nextState: state, notifications: [] };
      }
      const updatedMember = targetTx
        ? res.nextState.members.find((m) => m.id === targetTx.memberId)
        : undefined;
      const notifs = targetTx
        ? [
            makeNotification({
              eventType: 'transaction:reversed',
              audience: 'customer',
              memberId: targetTx.memberId,
              memberName: targetTx.memberName,
              title: 'Movimiento anulado',
              message: `Se anuló "${targetTx.note}". Tu saldo actual es ${updatedMember?.points ?? 0} pts.`,
              pointsDelta: -targetTx.pointsDelta,
              statusLabel: 'Anulación',
              createdAt: nowIso,
            }),
          ]
        : [];
      return attach(res.nextState, notifs);
    }

    case 'requestReward': {
      const res = createRedemptionRequest(state, action.memberId, action.rewardId, nowIso);
      if (res.error || !res.request) {
        return { ok: false, error: res.error, nextState: state, notifications: [] };
      }
      const notif = makeNotification({
        eventType: 'redemption:requested',
        audience: 'owner',
        memberId: res.request.memberId,
        memberName: res.request.memberName,
        title: 'Nuevo canje solicitado',
        message: `${res.request.memberName} solicitó "${res.request.rewardName}" (${res.request.pointsCost} pts).`,
        pointsDelta: -res.request.pointsCost,
        statusLabel: 'Pendiente',
        targetTab: 'cashier',
        createdAt: nowIso,
      });
      return attach(res.nextState, [notif], {
        requestId: res.request.id,
        rewardName: res.request.rewardName,
      });
    }

    case 'resolveRedemption': {
      const target = state.redemptions.find((r) => r.id === action.requestId);
      const res = resolveRedemptionRequest(state, action.requestId, action.decision, nowIso);
      if (res.error || !target) {
        return {
          ok: false,
          error: res.error ?? 'Solicitud no encontrada.',
          nextState: state,
          notifications: [],
        };
      }
      const updatedMember = res.nextState.members.find((m) => m.id === target.memberId);
      const notif =
        action.decision === 'approved'
          ? makeNotification({
              eventType: 'redemption:approved',
              audience: 'customer',
              memberId: target.memberId,
              memberName: target.memberName,
              title: '¡Premio entregado!',
              message: `Recibiste "${target.rewardName}" (-${target.pointsCost} pts). Saldo actual: ${updatedMember?.points ?? 0} pts.`,
              pointsDelta: -target.pointsCost,
              statusLabel: 'Entregado',
              createdAt: nowIso,
            })
          : makeNotification({
              eventType: 'redemption:rejected',
              audience: 'customer',
              memberId: target.memberId,
              memberName: target.memberName,
              title: 'Canje no procesado',
              message: `Tu solicitud de "${target.rewardName}" fue rechazada. Tus puntos siguen disponibles.`,
              statusLabel: 'Rechazado',
              createdAt: nowIso,
            });
      return attach(res.nextState, [notif], { decision: action.decision, rewardName: target.rewardName });
    }

    case 'addReward': {
      const error = rewardLevelError(state, action.reward);
      if (error) return { ok: false, error, nextState: state, notifications: [] };
      const created: Reward = { ...action.reward, minimumLevel: action.reward.minimumLevel ?? 1, id: `rew-user-${crypto.randomUUID()}` };
      return attach({ ...state, rewards: [...state.rewards, created] }, []);
    }

    case 'updateReward': {
      const res = updateRewardInState(state, action.rewardId, action.updates);
      if (res.error) {
        return { ok: false, error: res.error, nextState: state, notifications: [] };
      }
      return attach(res.nextState, []);
    }

    case 'toggleRewardActive': {
      return attach(
        {
          ...state,
          rewards: state.rewards.map((r) =>
            r.id === action.rewardId ? { ...r, active: action.active } : r,
          ),
        },
        [],
      );
    }

    case 'deleteReward': {
      return attach(
        {
          ...state,
          rewards: state.rewards.filter((r) => r.id !== action.rewardId),
        },
        [],
      );
    }

    case 'createPromo': {
      const res = createLimitedPromotion(state, action.input, nowIso);
      if (res.error || !res.promo) {
        return { ok: false, error: res.error, nextState: state, notifications: [] };
      }
      return attach(res.nextState, [], { promoTitle: res.promo.title });
    }

    case 'togglePromoActive': {
      return attach(togglePromotionActive(state, action.promoId, action.active), []);
    }

    case 'reservePromotion': {
      const promo = state.promotions.find((p) => p.id === action.promoId);
      const res = reservePromotionQuota(state, action.promoId, action.input, nowIso);
      if (res.error || !res.reservation) {
        return { ok: false, error: res.error, nextState: state, notifications: [] };
      }
      const notif = makeNotification({
        eventType: 'promo:reserved',
        audience: 'owner',
        memberId: res.reservation.memberId,
        memberName: res.reservation.memberName,
        title: 'Nuevo cupo reservado',
        message: `${res.reservation.memberName} reservó "${promo?.rewardName ?? 'regalo'}" (${res.reservation.code}).`,
        statusLabel: 'Reservado',
        targetTab: 'promotions',
        createdAt: nowIso,
      });
      return attach(res.nextState, [notif], { reservationCode: res.reservation.code });
    }

    case 'redeemReservation': {
      const reservation = state.promoReservations.find((r) => r.id === action.reservationId);
      const promo = reservation
        ? state.promotions.find((p) => p.id === reservation.promoId)
        : undefined;
      const res = redeemPromotionReservation(state, action.reservationId);
      if (res.error || !reservation) {
        return {
          ok: false,
          error: res.error ?? 'Reserva no encontrada.',
          nextState: state,
          notifications: [],
        };
      }
      const notifs = reservation.memberId
        ? [
            makeNotification({
              eventType: 'promo:redeemed',
              audience: 'customer',
              memberId: reservation.memberId,
              memberName: reservation.memberName,
              title: '¡Regalo entregado!',
              message: `Retiraste tu regalo "${promo?.rewardName ?? 'promoción'}" (código ${reservation.code}).`,
              statusLabel: 'Entregado',
              createdAt: nowIso,
            }),
          ]
        : [];
      return attach(res.nextState, notifs);
    }

    case 'addBranch': {
      const res = addBranchInState(state, action.input);
      if (res.error) return { ok: false, error: res.error, nextState: state, notifications: [] };
      return attach(res.nextState, [], {
        branchId: res.branch?.id,
        branchName: res.branch?.name,
      });
    }

    case 'addRegister': {
      const res = addRegisterInState(
        state,
        action.branchId,
        action.name,
        action.passwordHash,
      );
      if (res.error) return { ok: false, error: res.error, nextState: state, notifications: [] };
      return attach(res.nextState, [], {
        registerId: res.register?.id,
        registerName: res.register?.name,
      });
    }

    case 'openRegister': {
      const res = toggleRegisterOpenInState(state, action.registerId, true);
      if (res.error) return { ok: false, error: res.error, nextState: state, notifications: [] };
      return attach(res.nextState, []);
    }

    case 'closeRegister': {
      const res = toggleRegisterOpenInState(state, action.registerId, false);
      if (res.error) return { ok: false, error: res.error, nextState: state, notifications: [] };
      return attach(res.nextState, []);
    }

    case 'setRegisterPassword': {
      const res = setRegisterPasswordInState(
        state,
        action.registerId,
        action.passwordHash,
      );
      if (res.error) return { ok: false, error: res.error, nextState: state, notifications: [] };
      return attach(res.nextState, []);
    }

    case 'toggleBranchOpen': {
      const res = toggleBranchOpenInState(state, action.branchId, action.isOpen);
      if (res.error) return { ok: false, error: res.error, nextState: state, notifications: [] };
      return attach(res.nextState, []);
    }

    case 'toggleRegisterMode': {
      return attach(toggleRegisterModeInState(state, action.registerId), []);
    }

    case 'addStaff': {
      const res = addStaffMemberInState(state, action.input);
      if (res.error) return { ok: false, error: res.error, nextState: state, notifications: [] };
      return attach(res.nextState, [], { staffName: res.staff?.name });
    }

    case 'updateStaffPin': {
      const res = updateStaffPinInState(state, action.staffId, action.newPin);
      if (res.error) return { ok: false, error: res.error, nextState: state, notifications: [] };
      return attach(res.nextState, []);
    }

    case 'removeStaff': {
      return attach(removeStaffMemberInState(state, action.staffId), []);
    }

    case 'selectBusinessType': {
      return attach(switchBusinessTypeInState(state, action.businessType), []);
    }

    case 'applySuggestedRewards': {
      return attach(
        {
          ...state,
          rewards: mergeSuggestedRewards(state.rewards, getStarterRewardsForBusinessType(
            action.businessType,
            state.config.spendPerPoint,
            state.config.rewardReservePercent,
          )),
        },
        [],
      );
    }

    case 'markNotificationsRead': {
      const list = Array.isArray(state.notifications) ? state.notifications : [];
      const nextList = list.map((n) => {
        if (action.role === 'owner' && (n.audience === 'owner' || n.audience === 'both')) {
          return { ...n, readByOwner: true };
        }
        if (
          action.role === 'customer' &&
          (n.audience === 'customer' || n.audience === 'both') &&
          (!action.memberId || !n.memberId || n.memberId === action.memberId)
        ) {
          return { ...n, readByCustomer: true };
        }
        return n;
      });
      return {
        ok: true,
        nextState: { ...state, notifications: nextList },
        notifications: [],
      };
    }

    case 'resetDemo': {
      const currentBusinessId = state.config.businessId ?? DEFAULT_BUSINESS_ID;
      if (currentBusinessId !== DEFAULT_BUSINESS_ID) {
        const clean = createIndependentBusinessState({
          businessId: currentBusinessId,
          businessName: state.config.name,
          ownerName: state.config.ownerName ?? 'Dueño',
          ownerEmail: state.config.ownerEmail ?? '',
          ownerRole: state.config.ownerRole,
          logoUrl: state.config.logoUrl,
          accentColor: state.config.accentColor,
          businessType: state.config.type,
          customBusinessType: state.config.customBusinessType,
          qrBaseUrl: state.config.qrBaseUrl,
        });
        return {
          ok: true,
          nextState: clean,
          notifications: [],
        };
      }
      return {
        ok: true,
        nextState: { ...INITIAL_STATE, notifications: [] },
        notifications: [],
      };
    }
  }
}

const TX_LABELS: Record<TransactionType, string> = {
  earn: 'Compra',
  redeem: 'Canje',
  welcome: 'Bienvenida',
  adjust: 'Ajuste',
  reversal: 'Anulación',
};

export function buildUnifiedMovements(
  state: LoyaltyState,
  options: { memberId?: string; filter?: 'all' | 'earn' | 'redeem' | 'adjust'; search?: string } = {},
): UnifiedMovementItem[] {
  const { memberId, filter = 'all', search = '' } = options;
  const items: UnifiedMovementItem[] = [];

  for (const tx of state.transactions) {
    if (memberId && tx.memberId !== memberId) continue;
    items.push({
      id: `tx:${tx.id}`,
      source: 'transaction',
      transactionId: tx.id,
      memberId: tx.memberId,
      memberName: tx.memberName,
      typeLabel: TX_LABELS[tx.type],
      txType: tx.type,
      note: tx.note,
      amountSpent: tx.amountSpent,
      pointsDelta: tx.pointsDelta,
      statusTag: tx.reversedById ? 'reversed' : undefined,
      createdAt: tx.createdAt,
      canReverse: tx.type !== 'reversal' && !tx.reversedById,
    });
  }

  for (const req of state.redemptions) {
    if (memberId && req.memberId !== memberId) continue;
    if (req.status === 'pending') {
      items.push({
        id: `red-pending:${req.id}`,
        source: 'redemption',
        memberId: req.memberId,
        memberName: req.memberName,
        typeLabel: 'Canje solicitado',
        txType: 'redeem',
        note: `Solicitud pendiente: ${req.rewardName} (${req.pointsCost} pts)`,
        amountSpent: 0,
        pointsDelta: null,
        statusTag: 'pending',
        createdAt: req.createdAt,
        canReverse: false,
      });
    } else if (req.status === 'rejected') {
      items.push({
        id: `red-rejected:${req.id}`,
        source: 'redemption',
        memberId: req.memberId,
        memberName: req.memberName,
        typeLabel: 'Canje rechazado',
        txType: 'redeem',
        note: `Solicitud rechazada: ${req.rewardName}`,
        amountSpent: 0,
        pointsDelta: null,
        statusTag: 'rejected',
        createdAt: req.resolvedAt ?? req.createdAt,
        canReverse: false,
      });
    }
  }

  for (const res of state.promoReservations) {
    if (memberId && res.memberId !== memberId) continue;
    const promo = state.promotions.find((p) => p.id === res.promoId);
    items.push({
      id: `promo:${res.id}`,
      source: 'promo',
      memberId: res.memberId,
      memberName: res.memberName,
      typeLabel: res.status === 'redeemed' ? 'Regalo entregado' : 'Cupo reservado',
      txType: 'redeem',
      note: `${promo?.rewardName ?? 'Promoción'} · Código ${res.code}`,
      amountSpent: 0,
      pointsDelta: null,
      statusTag: res.status,
      createdAt: res.createdAt,
      canReverse: false,
    });
  }

  const q = search.trim().toLowerCase();
  return items
    .filter((item) => {
      if (filter === 'adjust') {
        if (item.txType !== 'adjust' && item.txType !== 'reversal') return false;
      } else if (filter !== 'all' && item.txType !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        item.memberName.toLowerCase().includes(q) ||
        item.note.toLowerCase().includes(q) ||
        item.typeLabel.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
