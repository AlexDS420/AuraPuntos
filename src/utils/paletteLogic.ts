export interface DashboardPaletteOption {
  id: string;
  label: string;
  hex: string;
}

export const DEFAULT_ACCENT_COLOR = '#e6192e';

export const DASHBOARD_PALETTES: DashboardPaletteOption[] = [
  { id: 'rojo', label: 'Rojo Intenso', hex: '#e6192e' },
  { id: 'esmeralda', label: 'Esmeralda', hex: '#059669' },
  { id: 'cobalto', label: 'Azul Cobalto', hex: '#2563eb' },
  { id: 'violeta', label: 'Violeta', hex: '#7c3aed' },
  { id: 'ambar', label: 'Ámbar', hex: '#d97706' },
  { id: 'rosa', label: 'Rosa', hex: '#db2777' },
];

export function isValidHexColor(raw: string | undefined): boolean {
  return typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim());
}

export function normalizeAccentColor(raw?: string): string {
  if (!raw || !isValidHexColor(raw)) {
    return DEFAULT_ACCENT_COLOR;
  }
  return raw.trim().toLowerCase();
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const safe = normalizeAccentColor(hex);
  const num = Number.parseInt(safe.slice(1), 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export type AppAspectMode = 'dark' | 'color';

function mixWithWhite(hex: string, ratio: number): string {
  const { r, g, b } = hexToRgb(hex);
  const mr = Math.round(r + (255 - r) * ratio);
  const mg = Math.round(g + (255 - g) * ratio);
  const mb = Math.round(b + (255 - b) * ratio);
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(mr)}${toHex(mg)}${toHex(mb)}`;
}

function mixWithBlack(hex: string, ratio: number): string {
  const { r, g, b } = hexToRgb(hex);
  const mr = Math.round(r * (1 - ratio));
  const mg = Math.round(g * (1 - ratio));
  const mb = Math.round(b * (1 - ratio));
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(mr)}${toHex(mg)}${toHex(mb)}`;
}

export function getContrastTextHex(hex: string): '#ffffff' | '#111113' {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  // Compare the actual contrast ratios for white and the dashboard's dark ink.
  const darkInk = 0.9278 * toLinear(17) + 0.0722 * toLinear(19);
  const contrastOnDark = (lum + 0.05) / (darkInk + 0.05);
  const contrastOnWhite = 1.05 / (lum + 0.05);
  return contrastOnDark > contrastOnWhite ? '#111113' : '#ffffff';
}

export function normalizeAspectMode(raw?: string): AppAspectMode {
  return raw === 'color' ? 'color' : 'dark';
}

export function buildAccentCssVariables(
  rawAccent?: string,
  rawAspect: AppAspectMode = 'dark',
): Record<string, string> {
  const primary = normalizeAccentColor(rawAccent);
  const aspectMode = normalizeAspectMode(rawAspect);
  const { r, g, b } = hexToRgb(primary);
  const bright = primary === DEFAULT_ACCENT_COLOR ? '#ff3b4f' : mixWithWhite(primary, 0.24);
  const soft = primary === DEFAULT_ACCENT_COLOR ? '#ff99a4' : mixWithWhite(primary, 0.56);
  const contrastText = getContrastTextHex(primary);
  const isLightAccent = contrastText === '#111113';

  const colorTop = mixWithWhite(primary, 0.1);
  const colorBottom = mixWithBlack(primary, 0.18);
  const colorEdge = isLightAccent ? mixWithBlack(primary, 0.22) : mixWithWhite(primary, 0.34);
  const colorDrawerBg = isLightAccent ? '#1b1b1d' : mixWithBlack(primary, 0.32);

  const isColorMode = aspectMode === 'color';

  return {
    '--accent-primary': primary,
    '--accent-bright': bright,
    '--accent-soft': soft,
    '--accent-tint': `rgba(${r}, ${g}, ${b}, 0.13)`,
    '--accent-tint-soft': `rgba(${r}, ${g}, ${b}, 0.08)`,
    '--accent-ring': `rgba(${r}, ${g}, ${b}, 0.85)`,
    '--accent-glow-58': `rgba(${r}, ${g}, ${b}, 0.58)`,
    '--accent-glow-52': `rgba(${r}, ${g}, ${b}, 0.52)`,
    '--accent-glow-50': `rgba(${r}, ${g}, ${b}, 0.50)`,
    '--accent-glow-48': `rgba(${r}, ${g}, ${b}, 0.48)`,
    '--accent-glow-36': `rgba(${r}, ${g}, ${b}, 0.36)`,
    '--accent-glow-30': `rgba(${r}, ${g}, ${b}, 0.30)`,
    '--accent-glow-28': `rgba(${r}, ${g}, ${b}, 0.28)`,
    '--accent-glow-75': `rgba(${r}, ${g}, ${b}, 0.75)`,
    '--accent-glow-85': `rgba(${r}, ${g}, ${b}, 0.85)`,
    '--accent-glow-90': `rgba(${r}, ${g}, ${b}, 0.90)`,
    '--accent-contrast-text': contrastText,

    /* Dual Aspect Semantic Brand Fill Tokens ('dark' vs 'color') */
    '--brand-fill-base': isColorMode ? primary : '#1b1b1d',
    '--brand-fill-top': isColorMode ? colorTop : '#242426',
    '--brand-fill-bottom': isColorMode ? colorBottom : '#1b1b1d',
    '--brand-fill-gradient': isColorMode
      ? `linear-gradient(180deg, ${colorTop} 0%, ${colorBottom} 100%)`
      : 'linear-gradient(180deg, #242426 0%, #1b1b1d 100%)',
    '--brand-fill-ink': isColorMode ? contrastText : '#ffffff',
    '--brand-fill-ink-muted': isColorMode
      ? isLightAccent
        ? 'rgba(17, 17, 19, 0.72)'
        : 'rgba(255, 255, 255, 0.82)'
      : 'rgba(255, 255, 255, 0.72)',
    '--brand-fill-ink-soft': isColorMode
      ? isLightAccent
        ? 'rgba(17, 17, 19, 0.82)'
        : 'rgba(255, 255, 255, 0.9)'
      : 'rgba(255, 255, 255, 0.8)',
    '--brand-fill-border': isColorMode
      ? isLightAccent
        ? 'rgba(17, 17, 19, 0.18)'
        : 'rgba(255, 255, 255, 0.28)'
      : 'rgba(255, 255, 255, 0.16)',
    '--brand-fill-edge': isColorMode ? colorEdge : primary,
    '--brand-fill-icon': isColorMode ? contrastText : bright,
    '--brand-fill-tile': isColorMode
      ? isLightAccent
        ? 'rgba(17, 17, 19, 0.08)'
        : 'rgba(255, 255, 255, 0.16)'
      : 'rgba(255, 255, 255, 0.08)',
    '--brand-fill-tile-border': isColorMode
      ? isLightAccent
        ? 'rgba(17, 17, 19, 0.14)'
        : 'rgba(255, 255, 255, 0.22)'
      : 'rgba(255, 255, 255, 0.12)',
    '--brand-fill-ctrl-bg': isColorMode
      ? isLightAccent
        ? 'rgba(17, 17, 19, 0.08)'
        : 'rgba(255, 255, 255, 0.16)'
      : 'rgba(255, 255, 255, 0.1)',
    '--brand-fill-ctrl-border': isColorMode
      ? isLightAccent
        ? 'rgba(17, 17, 19, 0.18)'
        : 'rgba(255, 255, 255, 0.26)'
      : 'rgba(255, 255, 255, 0.18)',
    '--brand-glow-after-soft': isColorMode
      ? isLightAccent
        ? 'rgba(255, 255, 255, 0.4)'
        : 'rgba(255, 255, 255, 0.45)'
      : soft,
    '--brand-glow-after-main': isColorMode
      ? isLightAccent
        ? 'rgba(17, 17, 19, 0.1)'
        : 'rgba(255, 255, 255, 0.22)'
      : primary,
    '--brand-glow-after-fade': isColorMode
      ? isLightAccent
        ? 'rgba(17, 17, 19, 0.04)'
        : 'rgba(255, 255, 255, 0.08)'
      : `rgba(${r}, ${g}, ${b}, 0.50)`,
    '--brand-frame-bg': isColorMode
      ? `linear-gradient(0deg, rgba(${r}, ${g}, ${b}, 0.26), rgba(${r}, ${g}, ${b}, 0.42))`
      : 'linear-gradient(0deg, #0004, #000a)',
    '--brand-shadow': isColorMode
      ? `0 12px 26px -12px rgba(${r}, ${g}, ${b}, 0.46)`
      : '0 10px 24px -12px rgba(0, 0, 0, 0.42)',
    '--brand-header-shadow': isColorMode
      ? `0 14px 32px -12px rgba(${r}, ${g}, ${b}, 0.5)`
      : '0 14px 32px -14px rgba(0, 0, 0, 0.48)',
    '--brand-card-drawer-bg': isColorMode ? colorDrawerBg : primary,
    '--brand-card-drawer-text': isColorMode ? '#ffffff' : contrastText,
    '--brand-sparkle-lit': isColorMode ? contrastText : bright,
    '--brand-sparkle-shadow': isColorMode
      ? isLightAccent
        ? 'rgba(17, 17, 19, 0.28)'
        : 'rgba(255, 255, 255, 0.65)'
      : `rgba(${r}, ${g}, ${b}, 0.85)`,
  };
}
