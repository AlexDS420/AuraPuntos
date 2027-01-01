import { createContext, useContext } from 'react';
import './Handset.css';

// Original device coordinates in the 1440 × 945 stage. The cutouts keep fingers above the screen.
export function PhoneMask() {
  return <svg width="0" height="0" aria-hidden="true" style={{position: 'absolute'}}>
    <defs>
      <clipPath id="ap-screen" clipPathUnits="objectBoundingBox">
        <path transform="scale(.0030395 .001445)" d="M0 50 Q0 0 53 0 L280 0 Q329 0 329 50 V278 Q302 281 302 301 Q301 343 329 346 L329 371 Q313 373 316 398 L329 446 V494 Q311 497 316 520 L329 550 V643 Q329 692 278 692 H51 Q0 692 0 645Z"/>
      </clipPath>
    </defs>
  </svg>;
}

export const ScreenTheme = createContext<'light' | 'dark'>('light');

type Screen = 'wallet' | 'owner' | 'login' | 'catalog' | 'progress' | 'redeem';

export function AppScreen({ screen, priority = false, alt = '' }: { screen: Screen; priority?: boolean; alt?: string }) {
  const theme = useContext(ScreenTheme);
  return <img src={`/screens/${screen}-${theme}.jpg`} width="780" height="1688" alt={alt}
    loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" />;
}

export function Handset({ screen }: { screen: Screen }) {
  return <div className="ap-hand" aria-hidden="true">
    <div className="ap-display"><AppScreen screen={screen} priority={screen === 'wallet'} /></div>
  </div>;
}
