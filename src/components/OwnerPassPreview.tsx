import type { CSSProperties } from 'react';
import { Gift, Sparkle } from 'lucide-react';
import { BUSINESS_TYPE_PRESETS } from '../data/seed';
import type { BusinessType } from '../types/loyalty';
import { BUSINESS_ICONS } from './LiquidCard';
import { PREVIEW_INDUSTRIES } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/catalog';
import './OwnerPassPreview.css';

export function PassWave() {
  return (
    <svg aria-hidden="true" className="ap-pass-wave" viewBox="0 0 420 265" fill="none">
      {Array.from({ length: 31 }, (_, i) =>
        <path key={i} d={`M-10 ${95 + i * 6} C 190 ${330 - i * 3}, 245 ${-110 + i * 11}, 435 ${92 + i * 5}`}/>
      )}
    </svg>
  );
}

interface PassProps {
  businessType: BusinessType;
  name: string;
  color?: string;
}

// The pass is an illustration. It never reads a customer or an account balance.
export function OwnerPassPreview({ businessType, name, color }: PassProps) {
  const preset = BUSINESS_TYPE_PRESETS[businessType];
  const Icon = BUSINESS_ICONS[preset.icon];
  const example = PREVIEW_INDUSTRIES.find(item => item.businessType === businessType)!;
  const { points } = example;
  const nextReward = preset.rewards.find(reward => reward.pointsCost > points) ?? preset.rewards[preset.rewards.length - 1];
  const goal = nextReward.pointsCost;
  const title = name.trim() || example.businessName;
  return (
    <figure className="ap-pass" style={{ '--pass-color': color ?? '#006bc9' } as CSSProperties}>
      <div className="ap-pass-stack" aria-hidden="true">
        <div className="ap-pass-front">
          <PassWave />
          <div className="ap-pass-brand">
            <i><Icon /></i><strong>{title}</strong>
            <Sparkle className="ap-pass-star" fill="currentColor" />
          </div>
          <div className="ap-pass-score">
            <span>{points}</span> de {goal} puntos
          </div>
          <div className="ap-pass-bar"><span style={{ width: 100 * points / goal + '%' }} /></div>
        </div>
        <div className="ap-pass-ticket">
          <i><Gift /></i>
          <div><small>Próximo premio</small><strong>{nextReward.name}</strong></div>
        </div>
      </div>
      <figcaption>Vista previa de tu tarjeta digital</figcaption>
    </figure>
  );
}
