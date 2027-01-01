import { createContext, useContext } from 'react';
import './Handset.css';

export const ScreenTheme = createContext<'light' | 'dark'>('light');

type Screen = 'wallet' | 'owner' | 'login' | 'cash' | 'catalog' | 'progress' | 'redeem';

export function Device({ screen, priority = false, alt = '' }: { screen: Screen; priority?: boolean; alt?: string }) {
  const theme = useContext(ScreenTheme);
  return <div className="ap-device"><img src={`/screens/${screen}-${theme}.jpg`} width="780" height="1688" alt={alt}
    loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" /></div>;
}

export function Handset({ screen }: { screen: Screen }) {
  return <div className="ap-hand" aria-hidden="true">
    <Device screen={screen} priority={screen === 'wallet'} />
  </div>;
}
