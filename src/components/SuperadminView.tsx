import { DashboardShell, ThemeSwitch } from './ThemeSwitch';
import { Wordmark } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Masthead';
import './SuperadminView.css';
import { AgencySignature } from './AgencySignature';
import { useEffect, useState } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CalendarDays, Check, LogOut, RefreshCw, ShieldCheck, Store } from 'lucide-react';
import type { BusinessPlanId } from '../utils/plans';
import { LANDING_PLANS } from '../utils/landingLogic';

interface AdminBusiness {
  businessId: string;
  businessName: string;
  businessType: string;
  ownerEmail: string | null;
  plan: BusinessPlanId;
  planExpiresAt: string | null;
  planDurationMonths: number | null;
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

interface Inquiry {
  id: string;
  plan: BusinessPlanId | null;
  businessName: string;
  contactName: string;
  email: string;
  phone: string | null;
  message: string | null;
  createdAt: string;
}

interface Dashboard {
  businesses: AdminBusiness[];
  requests: PlanRequest[];
  inquiries: Inquiry[];
}

const PLAN_LABELS = Object.fromEntries(LANDING_PLANS.map(({ id, name }) => [id, name])) as Record<BusinessPlanId, string>;
const SECONDARY = 'btn-secondary rounded-full min-h-11 px-4 font-semibold text-sm';
const PRIMARY = 'btn-ink rounded-full min-h-11 px-5 font-semibold text-sm';
const FIELD = 'ios-input w-full min-w-0 min-h-11 text-sm';
const dateFormat = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' });

function Duration({ name, months, onChange, disabled }: {
  name: string;
  months: number;
  onChange: (value: number) => void;
  disabled: boolean;
}) {
  return <label>Vigencia
    <select className={FIELD} aria-label={name} value={months} onChange={e => onChange(Number(e.target.value))} disabled={disabled}>
      <option disabled value={0}>Elegir plazo</option>
      <optgroup label="Mensual">
        {Array.from({length: 11}, (_, i) => <option key={i} value={i + 1}>{i + 1} {i ? 'meses' : 'mes'}</option>)}
      </optgroup>
      <option value={12}>Anual · 12 meses</option>
    </select>
  </label>;
}

function CurrentTerm({ business }: { business: AdminBusiness }) {
  const { plan, planDurationMonths: months, planExpiresAt: expiry } = business;
  const term = months === 12 ? 'Anual' : months === 1 ? '1 mes' : months ? months + ' meses' : '';
  return <p className="sa-expiry">
    <CalendarDays size={15} aria-hidden="true" />
    {plan === 'inicial' || !expiry ? 'Sin vencimiento' :
      <span>{term && term + ' · '}Vence el <time dateTime={expiry}>{dateFormat.format(new Date(expiry))}</time> (Lima)</span>}
  </p>;
}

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
  return <span className="accent-tint-pill rounded-full px-3 py-1 text-xs font-semibold">{PLAN_LABELS[plan]}</span>;
}

const PAGE_SIZE = 3;

function ContactInbox({ inquiries, busy, onRefresh }: {
  inquiries: Inquiry[];
  busy: string | null;
  onRefresh: () => void;
}) {
  const [page, setPage] = useState(0);
  const offset = page < inquiries.length ? page : 0;
  const last = Math.min(offset + PAGE_SIZE, inquiries.length);
  return (
    <section aria-labelledby="admin-inquiries" className="glass-regular sa-sheet sa-inbox">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="admin-inquiries">Consultas de la web</h2>
        <button type="button" className={SECONDARY + ' flex items-center gap-2'} disabled={Boolean(busy)} onClick={() => { setPage(0); onRefresh(); }}>
          <RefreshCw size={16} aria-hidden="true" />{busy === 'inquiries' ? 'Actualizando…' : 'Actualizar consultas'}
        </button>
      </div>
      <p className="sa-meta" role="status">{inquiries.length
        ? `Consultas ${offset + 1}–${last} de ${inquiries.length} · ${inquiries.length === 100 ? 'Últimas 100' : 'Más recientes primero'} · Hora de Lima`
        : 'Aquí aparecerán los mensajes del formulario de contacto de AuraPuntos.'}</p>
      <ul aria-busy={busy === 'inquiries'}>
        {inquiries.slice(offset, last).map(item => (
          <li key={item.id} className="sa-inquiry">
            <div>
              <h3>{item.businessName}</h3>
              <p>{item.contactName}</p>
              <time className="sa-meta" dateTime={item.createdAt}>{dateFormat.format(new Date(item.createdAt))}</time>
            </div>
            <div>
              {item.plan && <PlanBadge plan={item.plan} />}
              {item.message && <p className="sa-meta whitespace-pre-wrap">{item.message}</p>}
            </div>
            <div className="grid content-start">
              {item.email && <a href={'mailto:' + encodeURIComponent(item.email).replace('%40', '@')}>{item.email}</a>}
              {item.phone && <a href={'tel:' + item.phone.replace(/[^+\d]/g, '')}>{item.phone}</a>}
            </div>
          </li>
        ))}
      </ul>
      {inquiries.length > PAGE_SIZE && <div className="flex flex-wrap gap-2">
        <button className={SECONDARY} type="button" disabled={!offset} onClick={() => setPage(offset - PAGE_SIZE)}>Anteriores</button>
        <button className={SECONDARY} type="button" disabled={last === inquiries.length} onClick={() => setPage(last)}>Siguientes</button>
      </div>}
    </section>
  );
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
  const [terms, setTerms] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => { document.title = 'Administración de planes - AuraPuntos'; }, []);

  function reportFailure(reason: unknown) {
    if (reason instanceof AdminRequestError && reason.status === 401) {
      setSession(null);
      setData(null); setDrafts({}); setTerms({}); setQuery(''); setFilter('all');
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
    setDrafts({}); setTerms({});
  }

  async function refreshInquiries() {
    if (!session || busy) return;
    setBusy('inquiries'); setError(''); setStatus('');
    try {
      const { inquiries } = await adminFetch<Dashboard>('/dashboard', session.token);
      setData(current => current && { ...current, inquiries });
      setStatus('Consultas actualizadas.');
    } catch (reason) { reportFailure(reason); }
    finally { setBusy(null); }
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

  function changePlan(business: AdminBusiness, plan: BusinessPlanId, months: number) {
    return mutate(business.businessId, `/businesses/${encodeURIComponent(business.businessId)}/plan`, {
      plan, expectedPlan: business.plan, durationMonths: plan === 'inicial' ? null : months,
      expectedExpiresAt: business.planExpiresAt ?? null,
    }, `Plan de ${business.businessName} actualizado a ${PLAN_LABELS[plan]}.`);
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
    setSession(null); setData(null); setDrafts({}); setTerms({}); setStatus(''); setError(''); setFilter('all'); setQuery('');
  }

  const businesses = data?.businesses ?? [];
  const pending = data?.requests.filter((item) => item.status === 'pending') ?? [];
  const businessById = new Map(businesses.map((business) => [business.businessId, business]));
  const matching = businesses.filter((business) => (filter === 'all' || business.plan === filter) &&
    `${business.businessName} ${business.ownerEmail ?? ''} ${business.businessId}`.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')));

  return (
    <DashboardShell role="owner" style={{}}>
      <a className="ap-skip" href="#admin-panel">Ir al contenido</a>
      <header className="owner-header sa-header">
        <Wordmark onHome={() => window.location.assign('/')} />
        <div className="owner-tools">
          <ThemeSwitch />
          {session && <button type="button" aria-label="Salir" title="Salir" disabled={Boolean(busy)} onClick={logout}>
            <LogOut size={18} aria-hidden="true" /><span>Salir</span>
          </button>}
        </div>
      </header>
      <main id="admin-panel" className="owner-main sa-panel" tabIndex={-1}>
        <div className={session ? 'sa-heading' : 'sa-login'}>
          <h1>Administración de planes</h1>
          {session && <p className="sa-meta">{session.admin.email}</p>}
        </div>
        {error && <p role="alert" className="sa-alert">{error}</p>}
        {status && <p role="status" className="sa-status"><Check size={18} aria-hidden="true" /> {status}</p>}
        {restoring ? <p role="status">Recuperando sesión…</p> : !session ? (
          <section className="glass-regular sa-login sa-sheet" aria-labelledby="admin-entry">
            <ShieldCheck size={32} className="text-[var(--brand)]" aria-hidden="true" />
            <h2 id="admin-entry">Acceso de superadministración</h2>
            <p className="sa-meta">Usa la cuenta autorizada para gestionar los planes de los negocios.</p>
            <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); void login(); }}>
              <label>Correo electrónico<input className={FIELD} type="email" name="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
              <label>Contraseña<input className={FIELD} type="password" name="password" autoComplete={creatingAccount ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
              <button className={PRIMARY} type="submit" disabled={Boolean(busy)}>{busy ? 'Conectando…' : creatingAccount ? 'Crear acceso de superadmin' : 'Iniciar sesión'}</button>
            </form>
            <button className="text-sm font-semibold text-[var(--brand)] underline underline-offset-4 min-h-11" disabled={Boolean(busy)} type="button" onClick={() => { setCreatingAccount(value => !value); setError(''); setStatus(''); }}>
              {creatingAccount ? 'Ya tengo una cuenta' : 'Crear mi acceso de superadmin'}
            </button>
          </section>
        ) : (
          <>
            <section aria-labelledby="admin-requests" className="glass-regular sa-sheet">
              <div className="flex items-center gap-2">
                <h2 id="admin-requests">Solicitudes pendientes</h2>
                <span className="owner-count text-center px-2">{pending.length}</span>
              </div>
              {!pending.length ? <p className="sa-meta">Aquí verás los cambios de plan que soliciten los negocios.</p> :
                <ul>
                  {pending.map(request => {
                    const business = businessById.get(request.businessId);
                    const months = terms[request.id] ?? 1;
                    return <li key={request.id} className="sa-row">
                      <div>
                        <h3>{business?.businessName ?? request.businessId}</h3>
                        <p className="sa-meta">{PLAN_LABELS[request.currentPlan]} → {PLAN_LABELS[request.requestedPlan]}</p>
                      </div>
                      <div className="sa-actions">
                        <Duration name={'Vigencia de solicitud para ' + (business?.businessName ?? request.businessId)} months={months} disabled={Boolean(busy)}
                          onChange={value => setTerms(before => ({...before, [request.id]: value}))} />
                        <button className={SECONDARY} disabled={Boolean(busy)} type="button" onClick={() => void mutate(request.id, `/requests/${encodeURIComponent(request.id)}`, { decision: 'reject' }, 'Solicitud rechazada.')}>{busy === request.id ? 'Rechazando…' : 'Rechazar'}</button>
                        <button className={PRIMARY} disabled={!business || Boolean(busy)} type="button" onClick={() => business && void changePlan(business, request.requestedPlan, months)}>{busy === business?.businessId ? 'Guardando…' : 'Aprobar'}</button>
                      </div>
                    </li>;
                  })}
                </ul>}
            </section>
            <ContactInbox inquiries={data?.inquiries ?? []} busy={busy} onRefresh={refreshInquiries} />
            <section aria-labelledby="admin-businesses" className="sa-sheet glass-regular" aria-busy={Boolean(busy)}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="admin-businesses">Negocios</h2>
                <button type="button" className={SECONDARY + ' flex items-center gap-2'} disabled={Boolean(busy)}
                  onClick={async () => { setBusy('refresh'); setError(''); setStatus(''); try { await refresh(session.token); } catch (reason) { reportFailure(reason); } finally { setBusy(null); } }}>
                  <RefreshCw size={16} aria-hidden="true"/>{busy === 'refresh' ? 'Actualizando…' : 'Actualizar lista'}
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_205px]">
                <label>Buscar negocio<input type="search" className={FIELD} value={query} onChange={e => setQuery(e.target.value)} placeholder="Nombre o correo del dueño" /></label>
                <label>Plan actual<select className={FIELD} value={filter} onChange={e => setFilter(e.target.value as typeof filter)}>
                  <option value="all">Todos los planes</option>
                  {LANDING_PLANS.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
                </select></label>
              </div>
              <p className="sa-meta" role="status">{matching.length ? matching.length + (matching.length === 1 ? ' negocio visible' : ' negocios visibles') :
                businesses.length ? 'No hay negocios que coincidan con los filtros. Cambia la búsqueda o el plan.' : 'Todavía no se han registrado negocios.'}</p>
              <ul>
                {matching.map(business => {
                  const {businessId: id, businessName: name, plan} = business;
                  const next = drafts[id] ?? plan;
                  const renewing = next === plan;
                  const months = terms[id] ?? (renewing ? 0 : 1);
                  return <li key={id} className="sa-row">
                    <div className="flex gap-3 items-start">
                      <span className="sa-store"><Store size={20} aria-hidden="true"/></span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2"><h3>{name}</h3><PlanBadge plan={plan} /></div>
                        <p className="sa-meta">{business.ownerEmail ?? 'Sin correo registrado'}</p>
                        <CurrentTerm business={business}/>
                      </div>
                    </div>
                    <form className="sa-actions" onSubmit={e => {
                      e.preventDefault();
                      if (renewing && (next === 'inicial' || !months)) return;
                      void changePlan(business, next, months);
                    }}>
                      <label>Nuevo plan
                        <select aria-label={`Nuevo plan para ${name}`} className={FIELD} disabled={Boolean(busy)} value={next}
                          onChange={e => {
                            const value = e.target.value as BusinessPlanId;
                            setDrafts(before => ({ ...before, [id]: value }));
                            setTerms(before => ({ ...before, [id]: value === plan ? 0 : 1 }));
                          }}>
                          {LANDING_PLANS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                        </select>
                      </label>
                      {next !== 'inicial' && <Duration name={`Vigencia para ${name}`} months={months} disabled={Boolean(busy)}
                        onChange={value => setTerms(before => ({...before, [id]: value}))} />}
                      <button className={PRIMARY} disabled={Boolean(busy) || (renewing && (next === 'inicial' || !months))} type="submit">
                        {busy === id ? 'Guardando…' : renewing && next !== 'inicial' ? 'Renovar' : 'Cambiar plan'}
                      </button>
                      {next !== 'inicial' && <p className="sa-meta">{renewing && business.planExpiresAt ? 'El plazo se suma a la vigencia actual.' : 'La vigencia empieza al guardar.'} Al vencer, vuelve a Inicial.</p>}
                      {next === 'inicial' && !renewing && <p className="sa-meta">El cambio a Inicial es inmediato.</p>}
                    </form>
                  </li>;
                })}
              </ul>
            </section>
          </>
        )}
        <AgencySignature />
      </main>
    </DashboardShell>
  );
}
