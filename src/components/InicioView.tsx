import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, ChevronRight, Download, Gift, ReceiptText, Search, Sparkles, Store,
  UserPlus, Users, Clock3, CalendarDays, UserRoundCheck, CircleDollarSign,
} from 'lucide-react';
import type { LoyaltyState, MemberSegmentFilter } from '../types/loyalty';
import {
  computeDailySalesSeries, computeDashboardMetrics, computeMemberSegments,
  formatCurrency, formatDateTime, localDay, monthlyActivity,
} from '../utils/loyaltyLogic';
import { buildUnifiedMovements } from '../utils/realtimeLogic';
import { getPlanDetails } from '../utils/plans';
import { GlassSegmentedControl } from './GlassSegmentedControl';
import { DashboardPass } from './DashboardPass';
import './InicioView.css';

interface InicioViewProps {
  state: LoyaltyState;
  onOpenCashier: () => void;
  onAddMember: () => void;
  onExportCsv?: () => Promise<void>;
  onSelectTransaction: (txId: string) => void;
  onNavigateMembersSegment: (segment: MemberSegmentFilter) => void;
}

type TxFilter = 'all' | 'earn' | 'redeem' | 'adjust';
type Overview = 'today' | 'clients' | 'program';
type Trend = 'repeatRate' | 'avgTicket' | 'redemptions';

export function InicioView({
  state, onOpenCashier, onAddMember, onExportCsv, onSelectTransaction, onNavigateMembersSegment,
}: InicioViewProps) {
  const [overview, setOverview] = useState<Overview>('today');
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = window.setTimeout(() => setNow(new Date()), Math.max(0, midnight.getTime() - Date.now()));
    return () => window.clearTimeout(timer);
  }, [now]);

  const metrics = useMemo(() => computeDashboardMetrics(state, localDay(now)), [state, now]);
  const segments = useMemo(() => computeMemberSegments(state.members, now), [state.members, now]);
  const limit = getPlanDetails(state.config.plan).limits.members;
  const atCapacity = limit !== null && metrics.totalMembers >= limit;
  const money = (n: number) => formatCurrency(n, state.config.currencySymbol);
  const audience = [
    { id: 'regulars', label: 'Frecuentes', description: '3 visitas o más', count: segments.regulars.length, Icon: UserRoundCheck },
    { id: 'newcomers', label: 'Nuevos', description: 'Menos de 3 visitas', count: segments.newcomers.length, Icon: UserPlus },
    { id: 'at_risk', label: 'Por recuperar', description: '14 días o más sin volver', count: segments.atRisk.length, Icon: Clock3 },
  ] as const;
  const summary = overview === 'today' ? [
    { label: 'Ventas de hoy', value: money(metrics.todaySales), Icon: ReceiptText },
    { label: 'Compras', value: metrics.todayPurchases, Icon: Store },
    { label: 'Clientes que compraron', value: metrics.todayCustomers, Icon: Users },
    { label: 'Puntos emitidos', value: metrics.todayPointsIssued, Icon: Sparkles },
  ] : [
    { label: 'Clientes con 2 o más visitas', value: metrics.repeatRatePercent + '%', Icon: UserRoundCheck },
    { label: 'Ticket promedio', value: money(metrics.averageTicket), Icon: CircleDollarSign },
    { label: 'Premios entregados', value: metrics.approvedRedemptions, Icon: Gift },
    { label: 'Canjes pendientes', value: metrics.pendingRedemptions, Icon: Clock3 },
  ];

  return (
    <div className="owner-home">
      <div className="owner-overview">
        <DashboardPass
          config={state.config}
          color={state.config.aspectMode === 'color' ? state.config.accentColor : undefined}
          value={metrics.pointsInCirculation.toLocaleString('es-PE')}
          label={metrics.pointsInCirculation === 1 ? 'punto en circulación' : 'puntos en circulación'}
          ticketIcon={Users}
          ticketLabel="Mi comunidad"
          ticketValue={metrics.totalMembers === 1 ? '1 cliente' : metrics.totalMembers + ' clientes'}
          onTicketClick={() => onNavigateMembersSegment('all')}
          caption={<button type="button" onClick={onOpenCashier} className="queue-link">
            <Clock3 size={16} aria-hidden="true" />
            {metrics.checkedInCount} en fila
            <span aria-hidden="true" />
            {metrics.pendingRedemptions === 1 ? '1 canje pendiente' : metrics.pendingRedemptions + ' canjes pendientes'}
          </button>}
        />
        <section className="ap-auth-sheet owner-summary" aria-labelledby="summary-heading">
          <div className="ap-auth-heading">
            <div>
              <h1 id="summary-heading">Hola, {state.config.ownerName?.trim() || 'dueño'}</h1>
              <p>{now.toLocaleDateString('es-PE', {weekday:'long',day:'numeric',month:'long'})}</p>
            </div>
          </div>
          <GlassSegmentedControl ariaLabel="Resumen del negocio" value={overview}
            fullWidth onChange={setOverview} options={[
              { id: 'today', label: 'Hoy' }, { id: 'clients', label: 'Clientes' }, { id: 'program', label: 'Programa' },
            ]} />
          <div className="summary-lines" role="tabpanel" aria-label={overview === 'today' ? 'Hoy' : overview === 'clients' ? 'Clientes' : 'Programa'}>
            {overview === 'clients' ? audience.map(({id, label, description, count, Icon}) =>
              <button key={id} type="button" onClick={() => onNavigateMembersSegment(id)}>
                <Icon aria-hidden="true" /><span>{label}<small>{description}</small></span>
                <strong>{count}</strong><ChevronRight size={16} aria-hidden="true" />
              </button>
            ) : summary.map(({label, value, Icon}) =>
              <div key={label}><Icon aria-hidden="true" /><span>{label}</span><strong>{value}</strong></div>
            )}
          </div>
          <div className="ap-auth-actions">
            {!atCapacity && <button type="button" className="ap-auth-back" onClick={onAddMember}>
              <UserPlus size={18} aria-hidden="true" /> Nuevo cliente
            </button>}
            <button type="button" className="ap-auth-next" onClick={onOpenCashier}>
              Ir a caja <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>

      <MovementLedger state={state} onSelectTransaction={onSelectTransaction} onExportCsv={onExportCsv} />
      <ActivityReport state={state} now={now} />
    </div>
  );
}

function ActivityReport({ state, now }: { state: LoyaltyState; now: Date }) {
  const [trend, setTrend] = useState<Trend>('repeatRate');
  const daily = useMemo(() => computeDailySalesSeries(state.transactions, now), [state.transactions, now]);
  const monthly = useMemo(() => monthlyActivity(state.transactions, now), [state.transactions, now]);
  const best = daily.find(d => d.isBest);
  const [day, setDay] = useState<number | null>(null);
  const current = daily[(day ?? best?.day ?? now.getDate()) - 1] ?? daily[0];
  const month = now.toLocaleDateString('es-PE', {month:'long'});
  const money = (n: number) => formatCurrency(n, state.config.currencySymbol);
  const top = Math.max(...monthly.map(m => m[trend]), 1);
  return (
    <div className="owner-reports">
      <section className="surface-content" aria-labelledby="daily-title">
        <h2 id="daily-title">Ventas de {month}</h2>
        {best ? <>
          <p><CalendarDays size={16} aria-hidden="true" />
            {current.isBest && 'Mejor día · '}{current.day} de {month} · {money(current.total)}
          </p>
          <div className="daily-series">
            <div aria-hidden="true">{daily.map(d =>
              <i key={d.day} data-selected={current.day === d.day} style={{height: Math.max(2, d.total / best.total * 100) + '%'}} />
            )}</div>
            <input type="range" min="1" max={daily.length} step="1" value={current.day}
              onChange={e => setDay(Number(e.currentTarget.value))}
              aria-label="Consultar ventas por día" aria-valuetext={current.day + ' de ' + month + ', ' + money(current.total)} />
            <div aria-hidden="true">{[1, 5, 10, 15, 20, 25, daily.length].map(d => <span key={d}>{d}</span>)}</div>
          </div>
        </> : <p>Cuando registres una compra en caja, aquí verás las ventas por día.</p>}
      </section>
      <section className="surface-content" aria-labelledby="trend-title">
        <h2 id="trend-title">Últimos cuatro meses</h2>
        <GlassSegmentedControl ariaLabel="Indicador mensual" value={trend} onChange={setTrend} fullWidth size="sm"
          options={[{id:'repeatRate',label:'Repetición'}, {id:'avgTicket',label:'Ticket medio'}, {id:'redemptions',label:'Canjes'}]} />
        <p>{trend === 'repeatRate' ? 'Clientes que compraron más de una vez en el mes.' : trend === 'avgTicket' ? 'Venta promedio por compra.' : 'Premios entregados en el mes.'}</p>
        <ol>{monthly.map(m =>
          <li key={m.month}><span>{m.month}</span><div><i style={{width: m[trend] / top * 100 + '%'}} /></div>
            <strong>{trend === 'avgTicket' ? money(m[trend]) : trend === 'repeatRate' ? m[trend] + '%' : m[trend]}</strong>
          </li>)}
        </ol>
      </section>
    </div>
  );
}

function MovementLedger({ state, onSelectTransaction, onExportCsv }:
  Pick<InicioViewProps, 'state' | 'onSelectTransaction' | 'onExportCsv'>) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<TxFilter>('all');
  const [limit, setLimit] = useState(10);
  const [exporting, setExporting] = useState(false);
  const movements = useMemo(() => buildUnifiedMovements(state, { filter, search }), [state, filter, search]);
  const filtering = filter !== 'all' || search.trim() !== '';
  return (
    <section id="libro-movimientos" tabIndex={-1} aria-labelledby="ledger-title" className="owner-ledger surface-content">
      <div className="ledger-heading">
        <h2 id="ledger-title">Libro de movimientos</h2>
        {onExportCsv && <button type="button" disabled={exporting} onClick={async () => {
          setExporting(true);
          try { await onExportCsv(); } finally { setExporting(false); }
        }}>
          <Download aria-hidden="true" size={16} /> {exporting ? 'Exportando…' : 'Exportar clientes CSV'}
        </button>}
      </div>
      <div className="ledger-controls">
        <label className="ap-input">
          <Search size={18} aria-hidden="true" />
          <input id="tx-search" type="search" aria-label="Buscar movimiento" placeholder="Cliente o nota"
            value={search} onChange={event => { setSearch(event.target.value); setLimit(10); }} />
        </label>
        <GlassSegmentedControl ariaLabel="Filtrar movimientos" size="sm" fullWidth value={filter}
          onChange={value => { setFilter(value); setLimit(10); }}
          options={[{id:'all',label:'Todos'}, {id:'earn',label:'Compras'}, {id:'redeem',label:'Canjes'}, {id:'adjust',label:'Ajustes'}]} />
      </div>
      {movements.length === 0 ? <div className="ledger-empty" role="status">
        {filtering ? <>No hay movimientos con este filtro. <button type="button" onClick={() => {
          setSearch(''); setFilter('all'); document.getElementById('tx-search')?.focus();
        }}>Limpiar filtros</button></> : 'Aquí aparecerán las compras, los canjes y los ajustes de puntos.'}
      </div> : <>
        <ul>{movements.slice(0,limit).map(item => {
          const { transactionId, statusTag, pointsDelta } = item;
          const status = statusTag === 'rejected' ? 'Rechazado' : statusTag === 'redeemed' ? 'Entregado'
            : statusTag === 'reserved' ? 'Reservado' : 'Pendiente';
          const detail = <>
            <span><strong>{item.memberName}</strong><small>{formatDateTime(item.createdAt)}</small></span>
            <span>{item.typeLabel}{statusTag === 'reversed' && ' · Anulado'}<small>{item.note}</small></span>
            <span>{item.amountSpent !== 0 && formatCurrency(item.amountSpent, state.config.currencySymbol)}</span>
            <strong>{pointsDelta === null ? status : (pointsDelta > 0 ? '+' : '') + pointsDelta + ' pts'}</strong>
            {transactionId && <ChevronRight aria-hidden="true" size={18} />}
          </>;
          return <li key={item.id}>{transactionId
            ? <button type="button" onClick={() => onSelectTransaction(transactionId)}>{detail}</button>
            : <div>{detail}</div>}</li>;
        })}</ul>
        {movements.length > limit && <button type="button" className="ledger-more" onClick={() => setLimit(limit + 20)}>Ver más movimientos</button>}
      </>}
    </section>
  );
}
