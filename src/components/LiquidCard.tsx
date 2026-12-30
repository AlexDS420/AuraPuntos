import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Cake,
  Car,
  Check,
  Clock3,
  Coffee,
  Copy,
  Croissant,
  Droplets,
  Dumbbell,
  Fish,
  Flame,
  Flower2,
  Gem,
  Heart,
  IceCreamCone,
  PawPrint,
  Pizza,
  Sandwich,
  Scissors,
  Shirt,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Utensils,
  Wine,
  Zap,
} from 'lucide-react';
import { BUSINESS_TYPE_PRESETS, CARD_THEMES } from '../data/seed';
import { BusinessConfig, BusinessIconKey, CardThemeId, Member, Reward } from '../types/loyalty';
import { getNextRewardProgress } from '../utils/loyaltyLogic';
import {
  getContrastTextHex,
  hexToRgb,
  normalizeAccentColor,
} from '../utils/paletteLogic';

export const BUSINESS_ICONS: Record<BusinessIconKey, React.ComponentType<{ className?: string }>> = {
  coffee: Coffee,
  croissant: Croissant,
  sandwich: Sandwich,
  'ice-cream': IceCreamCone,
  utensils: Utensils,
  'shopping-bag': ShoppingBag,
  scissors: Scissors,
  sparkles: Sparkles,
  pizza: Pizza,
  fish: Fish,
  flame: Flame,
  shirt: Shirt,
  flower: Flower2,
  paw: PawPrint,
  dumbbell: Dumbbell,
  book: BookOpen,
  smartphone: Smartphone,
  droplets: Droplets,
  heart: Heart,
  cake: Cake,
  wine: Wine,
  car: Car,
  gem: Gem,
  store: Store,
};

interface MinimalThemePalette {
  surfaceBg: string;
  tileBg: string;
  tileBorder: string;
  ink: string;
  inkMuted: string;
  inkSoft: string;
  trackBg: string;
  accentHex: string;
  drawerBg: string;
  drawerText: string;
  ringColor: string;
  baseBorder: string;
}

const MINIMAL_PALETTES: Record<CardThemeId, MinimalThemePalette> = {
  grafito: {
    surfaceBg: 'linear-gradient(180deg, #242426 0%, #1b1b1d 100%)',
    tileBg: 'rgba(255, 255, 255, 0.075)',
    tileBorder: 'rgba(255, 255, 255, 0.08)',
    ink: '#fafafa',
    inkMuted: 'rgba(250, 250, 250, 0.62)',
    inkSoft: 'rgba(250, 250, 250, 0.85)',
    trackBg: 'rgba(255, 255, 255, 0.1)',
    accentHex: '#e6192e',
    drawerBg: '#e6192e',
    drawerText: '#ffffff',
    ringColor: 'rgba(230, 25, 46, 0.85)',
    baseBorder: 'rgba(255, 255, 255, 0.1)',
  },
  bosque: {
    surfaceBg: 'linear-gradient(168deg, #16362e 0%, #0d211c 100%)',
    tileBg: 'rgba(255, 255, 255, 0.085)',
    tileBorder: 'rgba(255, 255, 255, 0.08)',
    ink: '#fafafa',
    inkMuted: 'rgba(250, 250, 250, 0.62)',
    inkSoft: 'rgba(250, 250, 250, 0.85)',
    trackBg: 'rgba(255, 255, 255, 0.1)',
    accentHex: '#6ee7b7',
    drawerBg: '#6ee7b7',
    drawerText: '#062019',
    ringColor: 'rgba(110, 231, 183, 0.85)',
    baseBorder: 'rgba(255, 255, 255, 0.1)',
  },
  oceano: {
    surfaceBg: 'linear-gradient(168deg, #132c44 0%, #0a1828 100%)',
    tileBg: 'rgba(255, 255, 255, 0.085)',
    tileBorder: 'rgba(255, 255, 255, 0.08)',
    ink: '#fafafa',
    inkMuted: 'rgba(250, 250, 250, 0.62)',
    inkSoft: 'rgba(250, 250, 250, 0.85)',
    trackBg: 'rgba(255, 255, 255, 0.1)',
    accentHex: '#7dd3fc',
    drawerBg: '#7dd3fc',
    drawerText: '#082032',
    ringColor: 'rgba(125, 211, 252, 0.85)',
    baseBorder: 'rgba(255, 255, 255, 0.1)',
  },
  ciruela: {
    surfaceBg: 'linear-gradient(168deg, #2f1b33 0%, #1b0f1f 100%)',
    tileBg: 'rgba(255, 255, 255, 0.085)',
    tileBorder: 'rgba(255, 255, 255, 0.08)',
    ink: '#fafafa',
    inkMuted: 'rgba(250, 250, 250, 0.62)',
    inkSoft: 'rgba(250, 250, 250, 0.85)',
    trackBg: 'rgba(255, 255, 255, 0.1)',
    accentHex: '#e9d5ff',
    drawerBg: '#e9d5ff',
    drawerText: '#220d26',
    ringColor: 'rgba(233, 213, 255, 0.85)',
    baseBorder: 'rgba(255, 255, 255, 0.1)',
  },
};

interface LiquidCardProps {
  config: BusinessConfig;
  member: Member;
  rewards: Reward[];
  compact?: boolean;
  highlightBadge?: string;
}

export function LiquidCard({
  config,
  member,
  rewards,
  compact = false,
  highlightBadge,
}: LiquidCardProps) {
  const theme = CARD_THEMES[config.theme] ?? CARD_THEMES.grafito;
  const basePalette = MINIMAL_PALETTES[theme.id] ?? MINIMAL_PALETTES.grafito;
  const customAccent = normalizeAccentColor(config.accentColor);
  const { r, g, b } = hexToRgb(customAccent);
  const isColorDefault = config.aspectMode === 'color' && theme.id === 'grafito';
  const contrastInk = getContrastTextHex(customAccent);
  const isLightAccent = contrastInk === '#111113';

  const palette: MinimalThemePalette =
    theme.id === 'grafito'
      ? isColorDefault
        ? {
            surfaceBg: 'var(--brand-fill-gradient)',
            tileBg: 'var(--brand-fill-tile)',
            tileBorder: 'var(--brand-fill-tile-border)',
            ink: 'var(--brand-fill-ink)',
            inkMuted: 'var(--brand-fill-ink-muted)',
            inkSoft: 'var(--brand-fill-ink-soft)',
            trackBg: isLightAccent ? 'rgba(17, 17, 19, 0.14)' : 'rgba(255, 255, 255, 0.22)',
            accentHex: 'var(--brand-fill-ink)',
            drawerBg: 'var(--brand-card-drawer-bg)',
            drawerText: 'var(--brand-card-drawer-text)',
            ringColor: 'var(--brand-fill-edge)',
            baseBorder: 'var(--brand-fill-border)',
          }
        : {
            ...basePalette,
            accentHex: customAccent,
            drawerBg: customAccent,
            drawerText: contrastInk,
            ringColor: `rgba(${r}, ${g}, ${b}, 0.85)`,
          }
      : basePalette;
  const preset =
    BUSINESS_TYPE_PRESETS[config.type] ?? BUSINESS_TYPE_PRESETS['Otro tipo de negocio'];
  const BusinessIcon = BUSINESS_ICONS[preset.icon] ?? Store;
  const categoryLabel =
    config.type === 'Otro tipo de negocio' && config.customBusinessType?.trim()
      ? config.customBusinessType.trim()
      : config.type;
  const progress = getNextRewardProgress(member.points, rewards);

  const [isHovered, setIsHovered] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyCode = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(member.code);
      }
      setCopiedCode(true);
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  };

  const statusLabel = highlightBadge
    ? highlightBadge
    : member.checkedIn
    ? 'En el mostrador'
    : config.doublePointsActive
    ? 'Puntos dobles 2×'
    : 'Tarjeta activa';

  const secondLayerMessage = progress.isUnlocked
    ? `Listo para canjear: ${progress.targetReward?.name ?? 'premio disponible'}`
    : progress.targetReward
    ? `Faltan ${progress.pointsMissing} ${
        progress.pointsMissing === 1 ? 'punto' : 'puntos'
      } para ${progress.targetReward.name}`
    : `${config.currencySymbol} ${config.spendPerPoint} = 1 punto en cada compra`;

  return (
    <div
      className="relative w-full select-none pb-[32px]"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="minimal-card-group relative mx-auto w-full">
        {/* Second-layer: Peeking Framer accent drawer behind the primary dark card */}
        <div
          aria-live="polite"
          className={`minimal-second-layer pointer-events-none absolute inset-x-0 bottom-0 z-0 mx-auto flex h-[170px] items-end justify-center gap-1.5 rounded-[30px] px-4 pb-[9px] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isHovered
              ? 'w-[94%] translate-y-[32px]'
              : 'w-[96%] translate-y-[26px]'
          }`}
          style={{
            backgroundColor: palette.drawerBg,
            color: palette.drawerText,
          }}
        >
          <Zap className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
          <span className="truncate text-[12px] font-semibold tracking-[-0.015em]">
            {secondLayerMessage}
          </span>
        </div>

        {/* First-layer: Primary dark matte or owner-color Framer card */}
        <div
          className={`minimal-first-layer relative z-10 overflow-hidden rounded-[30px] border transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            compact ? 'p-5' : 'p-5 sm:p-6'
          }`}
          style={{
            background: palette.surfaceBg,
            color: palette.ink,
            borderColor: isHovered ? palette.ringColor : palette.baseBorder,
            boxShadow:
              '0px 1px 2px rgba(0, 0, 0, 0.18), 0px 8px 18px -4px rgba(0, 0, 0, 0.16), 0px 26px 46px -12px rgba(0, 0, 0, 0.24)',
          }}
        >
          {/* Top Row: Live status + Card ending / last 4 digits */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <circle
                  cx="8"
                  cy="8"
                  r="6"
                  stroke={palette.accentHex}
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                />
                <circle cx="8" cy="8" r="3" fill={palette.accentHex} />
              </svg>
              <span
                className="truncate text-[13px] font-medium tracking-[-0.01em]"
                style={{ color: palette.accentHex }}
              >
                {statusLabel}
              </span>
            </div>

            <div
              className="flex shrink-0 items-center gap-1.5 font-mono text-[12px] font-normal tracking-wide tabular-nums transition-colors duration-200"
              style={{
                color: isHovered ? palette.accentHex : palette.inkMuted,
              }}
            >
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>•••• {member.cardLastFour}</span>
            </div>
          </div>

          {/* Identity & Points Row */}
          <div
            className={`flex items-center justify-between gap-3.5 ${
              compact ? 'mt-4' : 'mt-5'
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={`flex shrink-0 items-center justify-center overflow-hidden rounded-[22px] border transition-shadow duration-300 ${
                  compact ? 'h-[56px] w-[56px]' : 'h-[64px] w-[64px]'
                }`}
                style={{
                  backgroundColor: palette.tileBg,
                  borderColor: palette.tileBorder,
                  boxShadow: isHovered ? `0 0 0 2px ${palette.ringColor}` : 'none',
                }}
              >
                {config.logoUrl ? (
                  <img
                    src={config.logoUrl}
                    alt={`Logo de ${config.name}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <BusinessIcon
                    className={compact ? 'h-6 w-6' : 'h-7 w-7'}
                  />
                )}
              </div>

              <div className="min-w-0">
                <p
                  className={`truncate font-semibold tracking-[-0.02em] ${
                    compact ? 'text-[16px]' : 'text-[18px] sm:text-[19px]'
                  }`}
                  style={{ color: palette.ink }}
                >
                  {member.name}
                </p>
                <p
                  className="mt-0.5 truncate text-[12.5px] font-normal"
                  style={{ color: palette.inkMuted }}
                >
                  {config.name} · {categoryLabel}
                </p>
              </div>
            </div>

            <div className="shrink-0 text-right">
              <p
                className={`font-bold leading-none tracking-[-0.03em] tabular-nums ${
                  compact ? 'text-[34px]' : 'text-[40px] sm:text-[44px]'
                }`}
                style={{ color: palette.ink }}
              >
                {member.points}
              </p>
              <p
                className="mt-1 text-[11.5px] font-medium"
                style={{ color: palette.inkMuted }}
              >
                {member.points === 1 ? 'punto' : 'puntos'}
              </p>
            </div>
          </div>

          {/* Slim Progress Track */}
          <div className={compact ? 'mt-4' : 'mt-5'}>
            <div
              className="h-1.5 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: palette.trackBg }}
              role="progressbar"
              aria-valuenow={progress.progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progreso hacia el próximo premio"
            >
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${progress.progressPercent}%`,
                  backgroundColor: palette.accentHex,
                }}
              />
            </div>
          </div>

          {/* Dual Inset Matte Tiles (Framer Button + CopyMail structure) */}
          <div className="mt-3.5 grid grid-cols-2 items-stretch gap-2">
            <div
              className="flex min-h-[56px] min-w-0 flex-col justify-center rounded-[18px] border px-3.5 py-2.5 shadow-[0_1px_1px_rgba(0,0,0,0.16),0_10px_20px_-6px_rgba(0,0,0,0.18)]"
              style={{
                backgroundColor: palette.tileBg,
                borderColor: palette.tileBorder,
              }}
            >
              <div
                className="flex items-center justify-between gap-2 text-[11px]"
                style={{ color: palette.inkMuted }}
              >
                <span className="truncate whitespace-nowrap">Premio</span>
                <span
                  className="shrink-0 font-mono font-semibold tabular-nums"
                  style={{ color: palette.inkSoft }}
                >
                  {member.points}/{progress.targetReward?.pointsCost ?? 0}
                </span>
              </div>
              <p
                className="mt-0.5 truncate text-[13px] font-medium"
                style={{ color: palette.ink }}
              >
                {progress.targetReward?.name ?? 'Sin premios activos'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyCode}
              aria-label={`Copiar código de socio ${member.code}`}
              className="flex min-h-[56px] min-w-0 cursor-pointer flex-col justify-center rounded-[18px] border px-3.5 py-2.5 text-left shadow-[0_1px_1px_rgba(0,0,0,0.16),0_10px_20px_-6px_rgba(0,0,0,0.18)] transition-all duration-200 hover:brightness-110 active:scale-[0.985]"
              style={{
                backgroundColor: palette.tileBg,
                borderColor: palette.tileBorder,
              }}
            >
              <div
                className="flex items-center justify-between gap-1.5 text-[11px]"
                style={{ color: palette.inkMuted }}
              >
                <span className="truncate whitespace-nowrap">
                  {member.visits} {member.visits === 1 ? 'visita' : 'visitas'} · Copiar
                </span>
                {copiedCode ? (
                  <Check
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: palette.accentHex }}
                    aria-hidden="true"
                  />
                ) : (
                  <Copy
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: palette.inkMuted }}
                    aria-hidden="true"
                  />
                )}
              </div>
              <p
                className="mt-0.5 truncate font-mono text-[13px] font-semibold tabular-nums"
                style={{ color: copiedCode ? palette.accentHex : palette.ink }}
              >
                {copiedCode ? 'Código copiado' : member.code}
              </p>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
