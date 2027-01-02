import { highestReached, levelProgress, purchasePoints, claimedLevels, publishedRewards } from '../utils/rewardLevels';
import type { CSSProperties, ReactNode } from 'react';
import { ChevronRight, Gift, Sparkle, type LucideIcon } from 'lucide-react';
import type { BusinessConfig, LoyaltyState, Member } from '../types/loyalty';
import { CARD_THEMES, getBusinessTypePreset } from '../data/seed';
import { getNextRewardProgress } from '../utils/loyaltyLogic';
import { normalizeAccentColor } from '../utils/paletteLogic';
import { BUSINESS_ICONS } from './LiquidCard';
import { PassWave } from './OwnerPassPreview';

interface DashboardPassProps {
  config: BusinessConfig;
  value: number | string;
  label: string;
  progress?: number;
  ticketLabel: string;
  ticketValue: string;
  ticketIcon?: LucideIcon;
  onTicketClick?: () => void;
  caption?: ReactNode;
  color?: string;
}

// The settings preview must use the same balance, card finish and next reward as the wallet.
export function customerPassDetails(state: LoyaltyState, member?: Member) {
  const { config, rewards, redemptions, transactions } = state;
  const claimed = member ? claimedLevels(state, member.id) : new Set<number>();
  const pending = member
    ? redemptions.filter(r => r.memberId === member.id && r.status === 'pending')
    : [];
  const pendingIds = new Set(pending.map(r => r.rewardId));
  const reservedPoints = pending.reduce((sum, r) => sum + r.pointsCost, 0);
  const availablePoints = member ? Math.max(0, member.points - reservedPoints) : config.welcomePoints;
  const progress = levelProgress(member ? purchasePoints(transactions).get(member.id) ?? 0 : 0, config.plan);
  const highest = member ? Math.max(progress.level, highestReached(transactions, member.id)) : progress.level;
  const rewardProgress = getNextRewardProgress(
    availablePoints, highest > progress.level || claimed.has(progress.level) ? [] : publishedRewards(rewards).filter(reward => reward.minimumLevel === progress.level),
  );
  const { targetReward, progressPercent, pointsMissing } = rewardProgress;
  const passProps: DashboardPassProps = {
    config,
    color: config.theme !== 'grafito'
      ? CARD_THEMES[config.theme]?.accentHex
      : config.aspectMode === 'color' ? normalizeAccentColor(config.accentColor) : undefined,
    value: availablePoints,
    label: targetReward && pointsMissing
      ? `de ${targetReward.pointsCost} ${targetReward.pointsCost === 1 ? 'punto' : 'puntos'}`
      : availablePoints === 1 ? 'punto' : 'puntos',
    progress: targetReward ? progressPercent : undefined,
    ticketLabel: targetReward
      ? pointsMissing ? 'Próximo premio' : 'Premio disponible'
      : reservedPoints ? 'Canje en caja' : 'Por cada compra',
    ticketValue: targetReward?.name ?? (reservedPoints
      ? 'Ver mis solicitudes'
      : `${config.doublePointsActive ? '2 puntos' : '1 punto'} por ${config.currencySymbol} ${config.spendPerPoint}`),
  };
  return { passProps, highest, progress, rewardProgress, availablePoints, reservedPoints, pendingIds, claimed };
}

export function DashboardPass({
  config, value, label, progress, ticketLabel, ticketValue,
  ticketIcon: TicketIcon = Gift, onTicketClick, caption, color = '#006bc9',
}: DashboardPassProps) {
  const Icon = BUSINESS_ICONS[getBusinessTypePreset(config.type).icon];
  const ticket = <>
    <i><TicketIcon aria-hidden="true" /></i>
    <span><small>{ticketLabel}</small><strong>{ticketValue}</strong></span>
    {onTicketClick && <ChevronRight size={17} aria-hidden="true" />}
  </>;
  return (
    <figure className="ap-pass dashboard-pass" style={{ '--pass-color': color } as CSSProperties}>
      <div className="ap-pass-stack">
        <div className="ap-pass-front">
          <PassWave />
          <div className="ap-pass-brand">
            <i>{config.logoUrl
              ? <img alt="" src={config.logoUrl} width="48" height="48" />
              : <Icon aria-hidden="true" />}</i>
            <strong title={config.name}>{config.name}</strong>
            <Sparkle className="ap-pass-star" fill="currentColor" aria-hidden="true" />
          </div>
          <div className="ap-pass-score" data-long={String(value).length > 6}>
            <span>{value}</span> {label}
          </div>
          {progress !== undefined && (
            <div className="ap-pass-bar" aria-hidden="true">
              <span style={{ width: Math.min(100, Math.max(0, progress)) + '%' }} />
            </div>
          )}
        </div>
        {onTicketClick
          ? <button type="button" className="ap-pass-ticket" onClick={onTicketClick}>{ticket}</button>
          : <div className="ap-pass-ticket">{ticket}</div>}
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
