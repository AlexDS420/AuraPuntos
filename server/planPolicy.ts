import { maxLevel } from '../src/utils/rewardLevels.ts';
import type { AppNotification, LoyaltyState, Transaction } from '../src/types/loyalty.ts';
import type { RealtimeAction } from '../src/utils/realtimeLogic.ts';
import { getPlanDetails, type BusinessPlanId } from '../src/utils/plans.ts';
import { projectTenantNotifications, projectTenantState, type TenantViewer } from './customerAccess.ts';

interface PlanDenial {
  error: string;
  requiredPlan?: Exclude<BusinessPlanId, 'inicial'>;
}

export function checkPlanAction(state: LoyaltyState, action: RealtimeAction): PlanDenial | undefined {
  const details = getPlanDetails(state.config.plan);
  const { limits, features } = details;

  if (details.plan === 'inicial') {
    const minimum = action.type === 'addReward' ? action.reward?.minimumLevel
      : action.type === 'updateReward' ? action.updates?.minimumLevel
      : action.type === 'requestReward' ? state.rewards.find(r => r.id === action.rewardId)?.minimumLevel
      : undefined;
    if (minimum && minimum > maxLevel(details.plan)) {
      return { error: 'El plan Inicial permite premios hasta el nivel 5.', requiredPlan: 'negocio' };
    }
  }
  if (action.type === 'registerMember' && limits.members !== null && state.members.length >= limits.members) {
    return { error: 'Alcanzaste las 50 tarjetas del plan Inicial. Solicita el plan Negocio para registrar más clientes.', requiredPlan: 'negocio' };
  }
  if (!features.whatsApp && (action.type === 'registerMember' && action.input?.whatsappOptIn ||
    action.type === 'updateMember' && action.updates?.whatsappOptIn &&
      !state.members.some((member) => member.id === action.memberId && member.whatsappOptIn))) {
    return { error: 'El registro de consentimiento para WhatsApp requiere el plan Negocio.', requiredPlan: 'negocio' };
  }
  if (!features.customLogo && action.type === 'updateConfig' && action.partial?.logoUrl) {
    return { error: 'El logo propio está disponible desde el plan Negocio.', requiredPlan: 'negocio' };
  }
  if (!features.promotions && (action.type === 'createPromo' || action.type === 'reservePromotion' ||
    (action.type === 'togglePromoActive' && action.active))) {
    return { error: 'Las promociones con reserva requieren el plan Negocio.', requiredPlan: 'negocio' };
  }
  const usesUnlimitedQuota = (action.type === 'createPromo' && action.input.totalQuota === null) ||
    ((action.type === 'reservePromotion' || (action.type === 'togglePromoActive' && action.active)) &&
      state.promotions.some((promo) => promo.id === action.promoId && promo.totalQuota === null));
  if (usesUnlimitedQuota && details.plan !== 'multisucursal') {
    return { error: 'El cupo ilimitado por promoción requiere el plan Multi-sucursal.', requiredPlan: 'multisucursal' };
  }
  if (!features.team && (action.type === 'addStaff' || action.type === 'updateStaffPin')) {
    return { error: 'Los perfiles de equipo con PIN requieren el plan Multi-sucursal.', requiredPlan: 'multisucursal' };
  }
  if (action.type === 'addBranch' && limits.branches !== null && state.branches.length >= limits.branches) {
    return { error: 'Agregar otra sucursal requiere el plan Multi-sucursal.', requiredPlan: 'multisucursal' };
  }
  if (action.type === 'addRegister' && limits.registers !== null &&
    (state.registers.length >= limits.registers || action.branchId !== state.branches[0]?.id)) {
    return { error: 'Agregar otra caja requiere el plan Multi-sucursal.', requiredPlan: 'multisucursal' };
  }
  if (!features.branchMetrics && (
    action.type === 'toggleBranchOpen' && action.isOpen && action.branchId !== state.branches[0]?.id ||
    (action.type === 'openRegister' || action.type === 'toggleRegisterMode' || action.type === 'setRegisterPassword') &&
      action.registerId !== state.registers[0]?.id
  )) {
    return { error: 'El acceso a sucursales y cajas adicionales requiere el plan Multi-sucursal.', requiredPlan: 'multisucursal' };
  }
  return undefined;
}

export function checkPlanResult(current: LoyaltyState, next: LoyaltyState): PlanDenial | undefined {
  const { limits } = getPlanDetails(current.config.plan);
  // Keep pre-existing rows intact after a downgrade, but don't allow adding more.
  if (limits.rewards !== null && next.rewards.length > Math.max(limits.rewards, current.rewards.length)) {
    return { error: 'Cada plan permite hasta cuatro premios. Elimina uno antes de agregar otro.' };
  }
  return undefined;
}

export function projectPlanState(state: LoyaltyState, viewer?: TenantViewer): LoyaltyState {
  const { plan, limits, features } = getPlanDetails(state.config.plan);
  const projected = projectTenantState(state, viewer);
  const registers = limits.registers === null ? projected.registers : projected.registers.slice(0, limits.registers);
  // Keep restricted resources in storage so an upgrade restores them, including existing reservations.
  const promotions = features.promotions ? projected.promotions.map((promo) =>
    plan !== 'multisucursal' && promo.totalQuota === null ? { ...promo, active: false } : promo,
  ) : [];
  return {
    ...projected,
    config: {
      ...projected.config,
      plan,
      logoUrl: features.customLogo ? projected.config.logoUrl : undefined,
    },
    members: (limits.members === null ? projected.members : projected.members.slice(0, limits.members))
      .map(({ googleSub: _googleSub, ...member }) => member),
    rewards: limits.rewards === null ? projected.rewards : projected.rewards.slice(0, limits.rewards),
    branches: limits.branches === null ? projected.branches : projected.branches.slice(0, limits.branches),
    registers,
    activeRegisterId: limits.registers === 1
      ? registers.find((register) => register.isOpen)?.id : projected.activeRegisterId,
    staffMembers: features.team ? projected.staffMembers : [],
    promotions,
    promoReservations: features.promotions ? projected.promoReservations : [],
    notifications: features.liveAlerts ? projected.notifications : [],
  };
}

export function projectPlanNotifications(state: LoyaltyState, notifications: AppNotification[] | undefined, viewer?: TenantViewer) {
  return getPlanDetails(state.config.plan).features.liveAlerts
    ? projectTenantNotifications(notifications, viewer)
    : [];
}

export function summarizeBranchSales(branches: LoyaltyState['branches'], transactions: Transaction[]) {
  const totals = new Map(branches.map((branch) => [branch.id, { branchId: branch.id, name: branch.name, sales: 0, spend: 0, points: 0 }]));
  const unassigned = { sales: 0, spend: 0, points: 0 };
  for (const transaction of transactions) {
    if (transaction.type !== 'earn' || transaction.reversedById) continue;
    const total = (transaction.branchId && totals.get(transaction.branchId)) || unassigned;
    total.sales += 1;
    total.spend = Math.round((total.spend + transaction.amountSpent) * 100) / 100;
    total.points += transaction.pointsDelta;
  }
  return { branches: [...totals.values()], unassignedSales: unassigned.sales, unassigned };
}
