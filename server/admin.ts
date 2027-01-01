import { readSessionCookie } from './sessionCookies.ts';
import { issueSession, readSession, revokeSession, type AdminSession } from './sessionStore.ts';
import type { Express, Request, Response } from 'express';
import { isBusinessPlanId } from '../src/utils/plans.ts';
import {
  changeBusinessPlanInSupabase,
  fetchAdminDashboardFromSupabase,
  rejectPlanRequestInSupabase,
} from './supabaseStore.ts';

interface GoogleIdentity {
  sub: string;
  email: string;
  name: string;
}

interface AdminRoutesOptions {
  // Success must come from server-side Supabase Auth verification and a confirmed email.
  verifyAdminAccessToken: (token: string) => Promise<
    { ok: true; user: GoogleIdentity } | { ok: false; status: number; error: string }
  >;
  expirePlans: () => Promise<void>;
  onPlanChanged?: (businessId: string) => Promise<void> | void;
}

const BUSINESS_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,47}$/;
const UUID_PATTERN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function readBearer(req: Request): string | undefined {
  return req.get('Authorization')?.match(/^Bearer ([^\s]{1,4096})$/i)?.[1];
}

function isAllowedAdmin(identity: GoogleIdentity): boolean {
  const email = (process.env.SUPERADMIN_EMAIL || process.env.SUPERADMIN_GOOGLE_EMAIL)?.trim().toLowerCase();
  return Boolean(email && email === identity.email.toLowerCase());
}

function respondError(res: Response, status: number, error: string): void {
  res.status(status).json({ ok: false, error });
}

export function registerSuperadminRoutes(app: Express, options: AdminRoutesOptions): void {
  const withAdmin = (handler: (req: Request, res: Response, admin: AdminSession) => Promise<void>) =>
    (req: Request, res: Response, next: (error?: unknown) => void): void => {
      void readSession(readBearer(req)).then(async admin => {
        if (admin?.role !== 'admin' || !isAllowedAdmin(admin)) {
          respondError(res, 401, 'Inicia sesión en Superadministración.');
          return;
        }
        await handler(req, res, admin);
      }).catch(next);
    };

  app.use('/api/admin', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.post('/api/admin/login', (req, res, next) => {
    void (async () => {
      if (!(process.env.SUPERADMIN_EMAIL || process.env.SUPERADMIN_GOOGLE_EMAIL)?.trim()) {
        respondError(res, 503, 'El acceso de superadministración aún no está configurado.');
        return;
      }
      const credential = readBearer(req);
      if (!credential) {
        respondError(res, 401, 'Inicia sesión en Supabase Auth para continuar.');
        return;
      }
      const verified = await options.verifyAdminAccessToken(credential);
      if (!verified.ok) {
        respondError(res, verified.status, verified.error);
        return;
      }
      if (!isAllowedAdmin(verified.user)) {
        respondError(res, 403, 'Esta cuenta de Google no tiene acceso a Superadministración.');
        return;
      }
      const { sub, email, name } = verified.user;
      const token = await issueSession(res, { role: 'admin', sub, email, name });
      res.json({ ok: true, token, admin: { email, name } });
    })().catch(next);
  });

  app.get('/api/admin/dashboard', withAdmin(async (_req, res) => {
    await options.expirePlans();
    res.json({ ok: true, ...await fetchAdminDashboardFromSupabase() });
  }));

  app.patch('/api/admin/businesses/:businessId/plan', withAdmin(async (req, res, admin) => {
    const { businessId } = req.params;
    const plan: unknown = req.body?.plan;
    const expectedPlan: unknown = req.body?.expectedPlan;
    if (typeof businessId !== 'string' || !BUSINESS_ID_PATTERN.test(businessId)
      || !isBusinessPlanId(plan) || !isBusinessPlanId(expectedPlan)) {
      respondError(res, 400, 'Selecciona un negocio y un plan válidos.');
      return;
    }
    const { durationMonths, expectedExpiresAt } = req.body;
    if (plan === 'inicial' ? durationMonths !== null
      : !Number.isInteger(durationMonths) || durationMonths < 1 || durationMonths > 12) {
      respondError(res, 400, 'Elige entre 1 y 11 meses o un año completo. Inicial no tiene vencimiento.');
      return;
    }
    if (expectedExpiresAt !== null && (typeof expectedExpiresAt !== 'string'
      || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(expectedExpiresAt)
      || !Number.isFinite(Date.parse(expectedExpiresAt)))) {
      respondError(res, 400, 'Actualiza la lista para comprobar la vigencia del plan.');
      return;
    }
    const result = await changeBusinessPlanInSupabase(
      businessId, plan, expectedPlan, durationMonths, expectedExpiresAt, admin,
    );
    if (result === 'conflict') {
      respondError(res, 409, 'El plan cambió desde que abriste esta pantalla. Actualízala y vuelve a intentarlo.');
      return;
    }
    if (result === 'not_found') {
      respondError(res, 404, 'El negocio ya no está disponible.');
      return;
    }
    try {
      await options.onPlanChanged?.(businessId);
    } catch {
      console.warn('[AuraPuntos] El plan se guardó. No se pudo notificar el cambio al instante.');
    }
    res.json({ ok: true, businessId, plan });
  }));

  app.patch('/api/admin/requests/:id', withAdmin(async (req, res, admin) => {
    const { id } = req.params;
    if (typeof id !== 'string' || !UUID_PATTERN.test(id) || req.body?.decision !== 'reject') {
      respondError(res, 400, 'La solicitud o la decisión no son válidas.');
      return;
    }
    if (!await rejectPlanRequestInSupabase(id, admin.sub)) {
      respondError(res, 409, 'La solicitud ya fue atendida o no está disponible.');
      return;
    }
    res.json({ ok: true });
  }));

  app.post('/api/session/admin', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const token = readSessionCookie(req, 'admin');
    void readSession(token).then(session => {
      if (session?.role !== 'admin' || !isAllowedAdmin(session)) {
        res.json({ token: null });
        return;
      }
      res.json({ token, admin: { email: session.email, name: session.name } });
    }).catch(next);
  });

  app.post('/api/admin/logout', withAdmin(async (req, res) => {
    await revokeSession(readBearer(req)!);
    res.json({ ok: true });
  }));
}
