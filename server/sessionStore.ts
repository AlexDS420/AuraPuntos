import { createHash, randomBytes } from 'node:crypto';
import type { Response } from 'express';
import { getSupabaseAdmin } from './supabaseStore.ts';
import { saveSessionCookie } from './sessionCookies.ts';

export type OwnerIdentity = {
  ownerId: string; businessId: string; email: string; ownerName: string; ownerRole?: string;
};
export type BusinessSession =
  | ({ role: 'owner' } & OwnerIdentity)
  | { role: 'customer'; businessId: string; memberId: string };
export type AdminSession = { role: 'admin'; sub: string; email: string; name: string };
type Session = BusinessSession | AdminSession;
const local = new Map<string, { session: Session; expires: number }>();
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const subject = (s: Session) => s.role === 'admin' ? s.sub : s.role === 'owner' ? s.ownerId : s.memberId;

export async function issueSession(res: Response, session: Session) {
  const admin = session.role === 'admin';
  const token = (admin ? 'adm_' : '') + randomBytes(32).toString('hex');
  const hash = digest(token);
  const db = getSupabaseAdmin();
  if (db) {
    const { error, data } = await db.rpc('aurapuntos_issue_session', {
      p_hash: hash, p_kind: session.role, p_business: admin ? null : session.businessId,
      p_subject: subject(session),
      p_info: admin || (session.role === 'owner' && session.ownerId === 'owner-env') ? session : null,
    });
    if (error || data !== true) throw new Error('No se pudo guardar la sesión.');
  } else {
    // Only development without a configured database uses in-memory sessions.
    const now = Date.now();
    for (const [key, entry] of local) if (entry.expires <= now) local.delete(key);
    local.set(hash, { session, expires: now + (admin ? 2 : 12) * 3600000 });
  }
  saveSessionCookie(res, admin ? 'admin' : session.role + '_' + session.businessId, token);
  return token;
}

export async function readSessions(tokens: (string | undefined)[]) {
  const hashes = new Set<string>();
  for (const token of tokens) if (token && /^(adm_)?[a-f0-9]{64}$/.test(token)) hashes.add(digest(token));
  const result = new Map<string, Session>();
  if (hashes.size) {
    const db = getSupabaseAdmin();
    if (db) {
      const { data, error } = await db.rpc('aurapuntos_read_sessions', { p_hashes: [...hashes] });
      if (error || !data) throw new Error('No se pudo consultar la sesión.');
      for (const hash of hashes) if (data[hash]) result.set(hash, data[hash]);
    } else {
      for (const hash of hashes) {
        const entry = local.get(hash);
        if (entry && entry.expires > Date.now()) result.set(hash, entry.session);
      }
    }
  }
  return (token?: string | null) => token ? result.get(digest(token)) : undefined;
}

export async function readSession(token?: string | null) {
  return token ? (await readSessions([token]))(token) : undefined;
}

export async function revokeSession(token: string, others = false) {
  const hash = digest(token);
  const db = getSupabaseAdmin();
  if (db) {
    const { error, data } = await db.rpc('aurapuntos_revoke_session', { p_hash: hash, p_others: others });
    if (error || data !== true) throw new Error('No se pudo cerrar la sesión.');
  } else if (!others) {
    local.delete(hash);
  } else {
    const current = local.get(hash)?.session;
    if (!current || current.role === 'admin') return;
    for (const [key, { session }] of local) {
      if (key !== hash && session.role === current.role && current.businessId === session.businessId &&
          subject(current) === subject(session)) local.delete(key);
    }
  }
}
