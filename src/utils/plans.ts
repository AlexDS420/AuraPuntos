import { maxLevel } from './rewardLevels.ts';
import type { LandingPlanId } from './landingLogic.ts';

export type BusinessPlanId = LandingPlanId;

export interface PlanUpgradeRequest {
  id: string;
  businessId: string;
  currentPlan: BusinessPlanId;
  requestedPlan: BusinessPlanId;
  status: 'pending' | 'approved' | 'rejected' | 'superseded';
  createdAt: string;
  resolvedAt: string | null;
}

const PLAN_RANK: Record<BusinessPlanId, number> = { inicial: 0, negocio: 1, multisucursal: 2 };

export function isBusinessPlanId(value: unknown): value is BusinessPlanId {
  return typeof value === 'string' && Object.hasOwn(PLAN_RANK, value);
}

export function planIncludes(plan: BusinessPlanId, requiredPlan: BusinessPlanId): boolean {
  return PLAN_RANK[plan] >= PLAN_RANK[requiredPlan];
}

export function getPlanDetails(plan: BusinessPlanId = 'inicial') {
  const business = planIncludes(plan, 'negocio');
  const multipleBranches = planIncludes(plan, 'multisucursal');
  return {
    plan,
    limits: {
      members: business ? null : 50,
      rewards: maxLevel(plan),
      branches: multipleBranches ? null : 1,
      registers: multipleBranches ? null : 1,
    },
    features: {
      promotions: business,
      customerGoogle: business,
      whatsApp: business,
      customLogo: business,
      liveAlerts: business,
      team: multipleBranches,
      csv: multipleBranches,
      branchMetrics: multipleBranches,
    },
  };
}
