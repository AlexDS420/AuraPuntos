import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronRight, Download, RotateCcw, Search } from 'lucide-react';
import {
  LoyaltyState,
  MemberSegmentFilter,
} from '../types/loyalty';
import {
  computeDailySalesSeries,
  computeDashboardMetrics,
  computeMemberSegments,
  formatCurrency,
  formatDateTime,
  generateCsvContent,
} from '../utils/loyaltyLogic';
import { buildUnifiedMovements } from '../utils/realtimeLogic';
import { downloadTextFile } from '../utils/phpBackendTemplates';
import { GlassSegmentedControl } from './GlassSegmentedControl';
import { ScrollReveal } from './ScrollReveal';
import { ThreeUIAnimatedText } from './ThreeUIButtonContent';

interface InicioViewProps {
  state: LoyaltyState;
  onSelectTransaction: (txId: string) => void;
  onNavigateMembersSegment: (segment: MemberSegmentFilter) => void;
}

type TxFilter = 'all' | 'earn' | 'redeem' | 'adjust';

function formatSpanishLongDate(date: Date): string {
  return date.toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

function formatMonthName(date: Date): string {
  return date.toLocaleDateString('es-PE', { month: 'long' });
}

function formatLastWeekdayName(date: Date): string {
  return date.toLocaleDateString('es-PE', { weekday: 'long' });
}

export function InicioView({
  state,
  onSelectTransaction,
  onNavigateMembersSegment,
}: InicioViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<TxFilter>('all');

  const now = useMemo(() => new Date(), []);
  const metrics = computeDashboardMetrics(state);
  const segments = computeMemberSegments(state.members, now);
  const dailySales = computeDailySalesSeries(state.transactions, now);

  const maxDailySale = Math.max(...dailySales.map((d) => d.total), 1);
  const maxRepeat = Math.max(...state.monthlyHistory.map((p) => p.repeatRate), 1);
  const maxTicket = Math.max(...state.monthlyHistory.map((p) => p.avgTicket), 1);
  const maxRedemptions = Math.max(...state.monthlyHistory.map((p) => p.redemptions), 1);

  const todayIso = now.toISOString().slice(0, 10);
  const todayPurchaseTx = state.transactions.filter(
    (tx) => tx.createdAt.slice(0, 10) === todayIso && tx.type === 'earn' && !tx.reversedById,
  );
  const todayUniquePeople = new Set(todayPurchaseTx.map((tx) => tx.memberId)).size;

  const filteredMovements = useMemo(
    () => buildUnifiedMovements(state, { filter, search }),
    [state, filter, search],
  );

  const handleExportCsv = () => {
    const csv = generateCsvContent(state.members);
    downloadTextFile('reporte-clientes-aurapuntos.csv', csv, 'text/csv;charset=utf-8');
  };

  const ownerName = state.config.ownerName?.trim() || 'Dueño';
  const ownerRole = state.config.ownerRole?.trim();
  const businessLabel =
    state.config.type === 'Otro tipo de negocio' && state.config.customBusinessType?.trim()
      ? state.config.customBusinessType.trim()
      : state.config.type;
  const weekdayLabel = formatLastWeekdayName(now);
  const monthLabel = formatMonthName(now);

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-0.5">
        <div className="flex items-center gap-3">
          {state.config.logoUrl && (
            <img
              src={state.config.logoUrl}
              alt={`Logo de ${state.config.name}`}
              className="h-12 w-12 shrink-0 rounded-2xl border border-black/10 object-cover shadow-sm sm:h-14 sm:w-14"
            />
          )}
          <div>
            <p className="text-[12px] font-semibold text-[#5c5c61]">
              {state.config.name} · {businessLabel}
              {ownerRole ? ` · ${ownerRole}` : ''}
            </p>
            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#111113] sm:text-[34px]">
              Hola, {ownerName}
            </h1>
            <p className="mt-0.5 text-[13px] font-medium text-[#5c5c61] first-letter:uppercase">
              {formatSpanishLongDate(now)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="glass-tinted inline-flex min-h-[44px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <ThreeUIAnimatedText text="Exportar CSV" />
        </button>
      </div>

      {/* Cómo va el día — 3-metric hairline card matching Image 3 in AuraPuntos style */}
      <ScrollReveal>
        <section aria-label="Cómo va el día" className="space-y-2.5">
          <div className="px-0.5">
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#111113]">
              Cómo va el día
            </h2>
            <p className="text-[13px] text-[#5c5c61]">
              Lo que entró hoy, contra el {weekdayLabel} pasado a esta misma hora.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[24px] border border-black/[0.08] bg-black/[0.075] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:grid-cols-3">
            <div className="bg-white p-5">
              <p className="text-[12.5px] font-medium text-[#5c5c61]">
                Vendido a clientes del club
              </p>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <p className="text-[28px] font-bold leading-none tracking-[-0.03em] text-[#111113] tabular-nums sm:text-[30px]">
                  {formatCurrency(metrics.todaySales, state.config.currencySymbol)}
                </p>
                <span className="text-[12px] text-[#5c5c61]">
                  {metrics.todaySales > 0 ? 'hoy en compras' : 'sin datos del otro día'}
                </span>
              </div>
            </div>

            <div className="bg-white p-5">
              <p className="text-[12.5px] font-medium text-[#5c5c61]">
                Compras con puntos
              </p>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <p className="text-[28px] font-bold leading-none tracking-[-0.03em] text-[#111113] tabular-nums sm:text-[30px]">
                  {todayPurchaseTx.length}
                </p>
                <span className="text-[12px] text-[#5c5c61] tabular-nums">
                  {metrics.todayPointsIssued > 0
                    ? `+${metrics.todayPointsIssued} pts emitidos`
                    : 'sin datos del otro día'}
                </span>
              </div>
            </div>

            <div className="bg-white p-5">
              <p className="text-[12.5px] font-medium text-[#5c5c61]">
                Personas
              </p>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <p className="text-[28px] font-bold leading-none tracking-[-0.03em] text-[#111113] tabular-nums sm:text-[30px]">
                  {todayUniquePeople}
                </p>
                <span className="text-[12px] text-[#5c5c61] tabular-nums">
                  {metrics.checkedInCount > 0
                    ? `${metrics.checkedInCount} en fila ahora`
                    : 'sin datos del otro día'}
                </span>
              </div>
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* Tus mejores días — monthly vertical bar chart */}
      <ScrollReveal delayMs={45}>
        <section
          aria-label="Tus mejores días"
          className="surface-content space-y-4 rounded-[24px] p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#111113]">
                Tus mejores días
              </h2>
              <p className="text-[13px] text-[#5c5c61]">
                Cada día de {monthLabel.toLowerCase()}, con el mejor marcado.
              </p>
            </div>
            {dailySales.some((d) => d.isBest) && (
              <span className="accent-tint-pill rounded-full px-3 py-1 text-[12px] font-semibold tabular-nums">
                Mejor día: día {dailySales.find((d) => d.isBest)?.day} ·{' '}
                {formatCurrency(
                  dailySales.find((d) => d.isBest)?.total ?? 0,
                  state.config.currencySymbol,
                )}
              </span>
            )}
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="flex h-[156px] min-w-[540px] items-end gap-[5px] border-b border-black/[0.08] px-1 pt-7">
              {dailySales.map((bar) => {
                const heightPct =
                  bar.total > 0
                    ? Math.max(12, Math.round((bar.total / maxDailySale) * 100))
                    : 0;
                return (
                  <div
                    key={bar.day}
                    className="group relative flex h-full flex-1 flex-col items-center justify-end"
                    title={`Día ${bar.day}: ${formatCurrency(bar.total, state.config.currencySymbol)}`}
                  >
                    {bar.isBest && (
                      <span className="pointer-events-none absolute -top-6 whitespace-nowrap text-[10.5px] font-bold text-[#111113]">
                        Mejor día
                      </span>
                    )}
                    <div
                      className={`w-full rounded-t-[6px] transition-all duration-300 ${
                        bar.isBest
                          ? 'brand-bar ring-1 ring-[var(--accent-primary)]'
                          : bar.total > 0
                          ? 'bg-black/[0.28] group-hover:bg-[var(--brand-fill-base)]'
                          : 'h-[2px] bg-black/[0.07]'
                      }`}
                      style={bar.total > 0 ? { height: `${heightPct}%` } : undefined}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex min-w-[540px] justify-between px-1 text-[11px] font-medium text-[#5c5c61] tabular-nums">
              {[1, 5, 10, 15, 20, 25, 30].map((mark) => (
                <span key={mark}>{mark}</span>
              ))}
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* Quién vuelve y quién no — 3 segment cards with "Ver →" */}
      <ScrollReveal delayMs={65}>
        <section aria-label="Quién vuelve y quién no" className="space-y-2.5">
          <div className="px-0.5">
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#111113]">
              Quién vuelve y quién no
            </h2>
            <p className="text-[13px] text-[#5c5c61]">
              Y a quién conviene regalarle algo.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div className="surface-content flex flex-col justify-between rounded-[22px] p-5">
              <div>
                <p className="text-[13px] font-medium text-[#5c5c61]">
                  Los de siempre, a su ritmo
                </p>
                <p className="mt-2 text-[32px] font-bold leading-none tracking-[-0.03em] text-[#111113] tabular-nums">
                  {segments.regulars.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateMembersSegment('regulars')}
                className="btn-inactive-hover mt-4 inline-flex min-h-[40px] w-fit cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-[#111113]"
              >
                Ver
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="surface-content flex flex-col justify-between rounded-[22px] p-5">
              <div>
                <p className="text-[13px] font-medium text-[#5c5c61]">
                  Nuevos, menos de 3 visitas
                </p>
                <p className="mt-2 text-[32px] font-bold leading-none tracking-[-0.03em] text-[#111113] tabular-nums">
                  {segments.newcomers.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateMembersSegment('newcomers')}
                className="btn-inactive-hover mt-4 inline-flex min-h-[40px] w-fit cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-[#111113]"
              >
                Ver
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="surface-content flex flex-col justify-between rounded-[22px] p-5">
              <div>
                <p className="text-[13px] font-medium text-[#5c5c61]">
                  En riesgo de perderlos
                </p>
                <p className="mt-2 text-[32px] font-bold leading-none tracking-[-0.03em] text-[#b42318] tabular-nums">
                  {segments.atRisk.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateMembersSegment('at_risk')}
                className="btn-inactive-hover mt-4 inline-flex min-h-[40px] w-fit cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-[#111113]"
              >
                Ver
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* Secondary KPI Summary + Trend Charts */}
      <ScrollReveal delayMs={75}>
        <section
          aria-label="Indicadores generales"
          className="grid grid-cols-2 gap-px overflow-hidden rounded-[22px] border border-black/[0.08] bg-black/[0.075] shadow-[0_1px_2px_rgba(0,0,0,0.03)] lg:grid-cols-4"
        >
          <div className="bg-white p-4 sm:px-5">
            <p className="text-[12px] font-medium text-[#5c5c61]">Retención</p>
            <p className="mt-1 text-[26px] font-bold tracking-tight text-[#111113] tabular-nums">
              {metrics.repeatRatePercent}%
            </p>
            <p className="mt-0.5 text-[11px] text-[#5c5c61]">2+ visitas</p>
          </div>
          <div className="bg-white p-4 sm:px-5">
            <p className="text-[12px] font-medium text-[#5c5c61]">Ticket prom.</p>
            <p className="mt-1 text-[24px] font-bold tracking-tight text-[#111113] tabular-nums sm:text-[26px]">
              {formatCurrency(metrics.averageTicket, state.config.currencySymbol)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5c5c61]">Por venta</p>
          </div>
          <div className="bg-white p-4 sm:px-5">
            <p className="text-[12px] font-medium text-[#5c5c61]">Entregados</p>
            <p className="mt-1 text-[26px] font-bold tracking-tight text-[#111113] tabular-nums">
              {metrics.approvedRedemptions}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5c5c61] tabular-nums">
              {metrics.pendingRedemptions} pendientes
            </p>
          </div>
          <div className="bg-white p-4 sm:px-5">
            <p className="text-[12px] font-medium text-[#5c5c61]">Circulación</p>
            <p className="mt-1 text-[26px] font-bold tracking-tight text-[#111113] tabular-nums">
              {metrics.pointsInCirculation}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5c5c61] tabular-nums">
              {metrics.totalMembers} clientes
            </p>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal delayMs={85}>
        <section className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0">
          <div className="surface-content w-[82vw] shrink-0 snap-start rounded-[22px] p-5 md:w-auto">
            <p className="text-[11px] font-medium text-[#5c5c61]">Retención mensual</p>
            <h3 className="mt-0.5 text-[15px] font-semibold text-[#111113]">
              Clientes que vuelven
            </h3>
            <div className="mt-4 flex h-28 items-end gap-3">
              {state.monthlyHistory.map((item, idx, arr) => {
                const isLatest = idx === arr.length - 1;
                return (
                  <div key={item.month} className="flex flex-1 flex-col items-center gap-1.5">
                    <span
                      className={`text-[11px] font-semibold tabular-nums ${
                        isLatest ? 'text-[#111113]' : 'text-[#5c5c61]'
                      }`}
                    >
                      {item.repeatRate}%
                    </span>
                    <div className="relative h-16 w-full overflow-hidden rounded-[8px] bg-black/[0.055]">
                      <div
                        className={`absolute bottom-0 left-0 right-0 rounded-[8px] ${
                          isLatest ? 'brand-bar' : 'bg-black/[0.24]'
                        }`}
                        style={{ height: `${Math.round((item.repeatRate / maxRepeat) * 100)}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-[#5c5c61]">{item.month}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="surface-content w-[82vw] shrink-0 snap-start rounded-[22px] p-5 md:w-auto">
            <p className="text-[11px] font-medium text-[#5c5c61]">Valor por compra</p>
            <h3 className="mt-0.5 text-[15px] font-semibold text-[#111113]">
              Ticket promedio
            </h3>
            <div className="mt-4 flex h-28 items-end gap-3">
              {state.monthlyHistory.map((item, idx, arr) => {
                const isLatest = idx === arr.length - 1;
                return (
                  <div key={item.month} className="flex flex-1 flex-col items-center gap-1.5">
                    <span
                      className={`text-[11px] font-semibold tabular-nums ${
                        isLatest ? 'text-[#111113]' : 'text-[#5c5c61]'
                      }`}
                    >
                      {item.avgTicket >= 1000
                        ? `${Math.round(item.avgTicket / 1000)}k`
                        : formatCurrency(item.avgTicket, state.config.currencySymbol)}
                    </span>
                    <div className="relative h-16 w-full overflow-hidden rounded-[8px] bg-black/[0.055]">
                      <div
                        className={`absolute bottom-0 left-0 right-0 rounded-[8px] ${
                          isLatest ? 'brand-bar' : 'bg-black/[0.24]'
                        }`}
                        style={{ height: `${Math.round((item.avgTicket / maxTicket) * 100)}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-[#5c5c61]">{item.month}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="surface-content w-[82vw] shrink-0 snap-start rounded-[22px] p-5 md:w-auto">
            <p className="text-[11px] font-medium text-[#5c5c61]">Uso del programa</p>
            <h3 className="mt-0.5 text-[15px] font-semibold text-[#111113]">
              Premios canjeados
            </h3>
            <div className="mt-4 flex h-28 items-end gap-3">
              {state.monthlyHistory.map((item, idx, arr) => {
                const isLatest = idx === arr.length - 1;
                return (
                  <div key={item.month} className="flex flex-1 flex-col items-center gap-1.5">
                    <span
                      className={`text-[11px] font-semibold tabular-nums ${
                        isLatest ? 'text-[#111113]' : 'text-[#5c5c61]'
                      }`}
                    >
                      {item.redemptions}
                    </span>
                    <div className="relative h-16 w-full overflow-hidden rounded-[8px] bg-black/[0.055]">
                      <div
                        className={`absolute bottom-0 left-0 right-0 rounded-[8px] ${
                          isLatest ? 'brand-bar' : 'bg-black/[0.24]'
                        }`}
                        style={{
                          height: `${Math.round((item.redemptions / maxRedemptions) * 100)}%`,
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-[#5c5c61]">{item.month}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* Full Transaction Ledger */}
      <ScrollReveal delayMs={95}>
        <section id="libro-movimientos" className="space-y-3 scroll-mt-24">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <h2 className="px-1 text-[16px] font-bold tracking-[-0.015em] text-[#111113]">
              Libro de movimientos
            </h2>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative">
                <label htmlFor="tx-search" className="sr-only">
                  Buscar movimiento
                </label>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5c5c61]"
                  aria-hidden="true"
                />
                <input
                  id="tx-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar cliente o nota"
                  className="ios-input min-h-[44px] w-full rounded-[14px] pl-9 pr-3 text-[13px] sm:w-52"
                />
              </div>

              <GlassSegmentedControl
                ariaLabel="Filtrar movimientos"
                size="sm"
                fullWidth
                value={filter}
                onChange={setFilter}
                options={[
                  { id: 'all', label: 'Todos' },
                  { id: 'earn', label: 'Compras' },
                  { id: 'redeem', label: 'Canjes' },
                  { id: 'adjust', label: 'Ajustes' },
                ]}
              />
            </div>
          </div>

          <div className="surface-content overflow-hidden rounded-[22px]">
            {filteredMovements.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-[#5c5c61]">
                No hay movimientos con este filtro.
              </p>
            ) : (
              <>
                <ul className="divide-y divide-black/[0.075] md:hidden">
                  {filteredMovements.map((item) => {
                    const isReversed = item.statusTag === 'reversed';
                    const isPending = item.statusTag === 'pending' || item.statusTag === 'reserved';
                    const rowInner = (
                      <>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-[14px] font-semibold text-[#111113]">
                              {item.memberName}
                            </p>
                            {isPending && (
                              <span className="accent-tint-pill rounded-full px-2 py-0.5 text-[10px] font-bold">
                                {item.statusTag === 'pending' ? 'Pendiente' : 'Reservado'}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[12px] text-[#5c5c61]">
                            {item.typeLabel}
                            {isReversed ? ' (Anulado)' : ''} · {formatDateTime(item.createdAt)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={`text-[13px] font-bold tabular-nums ${
                              item.pointsDelta === null
                                ? 'text-[#5c5c61]'
                                : item.pointsDelta >= 0
                                ? 'text-[#111113]'
                                : 'text-red-700'
                            }`}
                          >
                            {item.pointsDelta === null
                              ? item.statusTag === 'rejected'
                                ? 'Rechazado'
                                : 'En espera'
                              : item.pointsDelta >= 0
                              ? `+${item.pointsDelta}`
                              : item.pointsDelta}
                          </span>
                          {item.transactionId && (
                            <ChevronRight className="h-4 w-4 text-[#8e8e93]" aria-hidden="true" />
                          )}
                        </div>
                      </>
                    );

                    return (
                      <li key={item.id}>
                        {item.transactionId ? (
                          <button
                            type="button"
                            onClick={() => onSelectTransaction(item.transactionId!)}
                            className={`surface-row flex min-h-[62px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left ${
                              isReversed ? 'opacity-55' : ''
                            }`}
                          >
                            {rowInner}
                          </button>
                        ) : (
                          <div className="flex min-h-[62px] w-full items-center justify-between gap-3 px-4 py-3 text-left">
                            {rowInner}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <table className="hidden w-full border-collapse text-left md:table">
                  <thead>
                    <tr className="border-b border-black/[0.075] text-xs font-medium text-[#5c5c61]">
                      <th className="py-3 pl-5 pr-3">Fecha</th>
                      <th className="px-3 py-3">Cliente</th>
                      <th className="px-3 py-3">Tipo</th>
                      <th className="px-3 py-3">Detalle</th>
                      <th className="px-3 py-3 text-right">Venta</th>
                      <th className="px-3 py-3 text-right">Puntos</th>
                      <th className="py-3 pl-3 pr-5 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.065] text-sm">
                    {filteredMovements.map((item) => {
                      const isReversed = item.statusTag === 'reversed';
                      const isPending = item.statusTag === 'pending' || item.statusTag === 'reserved';
                      return (
                        <tr
                          key={item.id}
                          className={`transition-colors hover:bg-black/[0.02] ${
                            isReversed ? 'opacity-55' : ''
                          }`}
                        >
                          <td className="whitespace-nowrap py-3 pl-5 pr-3 text-xs text-[#5c5c61] tabular-nums">
                            {formatDateTime(item.createdAt)}
                          </td>
                          <td className="px-3 py-3 font-semibold text-[#111113]">
                            {item.memberName}
                          </td>
                          <td className="px-3 py-3 text-xs text-[#5c5c61]">
                            <span className="inline-flex items-center gap-1.5">
                              {item.typeLabel}
                              {isReversed ? ' (Anulado)' : ''}
                              {isPending && (
                                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" aria-hidden="true" />
                              )}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-xs text-[#5c5c61]">{item.note}</td>
                          <td className="px-3 py-3 text-right text-xs text-[#3a3a3c] tabular-nums">
                            {item.amountSpent !== 0
                              ? formatCurrency(item.amountSpent, state.config.currencySymbol)
                              : '—'}
                          </td>
                          <td
                            className={`px-3 py-3 text-right text-xs font-bold tabular-nums ${
                              item.pointsDelta === null
                                ? 'text-[#5c5c61]'
                                : item.pointsDelta >= 0
                                ? 'text-[#111113]'
                                : 'text-red-700'
                            }`}
                          >
                            {item.pointsDelta === null
                              ? item.statusTag === 'pending'
                                ? 'Pendiente'
                                : item.statusTag === 'rejected'
                                ? 'Rechazado'
                                : 'Cupo'
                              : `${item.pointsDelta >= 0 ? `+${item.pointsDelta}` : item.pointsDelta} pts`}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right">
                            {item.canReverse && item.transactionId ? (
                              <button
                                type="button"
                                onClick={() => onSelectTransaction(item.transactionId!)}
                                className="btn-inactive-hover inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-[10px] px-3 text-xs font-semibold text-[#5c5c61] hover:text-red-700"
                              >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                Anular
                              </button>
                            ) : (
                              <span className="text-xs text-[#8e8e93]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </>
            )}
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
}
