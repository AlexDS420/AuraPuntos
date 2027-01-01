import { useCallback, useEffect, useRef, useState } from 'react';
import { AppEntryMode, ViewId } from '../types/loyalty';
import { parseAppEntryMode, parseBusinessIdFromSearch } from '../utils/loyaltyLogic';
import { DEFAULT_BUSINESS_ID } from '../utils/ownerAuthLogic';

export type SheetDestination =
  | { type: 'newMember' }
  | { type: 'editMember'; memberId: string }
  | { type: 'adjustPoints'; memberId: string }
  | { type: 'newReward'; level: number }
  | { type: 'editReward'; rewardId: string }
  | { type: 'transactionDetail'; txId: string }
  | { type: 'awardSheet'; memberId: string }
  | { type: 'newPromo' }
  | { type: 'newBranch' }
  | { type: 'newRegister'; branchId: string }
  | { type: 'openRegisterPrompt'; registerId: string }
  | { type: 'setRegisterPassword'; registerId: string }
  | { type: 'newStaff' }
  | { type: 'editStaffPin'; staffId: string }
  | { type: 'moreMenu' };

export type RouteDestination =
  | { type: 'memberDetail'; memberId: string };

type TabStacks = Record<ViewId, RouteDestination[]>;

const EMPTY_STACKS: TabStacks = {
  inicio: [],
  cashier: [],
  members: [],
  rewards: [],
  promotions: [],
  registers: [],
  settings: [],
};

export function useAppRouter() {
  const [businessId, setBusinessId] = useState<string>(() =>
    parseBusinessIdFromSearch(window.location.search),
  );
  const [entryMode, setEntryMode] = useState<AppEntryMode>(() =>
    parseAppEntryMode(window.location.search),
  );
  const [activeTab, setActiveTab] = useState<ViewId>('inicio');
  const [stacks, setStacks] = useState<TabStacks>(EMPTY_STACKS);
  const [activeSheet, setActiveSheet] = useState<SheetDestination | null>(null);
  const [isTabBarMinimized, setIsTabBarMinimized] = useState(false);

  const lastScrollY = useRef(0);

  const syncBusinessUrl = useCallback(
    (
      nextBusinessId: string,
      nextVista?: 'landing' | 'cliente' | 'staff' | { cardCode: string },
    ) => {
      try {
        const url = new URL(window.location.href);
        if (nextVista) url.hash = '';
        if (nextVista === 'landing') {
          url.searchParams.delete('business');
          url.searchParams.delete('vista');
          url.searchParams.delete('card');
          url.searchParams.delete('promo');
          window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
          return;
        }
        if (nextBusinessId && nextBusinessId !== DEFAULT_BUSINESS_ID) {
          url.searchParams.set('business', nextBusinessId);
        } else {
          url.searchParams.delete('business');
        }
        if (nextVista && typeof nextVista === 'object') {
          url.searchParams.delete('vista');
          url.searchParams.delete('promo');
          url.searchParams.set('card', nextVista.cardCode);
        } else if (nextVista === 'cliente') {
          url.searchParams.set('vista', 'cliente');
          url.searchParams.delete('card');
        } else if (nextVista === 'staff') {
          if (nextBusinessId === DEFAULT_BUSINESS_ID) url.searchParams.set('vista', 'panel');
          else url.searchParams.delete('vista');
          url.searchParams.delete('card');
          url.searchParams.delete('promo');
        }
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      } catch {
        // Ignorar si history.replaceState no está disponible
      }
    },
    [],
  );

  // Scroll direction tracking for .tabBarMinimizeBehavior(.onScrollDown)
  useEffect(() => {
    const onScroll = () => {
      const currentY = window.scrollY;
      const delta = currentY - lastScrollY.current;

      if (currentY <= 36) {
        setIsTabBarMinimized(false);
        lastScrollY.current = currentY;
        return;
      }

      if (delta > 14) {
        setIsTabBarMinimized(true);
        lastScrollY.current = currentY;
      } else if (delta < -10) {
        setIsTabBarMinimized(false);
        lastScrollY.current = currentY;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const selectTab = useCallback((tab: ViewId, resetStack = false) => {
    const reselected = activeTab === tab;
    if (resetStack || reselected) {
      setStacks((curr) => ({ ...curr, [tab]: [] }));
    }
    setActiveTab(tab);
    setIsTabBarMinimized(false);
    const animate = reselected && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: animate ? 'smooth' : 'instant' });
  }, [activeTab]);

  const resetNavigation = useCallback(() => {
    setStacks(EMPTY_STACKS);
    setActiveSheet(null);
    setActiveTab('inicio');
    setIsTabBarMinimized(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const pushRoute = useCallback((tab: ViewId, destination: RouteDestination) => {
    setStacks((prev) => ({
      ...prev,
      [tab]: [...prev[tab], destination],
    }));
    setIsTabBarMinimized(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const popRoute = useCallback((tab: ViewId) => {
    setStacks((prev) => ({
      ...prev,
      [tab]: prev[tab].slice(0, -1),
    }));
    setIsTabBarMinimized(false);
  }, []);

  const openSheet = useCallback((sheet: SheetDestination) => {
    setActiveSheet(sheet);
  }, []);

  const closeSheet = useCallback(() => {
    setActiveSheet(null);
  }, []);

  return {
    businessId,
    setBusinessId,
    syncBusinessUrl,
    entryMode,
    setEntryMode,
    activeTab,
    selectTab,
    resetNavigation,
    stacks,
    pushRoute,
    popRoute,
    activeSheet,
    openSheet,
    closeSheet,
    isTabBarMinimized,
  };
}
