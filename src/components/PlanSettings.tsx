import { REWARDS_PER_LEVEL } from '../utils/rewardLevels';
import { useEffect, useState } from 'react';
import { Check, Download } from 'lucide-react';
import type { BusinessPlanId } from '../utils/plans';
import { getPlanDetails } from '../utils/plans';
import type { LoyaltyState } from '../types/loyalty';
import { LANDING_PLANS } from '../utils/landingLogic';
import { formatCurrency } from '../utils/loyaltyLogic';

type PaidPlan = Exclude<BusinessPlanId, 'inicial'>;
type PlanResponse = {ok: true; plan: BusinessPlanId; planExpiresAt?: string | null; pendingRequest?: { requestedPlan: PaidPlan; createdAt: string } | null};
type MetricsResponse = {ok: true; branches: {branchId: string; name: string; sales: number; spend: number; points: number}[]; unassignedSales: number};

const PLAN_LABELS = Object.fromEntries(LANDING_PLANS.map(({ id, name }) => [id, name])) as Record<BusinessPlanId, string>;
const ORDER: BusinessPlanId[] = ['inicial', 'negocio', 'multisucursal'];
const ACTION = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-900 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b91431] disabled:opacity-60';

async function getOwnerData<T>(path: string, token: string, plan?: PaidPlan, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/owner/${path}`, {
    method: plan ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(plan ? { 'Content-Type': 'application/json' } : {}) },
    body: plan ? JSON.stringify({ plan }) : undefined,
    cache: 'no-store',
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.error ?? 'No se pudo consultar el plan. Inténtalo nuevamente.');
  return data as T;
}

export async function exportCustomersCsv(token: string) {
  const res = await fetch('/api/owner/export/customers.csv', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? 'No se pudo exportar la lista de clientes.');
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = 'clientes-aurapuntos.csv';
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export async function exportBranchMetricsCsv(token: string) {
  const res = await fetch('/api/owner/export/branch-metrics.csv', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? 'No se pudieron exportar las métricas por sucursal.');
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = 'metricas-sucursales-aurapuntos.csv';
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function PlanSettings({ state, token }: {state: LoyaltyState; token: string}) {
  const plan = state.config.plan ?? 'inicial';
  const details = getPlanDetails(plan);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [request, setRequest] = useState<PlanResponse['pendingRequest']>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<PaidPlan | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [metricsError, setMetricsError] = useState('');

  useEffect(() => {
    // A renewal broadcasts a new configuration even when the plan ID is unchanged.
    const controller = new AbortController();
    setLoading(true);
    setExpiresAt(null);
    getOwnerData<PlanResponse>('plan', token, undefined, controller.signal)
      .then((result) => { if (!controller.signal.aborted) { setExpiresAt(result.planExpiresAt ?? null); setRequest(result.pendingRequest); setError(''); } })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'No se pudo consultar el plan.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token, state.config]);

  async function requestPlan(nextPlan: PaidPlan) {
    setError(''); setStatus(''); setSaving(nextPlan);
    try {
      const result = await getOwnerData<PlanResponse>('plan-request', token, nextPlan);
      setRequest(result.pendingRequest);
      setStatus(`Solicitud para ${PLAN_LABELS[nextPlan]} enviada. El plan cambiará cuando la aprueben.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'No se pudo enviar la solicitud.'); }
    finally { setSaving(null); }
  }

  async function loadMetrics() {
    setLoadingMetrics(true); setMetricsError('');
    try { setMetrics(await getOwnerData<MetricsResponse>('branch-metrics', token)); }
    catch (reason) { setMetricsError(reason instanceof Error ? reason.message : 'No se pudieron consultar las métricas.'); }
    finally { setLoadingMetrics(false); }
  }

  return <div className="space-y-5">
    <section aria-labelledby="my-plan-heading" className="rounded-[24px] border border-zinc-200 bg-white p-5 sm:p-6">
      <h2 id="my-plan-heading" className="text-lg font-semibold">Tu plan: {PLAN_LABELS[plan]}</h2>
      {plan !== 'inicial' && expiresAt && (
        <p className="mt-2 text-sm text-zinc-700">
          Vigente hasta el <time dateTime={expiresAt}>{new Date(expiresAt).toLocaleString('es-PE', {
            dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Lima',
          })}</time> (hora de Lima). Si no renuevas, volverás al plan Inicial.
        </p>
      )}
      <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {([
          ['Tarjetas', state.members.length, details.limits.members], ['Premios', state.rewards.filter(r => (r.minimumLevel ?? 1) <= details.limits.rewards).length, details.limits.rewards * REWARDS_PER_LEVEL],
          ['Sucursales', state.branches.length, details.limits.branches], ['Cajas', state.registers.length, details.limits.registers],
        ] as const).map(([label, count, limit]) => <div key={label} className="rounded-xl bg-zinc-100 px-3 py-2"><dt className="text-sm text-zinc-600">{label}</dt><dd className="font-semibold tabular-nums">{count}{typeof limit === 'number' ? ` de ${limit}` : ' · Sin límite'}</dd></div>)}
      </dl>
      {loading && <p className="mt-3 text-sm text-zinc-600" role="status">Consultando solicitudes…</p>}
      {request && !status && <p className="mt-3 text-sm text-zinc-700" role="status">Solicitud pendiente para {PLAN_LABELS[request.requestedPlan]}.</p>}
      {error && <p className="mt-3 text-sm text-rose-800" role="alert">{error}</p>}
      {status && <p className="mt-3 text-sm text-emerald-900" role="status">{status}</p>}
    </section>

    <section aria-label="Cambiar de plan" className="grid items-stretch gap-4 lg:grid-cols-3">
      {LANDING_PLANS.map(({id, name, features, monthlyPricePen, annualTotalPen}) => <article className="flex flex-col rounded-[24px] border border-zinc-200 bg-white p-5" key={id}>
        <div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-semibold">{name}</h3>{id === plan && <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold">Plan actual</span>}</div>
        <p className="mt-3 text-sm text-zinc-700"><strong className="text-xl text-zinc-900">S/ {monthlyPricePen}</strong>{monthlyPricePen > 0 && ` / mes · S/ ${annualTotalPen} al año`}</p>
        {id !== 'inicial' && <p className="mt-3 text-sm font-semibold text-zinc-700">Incluye {id === 'negocio' ? 'Inicial' : 'Negocio'}, más:</p>}
        <ul className="my-4 flex-1 space-y-2 text-sm text-zinc-700">{features.map((feature) => <li key={feature} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>{feature}</span></li>)}</ul>
        {id !== 'inicial' && ORDER.indexOf(id) > ORDER.indexOf(plan) && (
          <button type="button" className={ACTION} disabled={Boolean(saving) || Boolean(request) || loading} onClick={() => void requestPlan(id)}>
            {saving === id ? 'Enviando…' : request?.requestedPlan === id ? 'Solicitud pendiente' : `Solicitar ${name}`}
          </button>
        )}
      </article>)}
    </section>

    {details.features.branchMetrics && <section className="space-y-4 rounded-[24px] border border-zinc-200 bg-white p-5 sm:p-6" aria-labelledby="branch-report-heading">
      <h2 id="branch-report-heading" className="text-lg font-semibold">Métricas por sucursal</h2>
      <p className="text-sm text-zinc-600">Ventas, importe y puntos acumulados de todos los movimientos asignados a una sucursal.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={ACTION} disabled={loadingMetrics} onClick={() => void loadMetrics()}>{loadingMetrics ? 'Consultando…' : metrics ? 'Actualizar métricas' : 'Consultar métricas'}</button>
        <button type="button" className={ACTION} onClick={async () => { setMetricsError(''); try { await exportCustomersCsv(token); } catch (reason) { setMetricsError(reason instanceof Error ? reason.message : 'No se pudo exportar.'); } }}><Download className="h-4 w-4" aria-hidden="true" /> Exportar clientes</button>
        <button type="button" className={ACTION} onClick={async () => { setMetricsError(''); try { await exportBranchMetricsCsv(token); } catch (reason) { setMetricsError(reason instanceof Error ? reason.message : 'No se pudo exportar.'); } }}><Download className="h-4 w-4" aria-hidden="true" /> Exportar métricas</button>
      </div>
      {metricsError && <p className="text-sm text-rose-800" role="alert">{metricsError}</p>}
      {metrics && <>
        <ul className="divide-y divide-zinc-200" aria-label="Métricas de sucursales">
          {metrics.branches.map(({branchId, name, sales, spend, points}) => <li key={branchId} className="grid gap-2 py-3 sm:grid-cols-4">
            <span className="font-medium">{name}</span><span className="text-sm text-zinc-700">{sales} ventas</span><span className="text-sm text-zinc-700">{formatCurrency(spend, state.config.currencySymbol)}</span><span className="text-sm text-zinc-700">{points} puntos</span>
          </li>)}
        </ul>
        {metrics.unassignedSales > 0 && <p className="text-sm text-zinc-600">Ventas anteriores sin sucursal asignada: {metrics.unassignedSales}.</p>}
      </>}
    </section>}
  </div>;
}
