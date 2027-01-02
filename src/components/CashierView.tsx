import { purchaseRule } from './purchaseRule';
import { needsRateReview } from '../utils/profitability';
import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Search,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { getBusinessTypePreset } from '../data/seed';
import { LoyaltyState } from '../types/loyalty';
import {
  calculatePurchaseRewards,
  parsePurchaseAmount,
  computeDashboardMetrics,
  formatCurrency,
  formatDateTime,
  formatRelativeDate,
} from '../utils/loyaltyLogic';
import { ScrollReveal } from './ScrollReveal';
import {
  ThreeUIAnimatedText,
  ThreeUISparkleIcon,
} from './ThreeUIButtonContent';

interface CashierViewProps {
  state: LoyaltyState;
  unlockedRegisterId: string | null;
  onUnlockRegister: (
    registerId: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string; needsPasswordSetup?: boolean }>;
  onOpenSetRegisterPassword: (registerId: string) => void;
  onLock: () => void;
  onAwardPoints: (
    memberId: string,
    amount: number,
    note?: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onResolveRedemption: (requestId: string, decision: 'approved' | 'rejected') => void;
  onToggleDoublePoints: (active: boolean) => void;
  onOpenLedger: () => void;
  onSelectTransaction: (txId: string) => void;
}

export function CashierView({
  state,
  unlockedRegisterId,
  onUnlockRegister,
  onOpenSetRegisterPassword,
  onLock,
  onAwardPoints,
  onResolveRedemption,
  onToggleDoublePoints,
  onOpenLedger,
  onSelectTransaction,
}: CashierViewProps) {
  const businessPreset = getBusinessTypePreset(state.config.type);
  const businessLabel =
    state.config.type === 'Otro tipo de negocio' && state.config.customBusinessType?.trim()
      ? state.config.customBusinessType.trim()
      : state.config.type;

  const [selectedRegisterId, setSelectedRegisterId] = useState<string>(
    unlockedRegisterId ?? state.activeRegisterId ?? state.registers[0]?.id ?? '',
  );
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    state.members.find((m) => m.checkedIn)?.id ?? state.members[0]?.id ?? '',
  );
  const [amountInput, setAmountInput] = useState(() =>
    String(businessPreset.quickAmounts[2] ?? businessPreset.quickAmounts[0] ?? 15000),
  );
  const [noteInput, setNoteInput] = useState(() => businessPreset.defaultPurchaseNote);
  const [awarding, setAwarding] = useState(false);
  const [awardError, setAwardError] = useState<string | null>(null);
  const prevBusinessTypeRef = useRef(state.config.type);

  useEffect(() => {
    if (prevBusinessTypeRef.current !== state.config.type) {
      prevBusinessTypeRef.current = state.config.type;
      const nextPreset = getBusinessTypePreset(state.config.type);
      setAmountInput(
        String(nextPreset.quickAmounts[2] ?? nextPreset.quickAmounts[0] ?? 15000),
      );
      setNoteInput(nextPreset.defaultPurchaseNote);
    }
  }, [state.config.type]);

  useEffect(() => {
    if (
      state.registers.length > 0 &&
      !state.registers.some((r) => r.id === selectedRegisterId)
    ) {
      setSelectedRegisterId(state.registers[0].id);
    }
  }, [state.registers, selectedRegisterId]);

  const activeRegister = unlockedRegisterId
    ? state.registers.find((r) => r.id === unlockedRegisterId)
    : undefined;
  const activeBranch = activeRegister
    ? state.branches.find((b) => b.id === activeRegister.branchId)
    : undefined;
  const locked =
    !activeRegister || !(activeRegister.hasPassword ?? activeRegister.passwordHash) || !activeRegister.isOpen;

  if (locked) {
    const targetReg =
      state.registers.find((r) => r.id === selectedRegisterId) ?? state.registers[0];
    const hasPassword = Boolean(targetReg?.hasPassword ?? targetReg?.passwordHash);

    return (
      <div className="mx-auto max-w-md py-8">
        <div className="surface-content rounded-[28px] p-7">
          <div className="text-center">
            <div className="brand-icon-box mx-auto flex h-12 w-12 items-center justify-center rounded-2xl">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-xl font-bold tracking-tight text-[#111113]">
              Abrir caja con contraseña
            </h1>
            <p className="mt-1.5 text-sm text-[#6e6e73]">
              Las cajas no se abren sin su contraseña. Selecciona la caja y escribe su clave.
            </p>
          </div>

          {state.registers.length === 0 ? (
            <p className="mt-6 rounded-[14px] bg-black/[0.04] px-4 py-3 text-center text-sm text-[#5c5c61]">
              Aún no tienes cajas creadas. Agrégalas en «Cajas y equipo».
            </p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!targetReg || unlocking) return;
                if (!hasPassword) {
                  onOpenSetRegisterPassword(targetReg.id);
                  return;
                }
                setPinError(null);
                setUnlocking(true);
                const res = await onUnlockRegister(targetReg.id, passwordInput);
                setUnlocking(false);
                if (!res.ok) {
                  setPinError(res.error ?? 'Contraseña de caja incorrecta.');
                  return;
                }
                setPasswordInput('');
                setPinError(null);
              }}
              className="mt-6 space-y-4"
            >
              <div>
                <label
                  htmlFor="cashier-register-select"
                  className="block text-xs font-semibold text-[#3a3a3c]"
                >
                  Sucursal y caja
                </label>
                <select
                  id="cashier-register-select"
                  value={targetReg?.id ?? ''}
                  onChange={(e) => {
                    setSelectedRegisterId(e.target.value);
                    setPasswordInput('');
                    setPinError(null);
                  }}
                  className="ios-input mt-1.5 min-h-[48px] w-full cursor-pointer rounded-[14px] px-3.5 text-[14.5px] font-medium"
                >
                  {state.registers.map((r) => {
                    const br = state.branches.find((b) => b.id === r.branchId);
                    return (
                      <option key={r.id} value={r.id}>
                        {br ? `${br.name} · ` : ''}
                        {r.name}
                        {(r.hasPassword ?? r.passwordHash) ? '' : ' (sin contraseña)'}
                      </option>
                    );
                  })}
                </select>
              </div>

              {!hasPassword && targetReg ? (
                <div className="space-y-3 rounded-[16px] border border-amber-200 bg-amber-50 p-4 text-left">
                  <p className="text-[13px] font-medium text-amber-900">
                    <strong>{targetReg.name}</strong> aún no tiene contraseña configurada. Crea una
                    para poder abrirla.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenSetRegisterPassword(targetReg.id)}
                    className="btn-secondary inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-4 text-[13.5px] font-semibold text-[#111113]"
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    Crear contraseña de caja
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="cashier-pin"
                      className="block text-xs font-semibold text-[#3a3a3c]"
                    >
                      Contraseña de {targetReg?.name ?? 'la caja'}
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="cashier-pin"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="off"
                        value={passwordInput}
                        onChange={(e) => {
                          setPasswordInput(e.target.value);
                          if (pinError) setPinError(null);
                        }}
                        placeholder="Escribe la contraseña"
                        className="ios-input min-h-[50px] w-full rounded-[16px] pl-4 pr-12 text-[15px]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                        className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#5c5c61] hover:bg-black/[0.06] hover:text-[#111113]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {pinError && (
                    <p role="alert" className="text-xs font-medium text-red-700">
                      {pinError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={unlocking}
                    className="glass-tinted min-h-[48px] w-full cursor-pointer rounded-[16px] px-5 text-[15px] font-semibold disabled:opacity-60"
                  >
                    {unlocking ? 'Verificando...' : 'Abrir caja'}
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    );
  }

  const metrics = computeDashboardMetrics(state);
  const checkedInMembers = state.members.filter((m) => m.checkedIn);
  const pendingRedemptions = state.redemptions.filter((r) => r.status === 'pending');

  const q = searchQuery.trim().toLowerCase();
  const filteredMembers = state.members.filter((m) => {
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.code.toLowerCase().includes(q) ||
      m.phone.toLowerCase().includes(q)
    );
  });

  const selectedMember = filteredMembers.find((m) => m.id === selectedMemberId);

  const numericAmount = parsePurchaseAmount(amountInput);
  const { points: calculatedPoints, xp } = calculatePurchaseRewards(numericAmount, state.config);

  const handleAwardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember || awarding || calculatedPoints <= 0) return;
    setAwarding(true);
    const res = await onAwardPoints(
      selectedMember.id,
      numericAmount,
      noteInput.trim() || businessPreset.defaultPurchaseNote,
    );
    setAwarding(false);
    if (!res.ok) {
      setAwardError(res.error ?? 'No se pudo sumar puntos.');
      return;
    }
    setAwardError(null);
    setAmountInput('');
    setNoteInput(businessPreset.defaultPurchaseNote);
  };

  return (
    <div className="space-y-5">
      {needsRateReview(state) && (
        <p role="status" className="surface-content rounded-2xl p-4 text-sm">
          Se mantiene la regla anterior. Revisa la calculadora en Ajustes al cambiar los premios o la reserva.
        </p>
      )}
      {/* iOS Large Title Row (clean, unboxed above solid grouped cards) */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-0.5">
        <div>
          <p className="text-[12px] font-medium text-[#6e6e73] tabular-nums">
            {activeBranch ? `${activeBranch.name} · ` : ''}
            {activeRegister.name} ·{' '}
            {purchaseRule(state.config)} ·{' '}
            {businessLabel}
          </p>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#111113] sm:text-[32px]">
            Caja
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleDoublePoints(!state.config.doublePointsActive)}
            aria-pressed={state.config.doublePointsActive}
            className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[12px] font-semibold transition-all ${
              state.config.doublePointsActive
                ? 'threeui-btn threeui-btn--active'
                : 'btn-secondary'
            }`}
          >
            {state.config.doublePointsActive ? (
              <>
                <ThreeUISparkleIcon lit className="h-3.5 w-3.5" />
                <ThreeUIAnimatedText text="2× activo" />
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Puntos 2×</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onLock}
            className="btn-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[12px] font-semibold"
          >
            <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
            Bloquear
          </button>
        </div>
      </div>

      {/* Unified Architectural KPI Bar (2×2 on phone, 4 across on desktop) */}
      <ScrollReveal>
        <section
          aria-label="Estado del mostrador"
          className="grid grid-cols-2 gap-px overflow-hidden rounded-[22px] border border-black/[0.08] bg-black/[0.075] shadow-[0_1px_2px_rgba(0,0,0,0.03)] lg:grid-cols-4"
        >
          <div className="bg-white px-4 py-3.5 sm:px-5">
            <p className="text-[12px] font-medium text-[#5c5c61]">En fila</p>
            <p className="mt-0.5 text-[24px] font-bold tracking-tight text-[#111113] tabular-nums">
              {metrics.checkedInCount}
            </p>
          </div>

          <div className="bg-white px-4 py-3.5 sm:px-5">
            <p className="text-[12px] font-medium text-[#5c5c61]">Canjes pendientes</p>
            <p className="mt-0.5 text-[24px] font-bold tracking-tight text-[#111113] tabular-nums">
              {metrics.pendingRedemptions}
            </p>
          </div>

          <div className="bg-white px-4 py-3.5 sm:px-5">
            <p className="text-[12px] font-medium text-[#5c5c61]">Ventas hoy</p>
            <p className="mt-0.5 text-[22px] font-bold tracking-tight text-[#111113] tabular-nums sm:text-[24px]">
              {formatCurrency(metrics.todaySales, state.config.currencySymbol)}
            </p>
          </div>

          <div className="bg-white px-4 py-3.5 sm:px-5">
            <p className="text-[12px] font-medium text-[#5c5c61]">Pts emitidos</p>
            <p className="mt-0.5 text-[24px] font-bold tracking-tight text-[#111113] tabular-nums">
              +{metrics.todayPointsIssued}
            </p>
          </div>
        </section>
      </ScrollReveal>

      {/* Main POS Grid: on mobile put terminal first for immediate thumb action */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Award Purchase Points Terminal (Primary Action Zone) */}
        <ScrollReveal delayMs={50} className="order-1 lg:order-2 lg:col-span-7">
          <section className="surface-content rounded-[24px] p-5">
          <h2 className="text-[17px] font-semibold tracking-tight text-[#111113]">
            Sumar puntos
          </h2>

          <div className="mt-3">
            <label htmlFor="cashier-search" className="sr-only">
              Buscar cliente por nombre, código o teléfono
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5c5c61]"
                aria-hidden="true"
              />
              <input
                id="cashier-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nombre, código o teléfono"
                className="ios-input min-h-[44px] w-full rounded-[14px] pl-10 pr-4 text-[14px]"
              />
            </div>

            <div className="no-scrollbar -mx-1 mt-1 flex gap-2 overflow-x-auto px-1 py-1.5">
              {!filteredMembers.length && (
                <p role="status" className="py-2 text-sm text-[#5c5c61]">
                  {q ? 'No hay clientes que coincidan con tu búsqueda.' : 'Registra un cliente para sumar puntos.'}
                </p>
              )}
              {filteredMembers.slice(0, 8).map((m) => {
                const active = selectedMember?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => { setSelectedMemberId(m.id); setAwardError(null); }}
                    className={`min-h-[42px] shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 text-[12px] font-semibold transition-all ${
                      active
                        ? 'threeui-btn threeui-btn--active'
                        : 'btn-secondary'
                    }`}
                  >
                    <span>
                      {m.name.split(' ')[0]} ·{' '}
                      <span className="tabular-nums">{m.points}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedMember && (
            <form
              onSubmit={handleAwardSubmit}
              className="mt-4 space-y-3.5 border-t border-black/[0.075] pt-3.5"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#6e6e73]">Cliente</p>
                  <p className="truncate text-[16px] font-semibold text-[#111113]">
                    {selectedMember.name}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[11px] font-medium text-[#6e6e73]">Saldo</p>
                  <p className="text-[16px] font-bold text-[#111113] tabular-nums">
                    {selectedMember.points}{' '}
                    <span className="text-[12px] font-medium text-[#6e6e73]">pts</span>
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="purchase-amount"
                  className="block text-[12px] font-medium text-[#3a3a3c]"
                >
                  Valor de compra ({state.config.currencyCode})
                </label>
                <input
                  id="purchase-amount"
                  type="text"
                  inputMode="decimal"
                  aria-invalid={Boolean(amountInput && !numericAmount)}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="ios-input mt-1 min-h-[48px] w-full rounded-[14px] px-4 text-[22px] font-bold tracking-tight tabular-nums"
                />
              {amountInput && !numericAmount && (
                <p role="alert" className="mt-1 text-sm text-red-700">Escribe un importe positivo con hasta dos decimales, por ejemplo 12,50.</p>
              )}

                <div className="no-scrollbar -mx-1 mt-1 flex gap-2 overflow-x-auto px-1 py-1.5">
                  {businessPreset.quickAmounts.map((preset) => {
                    const active = numericAmount === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmountInput(String(preset))}
                        className={`min-h-[42px] shrink-0 cursor-pointer whitespace-nowrap rounded-[11px] px-3 text-[12px] font-semibold tabular-nums ${
                          active
                            ? 'threeui-btn threeui-btn--active'
                            : 'btn-secondary'
                        }`}
                      >
                        <span>{formatCurrency(preset, state.config.currencySymbol)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="purchase-note"
                  className="block text-[12px] font-medium text-[#3a3a3c]"
                >
                  Referencia (opcional)
                </label>
                <input
                  id="purchase-note"
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  className="ios-input mt-1 min-h-[42px] w-full rounded-[13px] px-3.5 text-[14px]"
                />
              </div>

              <div className="surface-inset flex items-center justify-between gap-4 rounded-[16px] px-4 py-3">
                <div>
                  <p className="text-[11px] font-medium text-[#6e6e73]">
                    Sumar{state.config.doublePointsActive ? ' (2×)' : ''}
                  </p>
                  <p className="text-[28px] font-bold leading-tight tracking-tight text-[#111113] tabular-nums">
                    +{calculatedPoints}{' '}
                    <span className="text-[14px] font-semibold text-[#6e6e73]">pts</span>
                  </p>
                  <p className="text-sm tabular-nums">+{xp} XP</p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-medium text-[#6e6e73]">Nuevo saldo</p>
                  <p className="text-[18px] font-bold text-[#111113] tabular-nums">
                    {selectedMember.points + calculatedPoints}{' '}
                    <span className="text-[12px] font-medium text-[#6e6e73]">pts</span>
                  </p>
                </div>
              </div>

              {awardError && (
                <p role="alert" className="text-sm font-medium text-red-700">
                  {awardError}
                </p>
              )}

              {/* SINGLE ThreeUI glossy primary CTA in this view */}
              <button
                type="submit"
                disabled={awarding || calculatedPoints <= 0}
                className="glass-tinted inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[16px] px-6 text-[15px] font-semibold"
              >
                {calculatedPoints > 0 && <ThreeUISparkleIcon className="h-4 w-4" />}
                {calculatedPoints > 0 ? (
                  <ThreeUIAnimatedText
                    text={`Sumar ${calculatedPoints} puntos a ${selectedMember.name.split(' ')[0]}`}
                  />
                ) : (
                  <span>
                    Sumar {calculatedPoints} puntos a {selectedMember.name.split(' ')[0]}
                  </span>
                )}
              </button>
            </form>
          )}
          </section>
        </ScrollReveal>

        {/* Left / Secondary: Pending Redemptions + Queue */}
        <div className="order-2 space-y-5 lg:order-1 lg:col-span-5">
          <ScrollReveal delayMs={80}>
            <section className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#3a3a3c]">
                Fila en mostrador
              </h2>
              <span className="text-xs font-semibold text-[#5c5c61] tabular-nums">
                {checkedInMembers.length}
              </span>
            </div>

            <div className="surface-content overflow-hidden rounded-[22px]">
              {checkedInMembers.length === 0 ? (
                <p className="px-4 py-6 text-sm text-[#6e6e73]">
                  Sin clientes en fila ahora.
                </p>
              ) : (
                <ul className="divide-y divide-black/[0.075]">
                  {checkedInMembers.map((m) => {
                    const isSelected = selectedMember?.id === m.id;
                    return (
                      <li key={m.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedMemberId(m.id);
                            setAwardError(null);
                            requestAnimationFrame(() => document.getElementById('purchase-amount')?.focus());
                          }}
                          className={`surface-row flex min-h-[58px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left ${
                            isSelected ? 'bg-black/[0.04]' : ''
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                isSelected
                                  ? 'brand-fill'
                                  : 'bg-black/[0.06] text-[#3a3a3c]'
                              }`}
                            >
                              {m.name
                                .split(' ')
                                .map((n) => n[0])
                                .slice(0, 2)
                                .join('')}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[14px] font-semibold text-[#111113]">
                                {m.name}
                              </p>
                              <p className="text-[12px] text-[#6e6e73] tabular-nums">
                                <span className="font-mono">{m.code}</span> · {m.points} pts
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 text-[12px] font-semibold ${
                              isSelected ? 'text-[#111113]' : 'text-[#6e6e73]'
                            }`}
                          >
                            {isSelected ? 'Activo' : 'Atender'}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
          </ScrollReveal>

          <ScrollReveal delayMs={100}>
            <section className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#3a3a3c]">
                  Canjes por entregar
                </h2>
                <span className="text-xs font-semibold text-[#5c5c61] tabular-nums">
                  {pendingRedemptions.length}
                </span>
              </div>

              <div className="surface-content overflow-hidden rounded-[22px]">
                {pendingRedemptions.length === 0 ? (
                  <p className="px-4 py-6 text-sm text-[#6e6e73]">
                    No hay premios pendientes de entrega.
                  </p>
                ) : (
                  <ul className="divide-y divide-black/[0.075]">
                    {pendingRedemptions.map((req) => (
                      <li key={req.id} className="p-4">
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-[#111113]">
                            {req.rewardName}
                          </p>
                          <p className="mt-0.5 text-[12px] text-[#6e6e73] tabular-nums">
                            {req.memberName} · {req.pointsCost} pts ·{' '}
                            {formatRelativeDate(req.createdAt)}
                          </p>
                        </div>
                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onResolveRedemption(req.id, 'approved')}
                            className="btn-secondary inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[12px] px-3 text-[13px] font-semibold text-[#111113]"
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            Entregar
                          </button>
                          <button
                            type="button"
                            onClick={() => onResolveRedemption(req.id, 'rejected')}
                            aria-label={`Rechazar canje de ${req.memberName}`}
                            className="btn-secondary inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[12px] px-3 text-[#5c5c61] hover:text-red-700"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </ScrollReveal>
        </div>
      </div>

      {/* Recent Movements: iOS grouped inset list on phone, full table on desktop */}
      <ScrollReveal>
        <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#3a3a3c]">
            Últimos movimientos
          </h2>
          <button
            type="button"
            onClick={onOpenLedger}
            className="btn-inactive-hover inline-flex min-h-[40px] cursor-pointer items-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold text-[#111113]"
          >
            Ver todo
          </button>
        </div>

        <div className="surface-content overflow-hidden rounded-[22px]">
          {/* Mobile grouped list */}
          <ul className="divide-y divide-black/[0.075] md:hidden">
            {state.transactions.slice(0, 5).map((tx) => (
              <li key={tx.id}>
                <button
                  type="button"
                  onClick={() => onSelectTransaction(tx.id)}
                  className="surface-row flex min-h-[58px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[#111113]">
                      {tx.memberName}
                    </p>
                    <p className="truncate text-[12px] text-[#6e6e73]">
                      {tx.note} · {formatDateTime(tx.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`text-[13px] font-bold tabular-nums ${
                        tx.pointsDelta >= 0 ? 'text-[#111113]' : 'text-red-700'
                      }`}
                    >
                      {tx.pointsDelta >= 0 ? `+${tx.pointsDelta}` : tx.pointsDelta}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#c7c7cc]" aria-hidden="true" />
                  </div>
                </button>
              </li>
            ))}
          </ul>

          {/* Desktop clean table */}
          <table className="hidden w-full border-collapse text-left text-sm md:table">
            <tbody className="divide-y divide-black/[0.07]">
              {state.transactions.slice(0, 5).map((tx) => (
                <tr
                  key={tx.id}
                  className="relative transition-colors hover:bg-black/[0.025]"
                >
                  <td className="whitespace-nowrap py-3 pl-5 pr-3 text-xs text-[#6e6e73] tabular-nums">
                    {formatDateTime(tx.createdAt)}
                  </td>
                  <td className="px-3 py-3 font-semibold text-[#111113]">
                    <button type="button" className="text-left after:absolute after:inset-0"
                      onClick={() => onSelectTransaction(tx.id)}
                      aria-label={'Ver movimiento de ' + tx.memberName + ', ' + formatDateTime(tx.createdAt)}>
                      {tx.memberName}
                    </button>
                  </td>
                  <td className="px-3 py-3 text-xs text-[#6e6e73]">{tx.note}</td>
                  <td className="px-3 py-3 text-right text-xs text-[#3a3a3c] tabular-nums">
                    {tx.amountSpent !== 0
                      ? formatCurrency(tx.amountSpent, state.config.currencySymbol)
                      : '—'}
                  </td>
                  <td
                    className={`py-3 pl-3 pr-5 text-right text-xs font-bold tabular-nums ${
                      tx.pointsDelta >= 0 ? 'text-[#111113]' : 'text-red-700'
                    }`}
                  >
                    {tx.pointsDelta >= 0 ? `+${tx.pointsDelta}` : tx.pointsDelta} pts
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </section>
      </ScrollReveal>
    </div>
  );
}
