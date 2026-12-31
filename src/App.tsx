import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Gift,
  Home,
  LayoutGrid,
  LogOut,
  Megaphone,
  MonitorSmartphone,
  Settings,
  Store,
  Users,
} from 'lucide-react';
import { GLASS_BACKDROP_IMAGE, INITIAL_STATE } from './data/seed';
import {
  AppNotification,
  BusinessConfig,
  BusinessType,
  CustomerBusinessMembership,
  LoyaltyState,
  MemberSegmentFilter,
  Reward,
} from './types/loyalty';
import { hashPassword } from './utils/auth';
import {
  findMemberByCardCode,
  validateRegisterPasswordInput,
} from './utils/loyaltyLogic';
import {
  RealtimeAction,
  getNotificationsForView,
  getUnreadNotificationCount,
  shouldDisplayPopup,
} from './utils/realtimeLogic';
import { useRealtimeSync } from './services/realtimeClient';
import {
  OwnerAuthStatus,
  fetchOwnerStatus,
  loginCustomer,
  logoutOwner,
  changeCustomerPassword,
  changeOwnerPassword,
} from './services/ownerAuth';
import { signOutGoogleAccount } from './services/googleAuth';
import { useAppRouter } from './hooks/useAppRouter';
import { InicioView } from './components/InicioView';
import { CashierView } from './components/CashierView';
import { MembersView } from './components/MembersView';
import { RewardsView } from './components/RewardsView';
import { PromotionsView } from './components/PromotionsView';
import { RegistersTeamView } from './components/RegistersTeamView';
import { SettingsView } from './components/SettingsView';
import { exportCustomersCsv } from './components/PlanSettings';
import { getPlanDetails } from './utils/plans';
import { CustomerWalletView } from './components/CustomerWalletView';
import { OwnerLoginView } from './components/OwnerLoginView';
import { AuraLandingView } from './components/AuraLandingView';
import { NotificationsSheet } from './components/NotificationsSheet';
import { RealtimePopupStack } from './components/RealtimePopup';
import { Toast, ToastMessage } from './components/Toast';
import { LiquidGlassDefs } from './components/LiquidGlassDefs';
import { FloatingNavItem, FloatingTabBar } from './components/FloatingTabBar';
import { AppSheets } from './components/AppSheets';
import { buildAccentCssVariables } from './utils/paletteLogic';
import {
  ThreeUIAnimatedText,
  ThreeUISparkleIcon,
} from './components/ThreeUIButtonContent';

const EMPTY_STATE: LoyaltyState = {
  ...INITIAL_STATE,
  config: { ...INITIAL_STATE.config, businessId: undefined, name: 'AuraPuntos' },
  members: [],
  rewards: [],
  transactions: [],
  redemptions: [],
  monthlyHistory: [],
  branches: [],
  registers: [],
  staffMembers: [],
  promotions: [],
  promoReservations: [],
  notifications: [],
  activeMemberId: '',
  activeRegisterId: undefined,
};

export default function App() {
  const router = useAppRouter();
  const [snapshot, setState] = useState<LoyaltyState>(EMPTY_STATE);
  const state = snapshot.config.businessId === router.businessId ? snapshot : EMPTY_STATE;
  const plan = getPlanDetails(state.config.plan);
  const [showPlanSettings, setShowPlanSettings] = useState(false);
  const [memberSegmentFilter, setMemberSegmentFilter] =
    useState<MemberSegmentFilter>('all');
  const [unlockedRegisterId, setUnlockedRegisterId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [popups, setPopups] = useState<AppNotification[]>([]);
  const [notificationsSheetOpen, setNotificationsSheetOpen] = useState(false);

  // Owner session token stays strictly in React memory (never persisted in localStorage/sessionStorage)
  const [customerAuthToken, setCustomerAuthToken] = useState<string | null>(null);
  const [ownerAuthToken, setOwnerAuthToken] = useState<string | null>(null);
  const [ownerLoginInitialTab, setOwnerLoginInitialTab] = useState<'login' | 'register'>('login');
  const [initialBusinessType, setInitialBusinessType] = useState<BusinessType>('Café');
  const [ownerStatus, setOwnerStatus] = useState<OwnerAuthStatus | null>(null);
  const [ownerStatusLoading, setOwnerStatusLoading] = useState<boolean>(true);
  const [ownerStatusError, setOwnerStatusError] = useState<string | null>(null);

  const [customerMemberships, setCustomerMemberships] = useState<CustomerBusinessMembership[]>([]);
  const [customerMembershipsLoading, setCustomerMembershipsLoading] = useState<boolean>(false);
  const [membershipsRefreshNonce, setMembershipsRefreshNonce] = useState<number>(0);

  const ownerStatusRequestRef = useRef(0);
  const initialSyncDoneRef = useRef<boolean>(false);
  const seenPopupIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const businessName = state.config.name.trim();
    const businessType = state.config.type === 'Otro tipo de negocio'
      ? state.config.customBusinessType?.trim() || ''
      : state.config.type;
    const comparableName = businessName.toLocaleLowerCase('es');
    const comparableType = businessType.toLocaleLowerCase('es');
    const hasBusinessType = comparableName === comparableType ||
      comparableName.startsWith(`${comparableType} `) || comparableName.endsWith(` ${comparableType}`);
    const businessLabel = businessType && !hasBusinessType
      ? `${businessName} ${businessType}`
      : businessName;
    const shortDescription = state.config.shortDescription?.trim();
    const isCustomerPage = router.entryMode.kind === 'customer' || router.entryMode.kind === 'guest' || router.entryMode.kind === 'register';
    const isBusinessPage = (Boolean(ownerAuthToken) || isCustomerPage)
      && state.config.businessId === router.businessId
      && Boolean(businessName);
    const title = isBusinessPage
      ? `${businessLabel}${shortDescription ? ` - ${shortDescription}` : ''}`
      : 'AuraPuntos — Sistema de Fidelización y Puntos Digitales';
    const description = isBusinessPage
      ? shortDescription || `Programa de puntos y premios de ${businessLabel}.`
      : 'Sistema de fidelización y puntos digitales para negocios: tarjeta inteligente, código QR, caja rápida, catálogo de premios y vista cliente móvil.';

    document.title = title;
    for (const selector of ['meta[name="description"]', 'meta[property="og:description"]']) {
      document.querySelector<HTMLMetaElement>(selector)?.setAttribute('content', description);
    }
    document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.setAttribute('content', title);

    const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!favicon) return;
    if (isBusinessPage && state.config.logoUrl?.startsWith('data:image/')) {
      favicon.href = state.config.logoUrl;
    } else {
      favicon.href = '/favicon.svg';
    }
  }, [ownerAuthToken, router.businessId, router.entryMode.kind, state.config.businessId, state.config.name, state.config.type, state.config.customBusinessType, state.config.shortDescription, state.config.logoUrl]);

  const loadOwnerStatus = useCallback(
    async (token?: string | null, businessIdOverride?: string) => {
      const requestId = ++ownerStatusRequestRef.current;
      setOwnerStatusLoading(true);
      setOwnerStatusError(null);
      try {
        const next = await fetchOwnerStatus(
          token,
          businessIdOverride ?? router.businessId,
        );
        if (requestId !== ownerStatusRequestRef.current) return;
        setOwnerStatus(next);
        if (!next.authenticated && token) {
          setOwnerAuthToken(null);
        }
      } catch {
        if (requestId === ownerStatusRequestRef.current) {
          setOwnerStatusError('No se pudo conectar con el servidor de acceso.');
        }
      } finally {
        if (requestId === ownerStatusRequestRef.current) setOwnerStatusLoading(false);
      }
    },
    [router.businessId],
  );

  useEffect(() => {
    void loadOwnerStatus(ownerAuthToken, router.businessId);
    return () => { ownerStatusRequestRef.current++; };
  }, [loadOwnerStatus, ownerAuthToken, router.businessId]);

  const isCustomerMode =
    router.entryMode.kind === 'customer' ||
    router.entryMode.kind === 'guest' ||
    router.entryMode.kind === 'register';
  const activeCardCode =
    router.entryMode.kind === 'customer' ? router.entryMode.cardCode : undefined;
  const activeCustomerMember = useMemo(
    () => (customerAuthToken && activeCardCode ? findMemberByCardCode(state.members, activeCardCode) : undefined),
    [customerAuthToken, state.members, activeCardCode],
  );
  const realtimeRole: 'staff' | 'customer' = isCustomerMode ? 'customer' : 'staff';
  const realtimeMemberId = isCustomerMode ? activeCustomerMember?.id : undefined;

  useEffect(() => {
    if (!isCustomerMode || !customerAuthToken || !activeCustomerMember) {
      setCustomerMemberships([]);
      setCustomerMembershipsLoading(false);
      return;
    }

    const controller = new AbortController();
    setCustomerMembershipsLoading(true);

    fetch('/api/customer/memberships', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + customerAuthToken,
      },
      body: JSON.stringify({
        businessId: router.businessId,
        memberId: activeCustomerMember.id,
        cardCode: activeCustomerMember.code,
      }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          ok?: boolean;
          memberships?: CustomerBusinessMembership[];
        };
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data?.ok && Array.isArray(data.memberships)) {
          setCustomerMemberships(data.memberships);
        } else {
          setCustomerMemberships([]);
        }
      })
      .catch(() => {
        // Ignorar errores de red o cancelación; Mi perfil muestra al menos el negocio actual
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCustomerMembershipsLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    isCustomerMode,
    customerAuthToken,
    router.businessId,
    activeCustomerMember?.id,
    activeCustomerMember?.code,
    activeCustomerMember?.email,
    activeCustomerMember?.phone,
    activeCustomerMember?.points,
    activeCustomerMember?.visits,
    membershipsRefreshNonce,
  ]);

  const viewContextRef = useRef({
    role: realtimeRole,
    memberId: realtimeMemberId,
  });
  viewContextRef.current = {
    role: realtimeRole,
    memberId: realtimeMemberId,
  };

  const aspectMode = state.config.aspectMode === 'color' ? 'color' : 'dark';
  const accentCssVars = useMemo(
    () => buildAccentCssVariables(state.config.accentColor, aspectMode),
    [state.config.accentColor, aspectMode],
  );

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.aspect = aspectMode;
    for (const [key, value] of Object.entries(accentCssVars)) {
      root.style.setProperty(key, value);
    }
  }, [accentCssVars, aspectMode]);

  const showToast = useCallback((tone: ToastMessage['tone'], text: string) => {
    setToast({ id: `${Date.now()}`, tone, text });
  }, []);

  const dismissPopup = useCallback((id: string) => {
    setPopups((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const enqueuePopupsForCurrentView = useCallback((candidates: AppNotification[]) => {
    if (candidates.length === 0) return;
    const ctx = viewContextRef.current;
    const eligible = candidates.filter(
      (n) => !seenPopupIdsRef.current.has(n.id) && shouldDisplayPopup(n, ctx),
    );
    if (eligible.length === 0) return;
    for (const n of eligible) {
      seenPopupIdsRef.current.add(n.id);
    }
    setPopups((prev) => {
      const existing = new Set(prev.map((p) => p.id));
      const fresh = eligible.filter((n) => !existing.has(n.id));
      return [...fresh, ...prev].slice(0, 3);
    });
  }, []);

  const handleSyncState = useCallback((nextState: LoyaltyState) => {
    if (!initialSyncDoneRef.current) {
      initialSyncDoneRef.current = true;
      for (const n of nextState.notifications ?? []) {
        seenPopupIdsRef.current.add(n.id);
      }
    }
    setState(nextState);
  }, []);

  const handleIncomingNotifications = useCallback(
    (incoming: AppNotification[]) => {
      if (!plan.features.liveAlerts) return;
      if (viewContextRef.current.role === 'staff' && !ownerAuthToken) return;
      enqueuePopupsForCurrentView(incoming);
    },
    [enqueuePopupsForCurrentView, ownerAuthToken, plan.features.liveAlerts],
  );

  const handleOwnerUnauthorized = useCallback(() => {
    setOwnerAuthToken(null);
    setState(EMPTY_STATE);
    setOwnerStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
    setUnlockedRegisterId(null);
    setPopups([]);
    setNotificationsSheetOpen(false);
  }, []);

  const handleOwnerAuthenticated = useCallback(
    ({
      token,
      email,
      businessId: nextBusinessId,
      isSetup,
      state: serverState,
    }: {
      token: string;
      email: string;
      businessId: string;
      isSetup: boolean;
      state?: LoyaltyState;
      version?: number;
    }) => {
      const resolvedBusinessId =
        nextBusinessId || serverState?.config.businessId || router.businessId;
      initialSyncDoneRef.current = false;
      seenPopupIdsRef.current.clear();

      if (resolvedBusinessId !== router.businessId) {
        router.setBusinessId(resolvedBusinessId);
      }
      router.syncBusinessUrl(resolvedBusinessId, 'staff');
      setUnlockedRegisterId(null);
      router.setEntryMode({ kind: 'staff' });
      router.selectTab('inicio');

      setState(serverState?.config.businessId === resolvedBusinessId ? serverState : EMPTY_STATE);
      setCustomerAuthToken(null);
      setOwnerAuthToken(token);
      setOwnerStatus((prev) => ({
        configured: true,
        authenticated: true,
        requireEmail: prev?.requireEmail ?? Boolean(email),
        envManaged: prev?.envManaged ?? false,
        canRegisterNew: true,
        businessId: resolvedBusinessId,
        emailHint: email ? `${email.slice(0, 2)}***@${email.split('@')[1] ?? ''}` : prev?.emailHint,
      }));
      setPopups([]);
      showToast(
        'success',
        isSetup ? 'Negocio creado y panel listo.' : 'Sesión de dueño iniciada.',
      );
    },
    [router, showToast],
  );

  const handleOwnerLogout = useCallback(() => {
    const token = ownerAuthToken;
    setOwnerAuthToken(null);
    setState(EMPTY_STATE);
    setOwnerStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
    setUnlockedRegisterId(null);
    setNotificationsSheetOpen(false);
    setPopups([]);
    void logoutOwner(token);
    void signOutGoogleAccount();
    showToast('info', 'Sesión cerrada.');
  }, [ownerAuthToken, showToast]);

  const { dispatchAction } = useRealtimeSync({
    businessId: router.businessId,
    role: realtimeRole,
    memberId: realtimeMemberId,
    authToken: isCustomerMode ? customerAuthToken : ownerAuthToken,
    onUnauthorized: () => {
      if (!isCustomerMode) {
        handleOwnerUnauthorized();
        return;
      }
      setCustomerAuthToken(null);
      setState(EMPTY_STATE);
      setPopups([]);
      setNotificationsSheetOpen(false);
    },
    onSyncState: handleSyncState,
    onIncomingNotifications: handleIncomingNotifications,
  });

  // When returning from staff preview or switching customer account, surface any unread events meant for this view
  useEffect(() => {
    if (!initialSyncDoneRef.current) return;
    if (realtimeRole === 'staff' && !ownerAuthToken) return;
    const pendingForView = (state.notifications ?? []).filter((n) => {
      const unread = realtimeRole === 'staff' ? !n.readByOwner : !n.readByCustomer;
      return unread;
    });
    if (pendingForView.length > 0) {
      enqueuePopupsForCurrentView(pendingForView.slice(0, 3));
    }
  }, [realtimeRole, realtimeMemberId, ownerAuthToken, state.notifications, enqueuePopupsForCurrentView]);

  const commitAction = useCallback(
    async (action: RealtimeAction) => {
      const result = await dispatchAction(action);
      if (!result.ok) {
        showToast('error', result.error ?? 'No se pudo guardar el cambio. Intenta nuevamente.');
      }
      return result;
    },
    [dispatchAction, showToast],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast('success', `${label} copiado.`);
      } catch {
        showToast('info', `No se pudo copiar ${label.toLowerCase()}.`);
      }
    },
    [showToast],
  );

  const handleUpdateConfig = useCallback(
    async (partial: Partial<BusinessConfig>) => {
      const result = await commitAction({ type: 'updateConfig', partial });
      if (result.ok && (partial.name !== undefined || partial.shortDescription !== undefined || partial.logoUrl !== undefined)) {
        showToast('success', 'Identidad del negocio actualizada.');
      }
      return result;
    },
    [commitAction, showToast],
  );

  const handleToggleCheckIn = useCallback(
    async (memberId: string, checkedIn: boolean) => {
      const res = await commitAction({ type: 'toggleCheckIn', memberId, checkedIn });
      if (!res.ok) return;
      const target = state.members.find((m) => m.id === memberId);
      showToast(
        'success',
        checkedIn
          ? `${target?.name ?? 'Cliente'} entró en la fila de caja.`
          : 'Saliste de la fila de caja.',
      );
    },
    [commitAction, state.members, showToast],
  );

  const handleRegisterMember = useCallback(
    async ({ password, ...input }: {
      name: string;
      phone: string;
      password?: string;
      referredByCode?: string;
      email?: string;
      birthday?: string;
      whatsappOptIn: boolean;
    }) => {
      const passwordHash = password ? await hashPassword(password) : undefined;
      const res = await commitAction({ type: 'registerMember', input: { ...input, passwordHash } });
      if (!res.ok) {
        return { ok: false, error: res.error };
      }
      const code = String(res.payload?.cardCode ?? '');
      const name = String(res.payload?.memberName ?? input.name);
      showToast('success', `Tarjeta ${code} creada para ${name}.`);
      return { ok: true, cardCode: code };
    },
    [commitAction, showToast],
  );

  const handleRegisterCustomer = useCallback(
    async (input: {
      name: string;
      phone: string;
      password?: string;
      email?: string;
      birthday?: string;
      whatsappOptIn: boolean;
    }) => {
      const { password, ...profile } = input;
      const passwordHash = password ? await hashPassword(password) : undefined;
      const result = await commitAction({ type: 'registerMember', input: { ...profile, passwordHash } });
      const token = result.payload?.token;
      const cardCode = result.payload?.cardCode;
      if (!result.ok || typeof token !== 'string' || typeof cardCode !== 'string') {
        return { ok: false, error: result.error ?? 'Inicia sesión para abrir tu tarjeta.' };
      }
      setCustomerAuthToken(token);
      showToast('success', 'Tarjeta ' + cardCode + ' creada.');
      return { ok: true, cardCode };
    },
    [commitAction, showToast],
  );

  const handleLoginCustomer = useCallback(
    async (phone: string, password: string) => {
      const result = await loginCustomer(router.businessId, phone, password);
      if (!result.ok || !result.token || !result.cardCode) return result;
      setCustomerAuthToken(result.token);
      if (result.state) setState(result.state);
      showToast('success', 'Sesión iniciada.');
      return result;
    },
    [router.businessId, showToast],
  );

  const handleUpdateMember = useCallback(
    async (
      memberId: string,
      updates: {
        name: string;
        phone: string;
        email?: string;
        birthday?: string;
        whatsappOptIn: boolean;
      },
    ) => {
      const res = await commitAction({ type: 'updateMember', memberId, updates });
      if (!res.ok) return { ok: false, error: res.error };
      showToast('success', 'Datos del cliente actualizados.');
      return { ok: true };
    },
    [commitAction, showToast],
  );

  const handleUpdateOwnProfile = useCallback(
    async (
      memberId: string,
      updates: {
        name: string;
        phone: string;
        email?: string;
        avatarUrl?: string | null;
        whatsappOptIn: boolean;
      },
    ) => {
      const res = await commitAction({
        type: 'updateMember',
        memberId,
        source: 'customer',
        updates,
      });
      if (!res.ok) return { ok: false, error: res.error };
      window.setTimeout(() => setMembershipsRefreshNonce((n) => n + 1), 350);
      showToast('success', 'Perfil actualizado.');
      return { ok: true };
    },
    [commitAction, showToast],
  );

  const handleChangeCustomerPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!customerAuthToken) return { ok: false, error: 'Tu sesión venció. Inicia sesión nuevamente.' };
      const newPasswordHash = await hashPassword(newPassword);
      return changeCustomerPassword(customerAuthToken, router.businessId, currentPassword, newPasswordHash);
    },
    [customerAuthToken, router.businessId],
  );

  const handleChangeOwnerPassword = useCallback(
    (currentPassword: string, newPassword: string) => ownerAuthToken
      ? changeOwnerPassword(ownerAuthToken, currentPassword, newPassword)
      : Promise.resolve({ ok: false, error: 'Tu sesión venció. Inicia sesión nuevamente.' }),
    [ownerAuthToken],
  );

  const handleSwitchCustomerBusiness = useCallback(
    (nextBusinessId: string, nextCardCode: string, nextBusinessName?: string) => {
      initialSyncDoneRef.current = false;
      seenPopupIdsRef.current.clear();
      setPopups([]);
      setNotificationsSheetOpen(false);

      router.setBusinessId(nextBusinessId);
      router.syncBusinessUrl(nextBusinessId, { cardCode: nextCardCode });
      router.setEntryMode({ kind: 'customer', cardCode: nextCardCode });
      setCustomerAuthToken(null);
      setState(EMPTY_STATE);
      window.scrollTo({ top: 0, behavior: 'auto' });

      if (nextBusinessName) {
        showToast('info', `Inicia sesión para abrir tu tarjeta en ${nextBusinessName}.`);
      }
    },
    [router, showToast],
  );

  const handleGoogleCustomerAuthenticated = useCallback(
    (payload: {
      cardCode: string;
      token: string;
      isNew?: boolean;
      memberName?: string;
      state?: LoyaltyState;
    }) => {
      setCustomerAuthToken(payload.token);
      if (payload.state) setState(payload.state);
      router.syncBusinessUrl(router.businessId, { cardCode: payload.cardCode });
      router.setEntryMode({ kind: 'customer', cardCode: payload.cardCode });
      const firstName = payload.memberName?.trim().split(/\s+/)[0];
      showToast(
        'success',
        payload.isNew
          ? `¡Bienvenido${firstName ? `, ${firstName}` : ''}! Tu tarjeta ${payload.cardCode} está lista.`
          : `Hola de nuevo${firstName ? `, ${firstName}` : ''}.`,
      );
    },
    [router, showToast],
  );

  const handleAdjustPoints = useCallback(
    async (memberId: string, delta: number, reason: string) => {
      const res = await commitAction({ type: 'adjustPoints', memberId, delta, reason });
      if (!res.ok) return { ok: false, error: res.error };
      const applied = Number(res.payload?.appliedDelta ?? delta);
      showToast(
        'success',
        `Saldo ajustado en ${applied > 0 ? `+${applied}` : applied} pts.`,
      );
      return { ok: true };
    },
    [commitAction, showToast],
  );

  const handleDeleteMember = useCallback(
    async (memberId: string) => {
      if (!(await commitAction({ type: 'deleteMember', memberId })).ok) return;
      showToast('info', 'Cliente eliminado del directorio.');
    },
    [commitAction, showToast],
  );

  const handleAwardPoints = useCallback(
    async (memberId: string, amount: number, note?: string) => {
      const res = await commitAction({ type: 'awardPoints', memberId, amount, note, registerId: unlockedRegisterId ?? undefined });
      if (!res.ok) return { ok: false, error: res.error };
      const pointsEarned = Number(res.payload?.pointsEarned ?? 0);
      const memberName = String(res.payload?.memberName ?? 'el cliente');
      showToast('success', `+${pointsEarned} pts sumados a ${memberName}.`);
      return { ok: true };
    },
    [commitAction, showToast, unlockedRegisterId],
  );

  const handleReverseTransaction = useCallback(
    async (transactionId: string) => {
      const res = await commitAction({ type: 'reverseTransaction', transactionId });
      if (res.ok) showToast('info', 'Movimiento anulado y saldo compensado.');
      return res;
    },
    [commitAction, showToast],
  );

  const handleRequestReward = useCallback(
    async (memberId: string, rewardId: string) => {
      const res = await commitAction({ type: 'requestReward', memberId, rewardId });
      if (!res.ok) {
        showToast('error', res.error ?? 'No se pudo solicitar el canje.');
        return;
      }
      showToast(
        'success',
        `Canje solicitado: ${String(res.payload?.rewardName ?? 'premio')}.`,
      );
    },
    [commitAction, showToast],
  );

  const handleResolveRedemption = useCallback(
    async (requestId: string, decision: 'approved' | 'rejected') => {
      const res = await commitAction({ type: 'resolveRedemption', requestId, decision });
      if (!res.ok) {
        showToast('error', res.error ?? 'No se pudo procesar la solicitud.');
        return;
      }
      showToast(
        decision === 'approved' ? 'success' : 'info',
        decision === 'approved'
          ? 'Premio entregado y cliente notificado.'
          : 'Solicitud rechazada y cliente notificado.',
      );
    },
    [commitAction, showToast],
  );

  const handleAddReward = useCallback(
    async (reward: Omit<Reward, 'id'>) => {
      const result = await commitAction({ type: 'addReward', reward });
      if (!result.ok) return result;
      showToast('success', `Premio "${reward.name}" creado.`);
      return result;
    },
    [commitAction, showToast],
  );

  const handleUpdateReward = useCallback(
    async (rewardId: string, updates: Partial<Omit<Reward, 'id'>>) => {
      const res = await commitAction({ type: 'updateReward', rewardId, updates });
      if (!res.ok) return { ok: false, error: res.error };
      showToast('success', 'Premio actualizado.');
      return { ok: true };
    },
    [commitAction, showToast],
  );

  const handleToggleRewardActive = useCallback(
    async (rewardId: string, active: boolean) => {
      if (!(await commitAction({ type: 'toggleRewardActive', rewardId, active })).ok) return;
      showToast('info', active ? 'Premio activado.' : 'Premio pausado.');
    },
    [commitAction, showToast],
  );

  const handleDeleteReward = useCallback(
    async (rewardId: string) => {
      if (!(await commitAction({ type: 'deleteReward', rewardId })).ok) return;
      showToast('info', 'Premio eliminado.');
    },
    [commitAction, showToast],
  );

  const handleCreatePromo = useCallback(
    async (input: {
      title: string;
      rewardName: string;
      description?: string;
      imageUrl?: string;
      totalQuota: number | null;
    }) => {
      const res = await commitAction({ type: 'createPromo', input });
      if (!res.ok) return { ok: false, error: res.error };
      showToast('success', `Promoción "${String(res.payload?.promoTitle ?? input.title)}" publicada.`);
      return { ok: true };
    },
    [commitAction, showToast],
  );

  const handleTogglePromoActive = useCallback(
    async (promoId: string, active: boolean) => {
      if (!(await commitAction({ type: 'togglePromoActive', promoId, active })).ok) return;
      showToast('info', active ? 'Promoción reactivada.' : 'Promoción terminada.');
    },
    [commitAction, showToast],
  );

  const handleReservePromotion = useCallback(
    async (
      promoId: string,
      input: { memberId?: string; memberName: string; phone: string },
    ) => {
      const res = await commitAction({ type: 'reservePromotion', promoId, input });
      if (!res.ok) {
        showToast('error', res.error ?? 'No se pudo reservar.');
        return { ok: false, error: res.error };
      }
      showToast('success', `Cupo reservado (${String(res.payload?.reservationCode ?? '')}).`);
      return { ok: true };
    },
    [commitAction, showToast],
  );

  const handleRedeemReservation = useCallback(
    async (reservationId: string) => {
      const res = await commitAction({ type: 'redeemReservation', reservationId });
      if (!res.ok) {
        showToast('error', res.error ?? 'No se pudo entregar el regalo.');
        return;
      }
      showToast('success', 'Regalo entregado y cupo actualizado.');
    },
    [commitAction, showToast],
  );

  const handleAddBranch = useCallback(
    async (input: { name: string; address?: string; password: string }) => {
      const pwCheck = validateRegisterPasswordInput(input.password, input.password);
      if (!pwCheck.ok) {
        return { ok: false, error: pwCheck.error };
      }
      const initialRegisterPasswordHash = await hashPassword(input.password);
      const action: RealtimeAction = {
        type: 'addBranch',
        input: {
          name: input.name,
          address: input.address,
          initialRegisterPasswordHash,
        },
      };
      const serverRes = await commitAction(action);
      if (!serverRes.ok) {
        return {
          ok: false,
          error: serverRes.error ?? 'No se pudo crear la sucursal.',
        };
      }
      showToast(
        'success',
        `Sucursal "${String(serverRes.payload?.branchName ?? input.name)}" agregada.`,
      );
      return { ok: true };
    },
    [commitAction, showToast],
  );

  const handleAddRegister = useCallback(
    async (branchId: string, name: string, password: string) => {
      const pwCheck = validateRegisterPasswordInput(password, password);
      if (!pwCheck.ok) {
        return { ok: false, error: pwCheck.error };
      }
      const passwordHash = await hashPassword(password);
      const action: RealtimeAction = {
        type: 'addRegister',
        branchId,
        name,
        passwordHash,
      };
      const serverRes = await commitAction(action);
      if (!serverRes.ok) {
        return {
          ok: false,
          error: serverRes.error ?? 'No se pudo crear la caja.',
        };
      }
      showToast(
        'success',
        `${String(serverRes.payload?.registerName ?? name)} agregada.`,
      );
      return { ok: true };
    },
    [commitAction, showToast],
  );

  const handleToggleBranchOpen = useCallback(
    async (branchId: string, isOpen: boolean) => {
      const res = await commitAction({ type: 'toggleBranchOpen', branchId, isOpen });
      if (!res.ok) {
        if (res.error) showToast('error', res.error);
        return;
      }
      if (!isOpen && unlockedRegisterId) {
        const unlockedReg = state.registers.find((r) => r.id === unlockedRegisterId);
        if (unlockedReg?.branchId === branchId) {
          setUnlockedRegisterId(null);
        }
      }
      const branch = state.branches.find((b) => b.id === branchId);
      showToast(
        'info',
        isOpen
          ? `${branch?.name ?? 'Sucursal'} abierta.`
          : `${branch?.name ?? 'Sucursal'} cerrada.`,
      );
    },
    [commitAction, unlockedRegisterId, state.registers, state.branches, showToast],
  );

  const handleSetRegisterPassword = useCallback(
    async (registerId: string, password: string) => {
      const pwCheck = validateRegisterPasswordInput(password, password);
      if (!pwCheck.ok) {
        return { ok: false, error: pwCheck.error };
      }
      const passwordHash = await hashPassword(password);
      const action: RealtimeAction = {
        type: 'setRegisterPassword',
        registerId,
        passwordHash,
      };
      const serverRes = await commitAction(action);
      if (!serverRes.ok) {
        return {
          ok: false,
          error: serverRes.error ?? 'No se pudo guardar la contraseña.',
        };
      }
      const target = state.registers.find((r) => r.id === registerId);
      showToast(
        'success',
        `Contraseña actualizada para ${target?.name ?? 'la caja'}.`,
      );
      return { ok: true };
    },
    [state.registers, commitAction, showToast],
  );

  const handleUnlockRegister = useCallback(
    async (
      registerId: string,
      password: string,
      options?: { navigateToCashier?: boolean },
    ): Promise<{ ok: boolean; error?: string; needsPasswordSetup?: boolean }> => {
      const reg = state.registers.find((r) => r.id === registerId);
      if (!reg) {
        return { ok: false, error: 'Caja no encontrada.' };
      }
      if (!(reg.hasPassword ?? Boolean(reg.passwordHash))) {
        return {
          ok: false,
          needsPasswordSetup: true,
          error:
            'Esta caja no tiene contraseña configurada. Crea una contraseña antes de abrirla.',
        };
      }
      const serverRes = await dispatchAction({
        type: 'openRegister',
        registerId,
        password,
      });
      if (!serverRes.ok) {
        return {
          ok: false,
          error: serverRes.error ?? 'No se pudo abrir la caja.',
        };
      }
      setUnlockedRegisterId(registerId);
      if (options?.navigateToCashier) {
        router.selectTab('cashier');
      }
      showToast('success', `${reg.name} abierta en este dispositivo.`);
      return { ok: true };
    },
    [state, dispatchAction, router, showToast],
  );

  const handleCloseRegister = useCallback(
    async (registerId: string) => {
      const res = await commitAction({ type: 'closeRegister', registerId });
      if (!res.ok) {
        if (res.error) showToast('error', res.error);
        return;
      }
      if (unlockedRegisterId === registerId) {
        setUnlockedRegisterId(null);
      }
      const target = state.registers.find((r) => r.id === registerId);
      showToast('info', `${target?.name ?? 'Caja'} cerrada.`);
    },
    [commitAction, unlockedRegisterId, state.registers, showToast],
  );

  const handleAddStaff = useCallback(
    async (input: { name: string; role: 'Dueño' | 'Cajero'; pin: string }) => {
      const res = await commitAction({ type: 'addStaff', input });
      if (!res.ok) return { ok: false, error: res.error };
      showToast('success', `${String(res.payload?.staffName ?? input.name)} agregado al equipo.`);
      return { ok: true };
    },
    [commitAction, showToast],
  );

  const handleUpdateStaffPin = useCallback(
    async (staffId: string, newPin: string) => {
      const res = await commitAction({ type: 'updateStaffPin', staffId, newPin });
      if (!res.ok) return { ok: false, error: res.error };
      showToast('success', 'PIN actualizado.');
      return { ok: true };
    },
    [commitAction, showToast],
  );

  const handleRemoveStaff = useCallback(
    async (staffId: string) => {
      if (!(await commitAction({ type: 'removeStaff', staffId })).ok) return;
      showToast('info', 'Integrante retirado del equipo.');
    },
    [commitAction, showToast],
  );

  const handleApplySuggestedRewards = useCallback(
    async (businessType: BusinessType) => {
      if (!(await commitAction({ type: 'applySuggestedRewards', businessType })).ok) return;
      showToast('success', `Premios sugeridos cargados para ${businessType}.`);
    },
    [commitAction, showToast],
  );

  const handleNavigateMembersSegment = useCallback(
    (segment: MemberSegmentFilter) => {
      setMemberSegmentFilter(segment);
      router.selectTab('members');
    },
    [router],
  );

  const ownerNotifications = useMemo(
    () => getNotificationsForView(state.notifications, 'owner'),
    [state.notifications],
  );
  const ownerUnreadCount = useMemo(
    () => getUnreadNotificationCount(state.notifications, 'owner'),
    [state.notifications],
  );
  const customerNotifications = useMemo(
    () => getNotificationsForView(state.notifications, 'customer', activeCustomerMember?.id),
    [state.notifications, activeCustomerMember?.id],
  );
  const customerUnreadCount = useMemo(
    () => getUnreadNotificationCount(state.notifications, 'customer', activeCustomerMember?.id),
    [state.notifications, activeCustomerMember?.id],
  );

  const handleMarkNotificationsRead = useCallback(
    async (role: 'owner' | 'customer', memberId?: string) => {
      if (role === 'customer' && !memberId) return;
      await commitAction({ type: 'markNotificationsRead', role, memberId });
    },
    [commitAction],
  );

  const handleOwnerPopupAction = useCallback(
    (notification: AppNotification) => {
      if (notification.targetTab) {
        router.selectTab(notification.targetTab);
      } else {
        router.selectTab('cashier');
      }
    },
    [router],
  );

  const handleCustomerPopupAction = useCallback(() => {
    const el = document.getElementById('cliente-historial');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Derived counters
  const waitingCount = state.members.filter((m) => m.checkedIn).length;
  const pendingRedemptionsCount = state.redemptions.filter(
    (r) => r.status === 'pending',
  ).length;
  const cashierBadge = waitingCount + pendingRedemptionsCount;
  const firstWaitingMember = state.members.find((m) => m.checkedIn);

  const desktopNavItems: Array<{
    id: FloatingNavItem['id'] & string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'inicio', label: 'Inicio', icon: Home },
    { id: 'cashier', label: 'Caja', icon: Store, badge: cashierBadge },
    { id: 'members', label: 'Clientes', icon: Users },
    { id: 'rewards', label: 'Premios', icon: Gift },
    { id: 'promotions', label: 'Promociones', icon: Megaphone },
    { id: 'registers', label: 'Cajas', icon: MonitorSmartphone },
    { id: 'settings', label: 'Ajustes', icon: Settings },
  ];

  const mobileNavItems: FloatingNavItem[] = [
    { id: 'inicio', label: 'Inicio', icon: Home },
    { id: 'cashier', label: 'Caja', icon: Store, badge: cashierBadge },
    { id: 'members', label: 'Clientes', icon: Users },
    { id: 'promotions', label: 'Promos', icon: Megaphone },
    { id: 'more', label: 'Más', icon: LayoutGrid },
  ];

  const isMobileMoreActive =
    router.activeTab === 'rewards' ||
    router.activeTab === 'registers' ||
    router.activeTab === 'settings';

  // Commercial landing page (default root entry)
  if (router.entryMode.kind === 'landing' && !ownerAuthToken) {
    return (
      <div style={accentCssVars as React.CSSProperties}>
        <AuraLandingView
          onOpenOwnerRegister={(type) => {
            setInitialBusinessType(type);
            setOwnerLoginInitialTab('register');
            router.setEntryMode({ kind: 'staff' });
            window.scrollTo({ top: 0, behavior: 'auto' });
          }}
          onOpenOwnerLogin={(type) => {
            setInitialBusinessType(type);
            setOwnerLoginInitialTab('login');
            router.setEntryMode({ kind: 'staff' });
            window.scrollTo({ top: 0, behavior: 'auto' });
          }}
        />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    );
  }

  // Standalone customer QR wallet / first-time guest view
  if (isCustomerMode) {
    const activeCustomerMode: 'guest' | 'card' | 'register' =
      router.entryMode.kind === 'customer' && customerAuthToken
        ? 'card'
        : router.entryMode.kind === 'register'
        ? 'register'
        : 'guest';

    return (
      <div
        className="relative min-h-screen"
        style={accentCssVars as React.CSSProperties}
      >
        <LiquidGlassDefs />
        <div className="ambient-canvas" aria-hidden="true">
          <img src={GLASS_BACKDROP_IMAGE} alt="" className="ambient-canvas-img" />
        </div>

        <CustomerWalletView
          key={router.businessId}
          state={state}
          businessId={router.businessId}
          mode={activeCustomerMode}
          memberCode={activeCardCode}
          openLogin={router.entryMode.kind === 'customer' && !customerAuthToken}
          onToggleCheckIn={handleToggleCheckIn}
          onRequestReward={handleRequestReward}
          onLoginCustomer={handleLoginCustomer}
          onRegisterCustomer={handleRegisterCustomer}
          onGoogleCustomerAuthenticated={handleGoogleCustomerAuthenticated}
          onUpdateOwnProfile={handleUpdateOwnProfile}
          onChangeOwnPassword={handleChangeCustomerPassword}
          onOwnerAuthenticated={handleOwnerAuthenticated}
          onReservePromotion={handleReservePromotion}
          onCopyText={handleCopyText}
          unreadNotificationsCount={customerUnreadCount}
          onOpenNotifications={plan.features.liveAlerts ? () => setNotificationsSheetOpen(true) : undefined}
          memberships={customerMemberships}
          membershipsLoading={customerMembershipsLoading}
          onSwitchBusiness={handleSwitchCustomerBusiness}
          onSwitchToCard={(code) => {
            router.syncBusinessUrl(router.businessId, { cardCode: code });
            router.setEntryMode({ kind: 'customer', cardCode: code });
          }}
          onSwitchToGuest={() => {
            setPopups([]);
            setCustomerAuthToken(null);
            setState(EMPTY_STATE);
            void logoutOwner(customerAuthToken);
            void signOutGoogleAccount();
            router.syncBusinessUrl(router.businessId, 'cliente');
            router.setEntryMode({ kind: 'guest' });
          }}
        />

        <NotificationsSheet
          open={notificationsSheetOpen}
          title="Tus avisos"
          notifications={customerNotifications}
          role="customer"
          onClose={() => setNotificationsSheetOpen(false)}
          onMarkAllRead={() =>
            handleMarkNotificationsRead('customer', activeCustomerMember?.id)
          }
          onSelectNotification={() => handleCustomerPopupAction()}
        />

        <RealtimePopupStack
          popups={plan.features.liveAlerts ? popups : []}
          onDismiss={dismissPopup}
          onAction={() => handleCustomerPopupAction()}
          actionLabelFor={() => 'Ver movimientos'}
        />

        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    );
  }

  // Owner login gate (staff panel requires owner authentication)
  if (!ownerAuthToken) {
    return (
      <div style={accentCssVars as React.CSSProperties}>
        <OwnerLoginView
          businessName={state.config.name}
          businessLogoUrl={state.config.logoUrl}
          initialBusinessType={initialBusinessType}
          initialTab={ownerLoginInitialTab}
          status={ownerStatus}
          statusLoading={ownerStatusLoading}
          statusError={ownerStatusError}
          onRetryStatus={() => void loadOwnerStatus(ownerAuthToken, router.businessId)}
          onAuthenticated={handleOwnerAuthenticated}
          onBackToLanding={() => {
            setPopups([]);
            router.syncBusinessUrl(router.businessId, 'landing');
            router.setEntryMode({ kind: 'landing' });
            window.scrollTo({ top: 0, behavior: 'auto' });
          }}
        />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    );
  }

  const memberStack = router.stacks.members;
  const topMemberRoute = memberStack[memberStack.length - 1];
  const pushedMemberId =
    topMemberRoute?.type === 'memberDetail' ? topMemberRoute.memberId : null;
  const openPlans = () => {
    setShowPlanSettings(true);
    router.selectTab('settings');
  };
  const exportCsv = plan.features.csv ? async () => {
    try { await exportCustomersCsv(ownerAuthToken); }
    catch (reason) { showToast('error', reason instanceof Error ? reason.message : 'No se pudo exportar la lista de clientes.'); }
  } : undefined;

  return (
    <div
      className="relative min-h-screen"
      style={accentCssVars as React.CSSProperties}
    >
      <LiquidGlassDefs />

      <div className="ambient-canvas no-print" aria-hidden="true">
        <img src={GLASS_BACKDROP_IMAGE} alt="" className="ambient-canvas-img" />
      </div>

      <div className="scroll-edge-top no-print" aria-hidden="true" />
      <div className="scroll-edge-bottom no-print md:hidden" aria-hidden="true" />

      {/* Floating Header — Permanent Hover State of ThreeUI Generate Button */}
      <header className="no-print pointer-events-none sticky top-0 z-40 px-3 pt-[max(0.45rem,env(safe-area-inset-top))] sm:px-6 sm:pt-3">
        <div className="threeui-header-bar pointer-events-auto mx-auto flex h-[48px] max-w-[1180px] items-center justify-between gap-3 rounded-full px-4 sm:h-[58px] sm:px-5">
          <button
            type="button"
            onClick={() => router.selectTab('inicio')}
            className="inline-flex min-w-0 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap text-[16px] font-bold tracking-[-0.03em] text-[var(--brand-fill-ink)] sm:text-[17px]"
          >
            {state.config.logoUrl ? (
              <img
                src={state.config.logoUrl}
                alt={state.config.name}
                className="h-7 w-7 shrink-0 rounded-full border border-white/25 object-cover sm:h-8 sm:w-8"
              />
            ) : (
              <ThreeUISparkleIcon lit className="h-[18px] w-[18px] sm:h-[20px] sm:w-[20px]" />
            )}
            <span className="max-w-[140px] truncate sm:max-w-[180px]">
              <ThreeUIAnimatedText text={state.config.name.trim() || 'AuraPuntos'} />
            </span>
          </button>

          {/* Desktop Center Navigation */}
          <nav
            aria-label="Navegación principal"
            className="hidden items-center gap-1 md:flex"
          >
            {desktopNavItems.map((item) => {
              if (item.id === 'more') return null;
              const active = router.activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => router.selectTab(item.id as Exclude<FloatingNavItem['id'], 'more'>)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[12.5px] font-semibold transition-all lg:px-3.5 lg:text-[13px] ${
                    active
                      ? 'threeui-btn threeui-btn--active text-[var(--brand-fill-ink)]'
                      : 'btn-inactive-hover-dark text-[var(--brand-fill-ink-muted)]'
                  }`}
                >
                  <span>{item.label}</span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                        active
                          ? aspectMode === 'color'
                            ? 'bg-[var(--brand-fill-ctrl-bg)] text-[var(--brand-fill-ink)]'
                            : 'accent-solid'
                          : 'bg-[var(--brand-fill-ctrl-bg)] text-[var(--brand-fill-ink)]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right header controls: notifications bell + guest preview button */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {plan.features.liveAlerts && <button
              type="button"
              onClick={() => setNotificationsSheetOpen(true)}
              aria-label={`Notificaciones${ownerUnreadCount > 0 ? `, ${ownerUnreadCount} sin leer` : ''}`}
              className="brand-header-ctrl relative inline-flex min-h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-all sm:min-h-[38px] sm:w-[38px]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {ownerUnreadCount > 0 && (
                <span className="accent-solid absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9.5px] font-bold leading-none ring-1 ring-[var(--brand-fill-base)] tabular-nums">
                  {ownerUnreadCount > 9 ? '9+' : ownerUnreadCount}
                </span>
              )}
            </button>}

            <button
              type="button"
              onClick={handleOwnerLogout}
              aria-label="Cerrar sesión de dueño"
              title="Cerrar sesión"
              className="brand-header-ctrl inline-flex min-h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-all sm:min-h-[38px] sm:w-auto sm:gap-1.5 sm:px-3.5 sm:text-[12.5px] sm:font-semibold"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1180px] px-4 pb-[152px] pt-4 sm:px-6 sm:pt-6 md:pb-14">
        <div key={router.activeTab} className="view-enter">
          {router.activeTab === 'inicio' && (
            <InicioView
              state={state}
              onExportCsv={exportCsv}
              onSelectTransaction={(txId) =>
                router.openSheet({ type: 'transactionDetail', txId })
              }
              onNavigateMembersSegment={handleNavigateMembersSegment}
            />
          )}

          {router.activeTab === 'cashier' && (
            <CashierView
              state={state}
              unlockedRegisterId={unlockedRegisterId}
              onUnlockRegister={handleUnlockRegister}
              onOpenSetRegisterPassword={(registerId) =>
                router.openSheet({ type: 'setRegisterPassword', registerId })
              }
              onLock={() => setUnlockedRegisterId(null)}
              onAwardPoints={handleAwardPoints}
              onResolveRedemption={handleResolveRedemption}
              onToggleDoublePoints={(active) =>
                handleUpdateConfig({ doublePointsActive: active })
              }
              onOpenLedger={() => router.selectTab('inicio')}
              onSelectTransaction={(txId) =>
                router.openSheet({ type: 'transactionDetail', txId })
              }
            />
          )}

          {router.activeTab === 'members' && (
            <MembersView
              state={state}
              onExportCsv={exportCsv}
              pushedMemberId={pushedMemberId}
              segmentFilter={memberSegmentFilter}
              onChangeSegmentFilter={setMemberSegmentFilter}
              onPushMember={(memberId) =>
                router.pushRoute('members', { type: 'memberDetail', memberId })
              }
              onPopMember={() => router.popRoute('members')}
              onOpenNewMemberSheet={() => router.openSheet({ type: 'newMember' })}
              onOpenEditMemberSheet={(memberId) =>
                router.openSheet({ type: 'editMember', memberId })
              }
              onOpenAdjustPointsSheet={(memberId) =>
                router.openSheet({ type: 'adjustPoints', memberId })
              }
              onDeleteMember={handleDeleteMember}
              onCopyText={handleCopyText}
            />
          )}

          {router.activeTab === 'rewards' && (
            <RewardsView
              state={state}
              onOpenNewRewardSheet={() => router.openSheet({ type: 'newReward' })}
              onOpenEditRewardSheet={(rewardId) =>
                router.openSheet({ type: 'editReward', rewardId })
              }
              onToggleRewardActive={handleToggleRewardActive}
              onDeleteReward={handleDeleteReward}
            />
          )}

          {router.activeTab === 'promotions' && (
            plan.features.promotions ? <PromotionsView
              state={state}
              onOpenNewPromoSheet={() => router.openSheet({ type: 'newPromo' })}
              onTogglePromoActive={handleTogglePromoActive}
              onRedeemReservation={handleRedeemReservation}
              onUpdateConfig={handleUpdateConfig}
              onCopyText={handleCopyText}
              onNavigateMembersSegment={handleNavigateMembersSegment}
              onNavigateRewards={() => router.selectTab('rewards')}
            /> : <section className="surface-content space-y-3 rounded-[24px] p-5 sm:p-6">
              <h1 className="text-2xl font-bold tracking-tight">Promociones con cupo y reserva QR</h1>
              <p className="text-sm text-zinc-700">Crea ofertas con cupos y permite que tus clientes reserven desde su tarjeta. Disponible en Negocio y Multi-sucursal.</p>
              <button type="button" onClick={openPlans} className="btn-secondary min-h-11 rounded-xl px-4 text-sm font-semibold">Ver planes</button>
            </section>
          )}

          {router.activeTab === 'registers' && (
            <RegistersTeamView
              state={state}
              onOpenPlans={openPlans}
              unlockedRegisterId={unlockedRegisterId}
              onOpenNewBranchSheet={() => router.openSheet({ type: 'newBranch' })}
              onToggleBranchOpen={handleToggleBranchOpen}
              onOpenNewRegisterSheet={(branchId) =>
                router.openSheet({ type: 'newRegister', branchId })
              }
              onRequestOpenRegister={(registerId) =>
                router.openSheet({ type: 'openRegisterPrompt', registerId })
              }
              onCloseRegister={handleCloseRegister}
              onOpenSetRegisterPassword={(registerId) =>
                router.openSheet({ type: 'setRegisterPassword', registerId })
              }
              onGoToCashier={() => router.selectTab('cashier')}
              onOpenNewStaffSheet={() => router.openSheet({ type: 'newStaff' })}
              onOpenEditStaffPinSheet={(staffId) =>
                router.openSheet({ type: 'editStaffPin', staffId })
              }
              onRemoveStaff={handleRemoveStaff}
            />
          )}

          {router.activeTab === 'settings' && (
            <SettingsView
              state={state}
              ownerToken={ownerAuthToken}
              onChangePassword={handleChangeOwnerPassword}
              initialTab={showPlanSettings ? 'plan' : 'brand'}
              onUpdateConfig={handleUpdateConfig}
              onApplySuggestedRewards={handleApplySuggestedRewards}
              onCopyText={handleCopyText}
            />
          )}
        </div>
      </main>

      <footer className="no-print mx-auto hidden max-w-[1180px] items-center justify-between gap-4 px-6 pb-8 text-xs text-[#5c5c61] md:flex">
        <span>AuraPuntos · {state.config.name}</span>
        <span>Sistema de fidelización y puntos digitales</span>
      </footer>

      <FloatingTabBar
        items={mobileNavItems}
        activeTab={router.activeTab}
        minimized={router.isTabBarMinimized}
        onSelectTab={router.selectTab}
        onOpenMore={() => router.openSheet({ type: 'moreMenu' })}
        isMoreActive={isMobileMoreActive}
        accessory={
          firstWaitingMember && router.activeTab !== 'cashier'
            ? {
                label: `${waitingCount} en fila`,
                detail: `Cobrar a ${firstWaitingMember.name.split(' ')[0]}`,
                onClick: () =>
                  router.openSheet({
                    type: 'awardSheet',
                    memberId: firstWaitingMember.id,
                  }),
              }
            : null
        }
      />

      <AppSheets
        sheet={router.activeSheet}
        state={state}
        onClose={router.closeSheet}
        onRegisterMember={handleRegisterMember}
        onUpdateMember={handleUpdateMember}
        onAdjustPoints={handleAdjustPoints}
        onAwardPoints={handleAwardPoints}
        onAddReward={handleAddReward}
        onUpdateReward={handleUpdateReward}
        onReverseTransaction={handleReverseTransaction}
        onCreatePromo={handleCreatePromo}
        onAddBranch={handleAddBranch}
        onAddRegister={handleAddRegister}
        onUnlockRegister={(registerId, password) =>
          handleUnlockRegister(registerId, password, { navigateToCashier: true })
        }
        onSetRegisterPassword={handleSetRegisterPassword}
        onSwitchToSetRegisterPassword={(registerId) =>
          router.openSheet({ type: 'setRegisterPassword', registerId })
        }
        onAddStaff={handleAddStaff}
        onUpdateStaffPin={handleUpdateStaffPin}
        onSelectTab={router.selectTab}
      />

      <NotificationsSheet
        open={notificationsSheetOpen}
        title="Notificaciones del panel"
        notifications={ownerNotifications}
        role="owner"
        onClose={() => setNotificationsSheetOpen(false)}
        onMarkAllRead={() => handleMarkNotificationsRead('owner')}
        onSelectNotification={handleOwnerPopupAction}
      />

      <RealtimePopupStack
        popups={plan.features.liveAlerts ? popups : []}
        onDismiss={dismissPopup}
        onAction={handleOwnerPopupAction}
        actionLabelFor={(n) =>
          n.targetTab === 'cashier'
            ? 'Ir a Caja'
            : n.targetTab === 'promotions'
            ? 'Ver Promociones'
            : n.targetTab === 'members'
            ? 'Ver Clientes'
            : 'Ver en Inicio'
        }
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
