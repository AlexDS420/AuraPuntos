import type { AppNotification, LoyaltyState, Transaction } from '../src/types/loyalty.ts';
import type { RealtimeAction } from '../src/utils/realtimeLogic.ts';
import { getPlanDetails, type BusinessPlanId } from '../src/utils/plans.ts';
import { projectTenantNotifications, projectTenantState, type TenantViewer } from './customerAccess.ts';

interface PlanDenial {
  error: string;
  requiredPlan: Exclude<BusinessPlanId, 'inicial'>;
}

export function checkPlanAction(state: LoyaltyState, action: RealtimeAction): PlanDenial | undefined {
  const { limits, features } = getPlanDetails(state.config.plan);

  if (action.type === 'registerMember' && limits.members !== null && state.members.length >= limits.members) {
    return { error: 'Alcanzaste las 150 tarjetas del plan Inicial. Solicita el plan Negocio para registrar más clientes.', requiredPlan: 'negocio' };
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
    action.type === 'openRegister' && action.registerId !== state.registers[0]?.id
  )) {
    return { error: 'El acceso a sucursales y cajas adicionales requiere el plan Multi-sucursal.', requiredPlan: 'multisucursal' };
  }
  return undefined;
}

export function checkPlanResult(current: LoyaltyState, next: LoyaltyState): PlanDenial | undefined {
  const { limits } = getPlanDetails(current.config.plan);
  // Accounts previously on a larger plan can edit or remove existing rewards.
  if (limits.rewards !== null && next.rewards.length > Math.max(limits.rewards, current.rewards.length)) {
    return { error: 'El plan Inicial permite hasta cuatro premios. Solicita el plan Negocio para agregar más.', requiredPlan: 'negocio' };
  }
  return undefined;
}

export function projectPlanState(state: LoyaltyState, viewer?: TenantViewer): LoyaltyState {
  const { plan, features } = getPlanDetails(state.config.plan);
  const projected = projectTenantState(state, viewer);
  return {
    ...projected,
    config: {
      ...projected.config,
      plan,
      logoUrl: features.customLogo ? projected.config.logoUrl : undefined,
    },
    members: projected.members.map(({ googleSub: _googleSub, ...member }) => member),
    promotions: features.promotions || viewer?.role === 'owner' ? projected.promotions : [],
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
  let unassignedSales = 0;
  for (const transaction of transactions) {
    if (transaction.type !== 'earn' || transaction.reversedById) continue;
    const total = transaction.branchId ? totals.get(transaction.branchId) : undefined;
    if (!total) {
      unassignedSales += 1;
      continue;
    }
    total.sales += 1;
    total.spend += transaction.amountSpent;
    total.points += transaction.pointsDelta;
  }
  return { branches: [...totals.values()], unassignedSales };
}
