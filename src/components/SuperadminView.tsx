import { AgencySignature } from './AgencySignature';
import { useEffect, useState } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ArrowLeft, Check, ChevronDown, LogOut, Search, ShieldCheck, Store } from 'lucide-react';
import type { BusinessPlanId } from '../utils/plans';
import { LANDING_PLANS } from '../utils/landingLogic';

interface AdminBusiness {
  businessId: string;
  businessName: string;
  businessType: string;
  ownerEmail: string | null;
  plan: BusinessPlanId;
}

interface PlanRequest {
  id: string;
  businessId: string;
  currentPlan: BusinessPlanId;
  requestedPlan: BusinessPlanId;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  resolvedAt: string | null;
}

interface Dashboard {
  businesses: AdminBusiness[];
  requests: PlanRequest[];
}

const PLAN_LABELS = Object.fromEntries(LANDING_PLANS.map(({ id, name }) => [id, name])) as Record<BusinessPlanId, string>;
const BTN = 'min-h-11 rounded-xl px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b91431] disabled:opacity-50';
const BORDER_BTN = `${BTN} border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-100`;
const PRIMARY_BTN = `${BTN} bg-zinc-900 text-white hover:bg-zinc-700`;
const FIELD = 'min-h-11 min-w-0 rounded-xl border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b91431]';
let adminAuthClient: SupabaseClient | null = null;

async function getAdminAuthClient(): Promise<SupabaseClient> {
  if (adminAuthClient) return adminAuthClient;
  const response = await fetch('/api/auth/config', { headers: { Accept: 'application/json' }, cache: 'no-store' });
  const config = await response.json().catch(() => null) as { url?: unknown; publishableKey?: unknown } | null;
  if (!response.ok || typeof config?.url !== 'string' || typeof config.publishableKey !== 'string') {
    throw new Error('Supabase Auth no está configurado para iniciar sesión.');
  }
  adminAuthClient = createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return adminAuthClient;
}

class AdminRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function adminFetch<T>(path: string, token: string, options?: { method: string; body?: unknown }): Promise<T> {
  const result = await fetch(`/api/admin${path}`, {
    method: options?.method ?? 'GET',
    keepalive: path === '/logout',
    headers: { Authorization: `Bearer ${token}`, ...(options?.body ? { 'Content-Type': 'application/json' } : {}) },
    body: options?.body ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });
  const data = await result.json().catch(() => null);
  if (!result.ok || !data?.ok) throw new AdminRequestError(data?.error ?? 'No se pudo conectar con Administración.', result.status);
  return data as T;
}

function PlanBadge({ plan }: { plan: BusinessPlanId }) {
  const colors = plan === 'inicial' ? 'bg-zinc-100 text-zinc-700' : plan === 'negocio' ? 'bg-rose-100 text-rose-900' : 'bg-zinc-900 text-white';
  return <span className={`inline-flex w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${colors}`}>{PLAN_LABELS[plan]}</span>;
}

export default function SuperadminView() {
  const [restoring, setRestoring] = useState(true);
  const [session, setSession] = useState<{token: string; admin: {email: string; name: string}} | null>(null);
  const [data, setData] = useState<Dashboard | null>(null);
  const [filter, setFilter] = useState<BusinessPlanId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, BusinessPlanId>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => { document.title = 'Administración de planes - AuraPuntos'; }, []);

  function reportFailure(reason: unknown) {
    if (reason instanceof AdminRequestError && reason.status === 401) {
      setSession(null);
      setData(null);
    }
    setError(reason instanceof Error && reason.name !== 'TypeError' ? reason.message : 'No se pudo conectar. Revisa tu conexión e inténtalo nuevamente.');
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      const response = await fetch('/api/session/admin', {
        method: 'POST', headers: { 'x-aura-session': 'restore' },
      });
      if (!response.ok) throw new Error('No se pudo recuperar la sesión.');
      const account = await response.json();
      if (!account.token || !active) return;
      const fresh = await adminFetch<Dashboard>('/dashboard', account.token);
      if (active) {
        setSession(account);
        setData(fresh);
      }
    })().catch(reason => { if (active) reportFailure(reason); })
      .finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, []);

  async function refresh(token: string) {
    const fresh = await adminFetch<Dashboard>('/dashboard', token);
    setData(fresh);
    setDrafts({});
  }

  async function login() {
    setBusy('login'); setError(''); setStatus('');
    try {
      const client = await getAdminAuthClient();
      const { data, error: authError } = creatingAccount
        ? await client.auth.signUp({ email: email.trim().toLowerCase(), password })
        : await client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (authError) throw new Error(creatingAccount
        ? 'No se pudo crear la cuenta. Revisa el correo y la contraseña, o confirma tu correo si ya recibiste el mensaje.'
        : 'Correo o contraseña incorrectos, o el correo aún no está confirmado.');
      if (!data.session?.access_token) {
        setStatus('Te enviamos un correo de confirmación. Confirma la cuenta y luego inicia sesión aquí.');
        return;
      }
      const account = await adminFetch<NonNullable<typeof session>>('/login', data.session.access_token, { method: 'POST' });
      await refresh(account.token);
      setSession(account);
    } catch (reason) { reportFailure(reason); }
    finally { setBusy(null); }
  }

  async function mutate(key: string, path: string, body: unknown, message: string) {
    if (!session || busy) return;
    setBusy(key); setError(''); setStatus('');
    try {
      await adminFetch(path, session.token, { method: 'PATCH', body });
      setStatus(message);
      await refresh(session.token);
    } catch (reason) { reportFailure(reason); }
    finally { setBusy(null); }
  }

  function changePlan(business: AdminBusiness, plan: BusinessPlanId) {
    return mutate(business.businessId, `/businesses/${encodeURIComponent(business.businessId)}/plan`, { plan, expectedPlan: business.plan }, `Plan de ${business.businessName} actualizado a ${PLAN_LABELS[plan]}.`);
  }

  async function logout() {
    if (!session || busy) return;
    setBusy('logout');
    try {
      await adminFetch('/logout', session.token, { method: 'POST' });
    } catch (reason) {
      if (!(reason instanceof AdminRequestError && reason.status === 401)) {
        setError('No se pudo cerrar tu sesión. Revisa tu conexión y vuelve a intentarlo.');
        return;
      }
    } finally {
      setBusy(null);
    }
    void adminAuthClient?.auth.signOut({ scope: 'local' });
    setSession(null); setData(null); setDrafts({}); setStatus(''); setError(''); setFilter('all'); setQuery('');
  }

  const businesses = data?.businesses ?? [];
  const pending = data?.requests.filter((item) => item.status === 'pending') ?? [];
  const businessById = new Map(businesses.map((business) => [business.businessId, business]));
  const matching = businesses.filter((business) => (filter === 'all' || business.plan === filter) &&
    `${business.businessName} ${business.ownerEmail ?? ''} ${business.businessId}`.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')));

  return (
    <div className="min-h-screen bg-[#f3f3f6] text-[#111113]">
      <header className="sticky top-0 z-10 border-b border-white/90 bg-white/90 backdrop-blur-md supports-[backdrop-filter]:bg-white/80">
        <div className="mx-auto flex min-h-[64px] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <a href="/" className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b91431]">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> AuraPuntos
          </a>
          {session && <button type="button" className={`${BORDER_BTN} inline-flex items-center gap-2`} disabled={Boolean(busy)} onClick={logout}><LogOut className="h-4 w-4" aria-hidden="true" /> Salir</button>}
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Administración de planes</h1>
          {session && <p className="mt-2 break-all text-sm text-zinc-600">{session.admin.email}</p>}
        </div>
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">{error}</p>}
        {status && <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><Check className="h-4 w-4" aria-hidden="true" /> {status}</p>}

        {restoring ? <p role="status">Recuperando sesión…</p> : !session ? (
          <section className="max-w-md space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6" aria-labelledby="admin-entry">
            <ShieldCheck className="h-7 w-7 text-[#b91431]" aria-hidden="true" />
            <h2 id="admin-entry" className="text-lg font-semibold">Acceso de superadministración</h2>
            <p className="text-sm text-zinc-700">Inicia sesión con la cuenta de Supabase autorizada para gestionar los planes de AuraPuntos.</p>
            <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void login(); }}>
              <label className="grid gap-1 text-sm font-medium">Correo electrónico<input className={FIELD} type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
              <label className="grid gap-1 text-sm font-medium">Contraseña<input className={FIELD} type="password" autoComplete={creatingAccount ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
              <button className={`${PRIMARY_BTN} w-full`} type="submit" disabled={busy === 'login'}>{busy === 'login' ? 'Conectando…' : creatingAccount ? 'Crear acceso de superadmin' : 'Iniciar sesión'}</button>
            </form>
            <button className="text-sm font-semibold text-zinc-700 underline underline-offset-4" type="button" onClick={() => { setCreatingAccount((value) => !value); setError(''); setStatus(''); }}>
              {creatingAccount ? 'Ya tengo una cuenta' : 'Crear mi acceso de superadmin'}
            </button>
          </section>
        ) : (
          <>
            <section aria-labelledby="admin-requests" className="space-y-3">
              <div className="flex items-center gap-2"><h2 id="admin-requests" className="text-xl font-semibold">Solicitudes pendientes</h2><span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-900">{pending.length}</span></div>
              {pending.length === 0 ? <p className="rounded-2xl border border-zinc-200 bg-white px-5 py-4 text-sm text-zinc-600">Cuando un negocio solicite otro plan, aparecerá aquí.</p> : (
                <ul className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
                  {pending.map((request) => {
                    const business = businessById.get(request.businessId);
                    return <li key={request.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0"><p className="break-words font-semibold">{business?.businessName ?? request.businessId}</p><p className="mt-1 text-sm text-zinc-600">{PLAN_LABELS[request.currentPlan]} → {PLAN_LABELS[request.requestedPlan]}</p></div>
                      <div className="flex flex-wrap gap-2">
                        <button className={BORDER_BTN} disabled={Boolean(busy)} type="button" onClick={() => void mutate(request.id, `/requests/${encodeURIComponent(request.id)}`, { decision: 'reject' }, 'Solicitud rechazada.')}>Rechazar</button>
                        <button className={PRIMARY_BTN} disabled={!business || Boolean(busy)} type="button" onClick={() => business && void changePlan(business, request.requestedPlan)}>{busy === business?.businessId ? 'Aprobando…' : 'Aprobar'}</button>
                      </div>
                    </li>;
                  })}
                </ul>
              )}
            </section>

            <section aria-labelledby="admin-businesses" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="admin-businesses" className="text-xl font-semibold">Negocios</h2><button type="button" className={BORDER_BTN} disabled={Boolean(busy)} onClick={async () => { setBusy('refresh'); setError(''); try { await refresh(session.token); } catch (reason) { reportFailure(reason); } finally { setBusy(null); } }}>{busy === 'refresh' ? 'Actualizando…' : 'Actualizar lista'}</button></div>
              <div className="grid gap-3 sm:grid-cols-[1fr_190px]">
                <label className="grid gap-1 text-sm font-medium">Buscar negocio<span className="relative"><Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-zinc-500" aria-hidden="true" /><input type="search" className={`${FIELD} w-full pl-9`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nombre o correo del dueño" /></span></label>
                <label className="grid gap-1 text-sm font-medium">Plan actual<span className="relative"><select className={`${FIELD} w-full appearance-none pr-8`} value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}><option value="all">Todos los planes</option>{LANDING_PLANS.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-3.5 h-4 w-4" aria-hidden="true" /></span></label>
              </div>
              {matching.length === 0 ? <p className="rounded-2xl border border-zinc-200 bg-white px-5 py-4 text-sm text-zinc-600">{businesses.length ? 'No hay negocios que coincidan con los filtros.' : 'Todavía no se han registrado negocios.'}</p> : (
                <ul className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white">
                  {matching.map((business) => {
                    const next = drafts[business.businessId] ?? business.plan;
                    return <li key={business.businessId} className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                      <div className="flex min-w-0 items-start gap-3"><Store className="mt-1 h-5 w-5 shrink-0 text-[#b91431]" aria-hidden="true" /><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="break-words font-semibold">{business.businessName}</p><PlanBadge plan={business.plan} /></div><p className="mt-1 break-all text-sm text-zinc-600">{business.ownerEmail ?? 'Sin correo registrado'}</p></div></div>
                      <div className="flex min-w-0 flex-wrap gap-2">
                        <select aria-label={`Nuevo plan para ${business.businessName}`} className={`${FIELD} grow`} disabled={Boolean(busy)} value={next} onChange={(e) => setDrafts((before) => ({ ...before, [business.businessId]: e.target.value as BusinessPlanId }))}>{LANDING_PLANS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select>
                        <button className={PRIMARY_BTN} disabled={next === business.plan || Boolean(busy)} type="button" onClick={() => void changePlan(business, next)}>{busy === business.businessId ? 'Guardando…' : 'Cambiar plan'}</button>
                      </div>
                    </li>;
                  })}
                </ul>
              )}
              <p className="text-sm text-zinc-600" role="status">{matching.length} {matching.length === 1 ? 'negocio visible' : 'negocios visibles'}</p>
            </section>
          </>
        )}
      </main>
      <footer className="admin-signature"><AgencySignature /></footer>
    </div>
  );
}
