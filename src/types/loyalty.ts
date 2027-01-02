export type ViewId =
  | 'inicio'
  | 'cashier'
  | 'members'
  | 'rewards'
  | 'promotions'
  | 'registers'
  | 'settings';

export type MemberSegmentFilter =
  | 'all'
  | 'checked_in'
  | 'near_reward'
  | 'whatsapp'
  | 'regulars'
  | 'newcomers'
  | 'at_risk';

export type AppEntryMode =
  | { kind: 'landing' }
  | { kind: 'staff' }
  | { kind: 'customer'; cardCode: string }
  | { kind: 'register' }
  | { kind: 'guest' };

export type CardThemeId = 'bosque' | 'oceano' | 'ciruela' | 'grafito';
export type AppAspectMode = 'dark' | 'color';

export type BusinessType =
  | 'Café'
  | 'Panadería'
  | 'Hamburguesería'
  | 'Heladería'
  | 'Restaurante'
  | 'Tienda'
  | 'Barbería'
  | 'Estética'
  | 'Pizzería'
  | 'Sushi'
  | 'Taquería'
  | 'Ropa y moda'
  | 'Floristería'
  | 'Mascotas'
  | 'Gimnasio'
  | 'Librería'
  | 'Tecnología'
  | 'Cosmética'
  | 'Spa'
  | 'Repostería'
  | 'Bar'
  | 'Lavado de autos'
  | 'Joyería'
  | 'Otro tipo de negocio';

export type BusinessIconKey =
  | 'coffee'
  | 'croissant'
  | 'sandwich'
  | 'ice-cream'
  | 'utensils'
  | 'shopping-bag'
  | 'scissors'
  | 'sparkles'
  | 'pizza'
  | 'fish'
  | 'flame'
  | 'shirt'
  | 'flower'
  | 'paw'
  | 'dumbbell'
  | 'book'
  | 'smartphone'
  | 'droplets'
  | 'heart'
  | 'cake'
  | 'wine'
  | 'car'
  | 'gem'
  | 'store';

export interface CardThemeSpec {
  id: CardThemeId;
  label: string;
  gradient: string;
  accentHex: string;
  barHex: string;
  waveOpacity: number;
}

export interface Profitability {
  ticket: number;
  variableCost: number;
  marginPercent: number;
  costs: Record<string, number>;
}

export interface BusinessConfig {
  profitability?: Profitability;
  businessId?: string;
  plan?: import('../utils/plans.ts').BusinessPlanId;
  name: string;
  shortDescription?: string;
  ownerName?: string;
  ownerEmail?: string;
  ownerRole?: string;
  logoUrl?: string;
  accentColor?: string;
  aspectMode?: AppAspectMode;
  type: BusinessType;
  customBusinessType?: string;
  currencySymbol: string;
  currencyCode: string;
  /** Amount per full block, retained under the original storage key. */
  spendPerPoint: number;
  pointsPerBlock?: number;
  xpPerBlock?: number;
  welcomePoints: number;
  doublePointsActive: boolean;
  theme: CardThemeId;
  rewardReservePercent: number;
  cashierPin: string;
  requirePinInCashier: boolean;
  qrBaseUrl: string;
  locationUrl?: string;
  referralInviterPoints?: number;
  referralFriendPoints?: number;
  storageMode: 'local' | 'php';
  phpApiUrl: string;
}

export interface Member {
  id: string;
  code: string;
  cardLastFour: string;
  name: string;
  phone: string;
  passwordHash?: string;
  referredByCode?: string;
  email?: string;
  birthday?: string;
  avatarUrl?: string;
  googleAuth?: boolean;
  googleSub?: string;
  points: number;
  totalEarned: number;
  totalSpent: number;
  visits: number;
  checkedIn: boolean;
  checkedInAt?: string;
  whatsappOptIn: boolean;
  joinedAt: string;
  lastVisitAt: string;
}

export interface Reward {
  minimumLevel?: number;
  id: string;
  name: string;
  description: string;
  pointsCost: number;
  levelLabel: string;
  imageUrl?: string;
  estimatedCost: number;
  active: boolean;
}

export type TransactionType = 'earn' | 'redeem' | 'welcome' | 'adjust' | 'reversal';

export interface Transaction {
  /** Absent on receipts from before the XP progression was introduced. */
  xpDelta?: number;
  levelUps?: number[];
  reachedLevel?: number;
  id: string;
  branchId?: string;
  registerId?: string;
  memberId: string;
  memberName: string;
  type: TransactionType;
  amountSpent: number;
  pointsDelta: number;
  note: string;
  createdAt: string;
  reversedById?: string;
  reversesId?: string;
}

export type RedemptionStatus = 'pending' | 'approved' | 'rejected';

export interface RedemptionRequest {
  /** Level at request time, independent of later catalog edits. */
  minimumLevel?: number;
  id: string;
  memberId: string;
  memberName: string;
  rewardId: string;
  rewardName: string;
  pointsCost: number;
  status: RedemptionStatus;
  createdAt: string;
  resolvedAt?: string;
}

export interface Branch {
  id: string;
  name: string;
  address?: string;
  isOpen?: boolean;
}

export interface RegisterStation {
  id: string;
  branchId: string;
  name: string;
  code: string;
  isOpen: boolean;
  mode: 'live' | 'test';
  passwordHash?: string;
  hasPassword?: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  role: 'Dueño' | 'Cajero';
  pin: string;
  active: boolean;
}

export interface LimitedPromotion {
  id: string;
  title: string;
  rewardName: string;
  description?: string;
  imageUrl?: string;
  totalQuota: number | null;
  reservedCount: number;
  redeemedCount: number;
  active: boolean;
  createdAt: string;
}

export interface PromoReservation {
  id: string;
  promoId: string;
  memberId?: string;
  memberName: string;
  phone: string;
  code: string;
  status: 'reserved' | 'redeemed';
  createdAt: string;
}

export interface MonthlyMetricPoint {
  month: string;
  repeatRate: number;
  avgTicket: number;
  redemptions: number;
}

export interface WhatsAppTemplate {
  id: 'welcome' | 'near_reward' | 'birthday' | 'winback';
  title: string;
  timing: string;
  body: string;
}

export type NotificationAudience = 'owner' | 'customer' | 'both';

export type NotificationEventType =
  | 'redemption:requested'
  | 'redemption:approved'
  | 'redemption:rejected'
  | 'points:awarded'
  | 'points:adjusted'
  | 'transaction:reversed'
  | 'checkin:updated'
  | 'member:registered'
  | 'member:updated'
  | 'promo:reserved'
  | 'promo:redeemed'
  | 'promo:created'
  | 'reward:updated'
  | 'config:updated';

export interface AppNotification {
  id: string;
  eventType: NotificationEventType;
  audience: NotificationAudience;
  memberId?: string;
  memberName?: string;
  title: string;
  message: string;
  pointsDelta?: number;
  statusLabel?: string;
  targetTab?: ViewId;
  createdAt: string;
  readByOwner?: boolean;
  readByCustomer?: boolean;
}

export interface LoyaltyState {
  config: BusinessConfig;
  members: Member[];
  rewards: Reward[];
  transactions: Transaction[];
  redemptions: RedemptionRequest[];
  monthlyHistory: MonthlyMetricPoint[];
  branches: Branch[];
  registers: RegisterStation[];
  staffMembers: StaffMember[];
  promotions: LimitedPromotion[];
  promoReservations: PromoReservation[];
  notifications?: AppNotification[];
  activeMemberId: string;
  activeRegisterId?: string;
}

export interface CustomerBusinessMembership {
  businessId: string;
  businessName: string;
  businessType: string;
  businessIcon: BusinessIconKey;
  logoUrl?: string;
  accentColor: string;
  aspectMode: 'dark' | 'color';
  memberId: string;
  cardCode: string;
  points: number;
  visits: number;
  unlockedRewardsCount: number;
  isCurrent: boolean;
}

