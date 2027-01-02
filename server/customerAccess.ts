import type { AppNotification, BusinessConfig, LoyaltyState, Member } from '../src/types/loyalty.ts';
import type { RealtimeAction } from '../src/utils/realtimeLogic.ts';

export type TenantViewer = { role: 'owner' } | { role: 'customer'; memberId: string };

function publicBusinessConfig(config: BusinessConfig): BusinessConfig {
  return {
    businessId: config.businessId,
    plan: config.plan,
    name: config.name,
    shortDescription: config.shortDescription,
    logoUrl: config.logoUrl,
    accentColor: config.accentColor,
    aspectMode: config.aspectMode,
    type: config.type,
    customBusinessType: config.customBusinessType,
    currencySymbol: config.currencySymbol,
    currencyCode: config.currencyCode,
    spendPerPoint: config.spendPerPoint,
    pointsPerBlock: config.pointsPerBlock,
    xpPerBlock: config.xpPerBlock,
    welcomePoints: config.welcomePoints,
    doublePointsActive: config.doublePointsActive,
    theme: config.theme,
    qrBaseUrl: config.qrBaseUrl,
    locationUrl: config.locationUrl,
    referralInviterPoints: config.referralInviterPoints,
    referralFriendPoints: config.referralFriendPoints,
    rewardReservePercent: 0,
    cashierPin: '',
    requirePinInCashier: false,
    storageMode: 'local',
    phpApiUrl: '',
  };
}

function withoutMemberPassword({ passwordHash: _passwordHash, ...member }: Member): Member {
  return member;
}

export function projectTenantNotifications(
  notifications: AppNotification[] | undefined,
  viewer?: TenantViewer,
): AppNotification[] {
  const list = notifications ?? [];
  if (viewer?.role === 'owner') {
    return list.filter(({ audience }) => audience === 'owner' || audience === 'both');
  }
  if (viewer?.role !== 'customer') return [];

  return list.filter(({ audience, memberId }) => (
    memberId === viewer.memberId && (audience === 'customer' || audience === 'both')
  ));
}

export function projectTenantState(state: LoyaltyState, viewer?: TenantViewer): LoyaltyState {
  if (viewer?.role === 'owner') {
    return {
      ...state,
      members: state.members.map(withoutMemberPassword),
      registers: state.registers.map(({ passwordHash, ...reg }) => ({
        ...reg,
        hasPassword: Boolean(passwordHash),
      })),
      notifications: projectTenantNotifications(state.notifications, viewer),
    };
  }

  const member = viewer?.role === 'customer'
    ? state.members.find(({ id }) => id === viewer.memberId)
    : undefined;
  const memberId = member?.id;
  return {
    config: publicBusinessConfig(state.config),
    members: member ? [withoutMemberPassword(member)] : [],
    rewards: state.rewards.filter(({ active }) => active).map((reward) => ({
      ...reward,
      estimatedCost: 0,
    })),
    transactions: memberId ? state.transactions.filter((entry) => entry.memberId === memberId) : [],
    redemptions: memberId ? state.redemptions.filter((entry) => entry.memberId === memberId) : [],
    monthlyHistory: [],
    branches: [],
    registers: [],
    staffMembers: [],
    promotions: state.promotions.filter(({ active }) => active),
    promoReservations: memberId
      ? state.promoReservations.filter((entry) => entry.memberId === memberId)
      : [],
    notifications: memberId ? projectTenantNotifications(state.notifications, viewer) : [],
    activeMemberId: memberId ?? '',
  };
}

export function customerActionAllowed(action: RealtimeAction, memberId?: string): boolean {
  if (action.type === 'registerMember') {
    return !memberId && Boolean(action.input) && !action.input.googleAuth;
  }
  if (!memberId) return false;

  switch (action.type) {
    case 'toggleCheckIn':
    case 'requestReward':
      return action.memberId === memberId;
    case 'updateMember':
      return action.source === 'customer' && action.memberId === memberId;
    case 'reservePromotion':
      return action.input?.memberId === memberId;
    case 'markNotificationsRead':
      return action.role === 'customer' && action.memberId === memberId;
    default:
      return false;
  }
}
