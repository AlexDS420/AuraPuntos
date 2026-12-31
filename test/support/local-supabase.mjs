import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { googleIdentities } from './google-identities.mjs';

export const fixtureKey = 'aurapuntos-local-test-only';

function quoteIdentifier(value) {
  if (!/^[a-z][a-z0-9_]*$/i.test(value)) {
    throw new Error(`Unsupported fixture identifier: ${value}`);
  }
  return `"${value}"`;
}

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(data === undefined ? undefined : JSON.stringify(data));
}

async function readBody(req) {
  const buffers = [];
  for await (const chunk of req) buffers.push(chunk);
  return JSON.parse(Buffer.concat(buffers).toString('utf8'));
}

// The HTTP boundary imitates only the PostgREST operations used by this app.
// PostgreSQL itself runs the real schema and RPCs with the service_role grants.
export async function startLocalSupabase() {
  const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
  const db = await PGlite.create();
  const schema = new URL('../../supabase/schema.sql', import.meta.url);
  const migrationDir = new URL('../../supabase/migrations/', import.meta.url);
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  await db.exec(await readFile(schema, 'utf8'));
  for (const name of (await readdir(migrationDir)).filter((name) => name.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(name, migrationDir), 'utf8'));
  }
  await db.exec('set role service_role;');

  let failWrite = false;
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (req.method === 'GET' && url.pathname === '/auth/v1/user' && req.headers.apikey === fixtureKey) {
        const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
        const identity = googleIdentities.get(token);
        if (!identity) return send(res, 401, { message: 'No test identity' });
        const provider = identity.provider ?? 'google';
        const confirmedAt = identity.unconfirmed ? null : '2026-12-30T00:00:00.000Z';
        const verifiedIdentityEmail = !identity.unconfirmed && !identity.unverifiedGoogleEmail;
        return send(res, 200, {
          id: identity.id,
          email: identity.email,
          email_confirmed_at: confirmedAt,
          confirmed_at: confirmedAt,
          app_metadata: { provider, providers: [provider] },
          user_metadata: { name: identity.name, full_name: identity.name, email_verified: !identity.unconfirmed, sub: identity.sub, provider: identity.userProvider },
          identities: [{ provider, id: identity.sub, identity_data: { sub: identity.sub, name: identity.name, email: identity.email, email_verified: verifiedIdentityEmail } }],
        });
      }
      const resource = url.pathname.match(/^\/rest\/v1\/(rpc\/)?(aurapuntos_[a-z_]+)$/);
      if (!resource || req.headers.apikey !== fixtureKey) return send(res, 404, { message: 'Unsupported test request' });
      const [, isRpc, name] = resource;
      if (isRpc && req.method === 'POST') {
        if (failWrite && name.startsWith('aurapuntos_save_tenant')) {
          failWrite = false;
          return send(res, 500, { code: 'XX000', message: 'Simulated write failure' });
        }
        const body = await readBody(req);
        const args = Object.entries(body);
        const names = args.map(([key], i) => `${quoteIdentifier(key)} => $${i + 1}`);
        const values = args.map(([, value]) => value && typeof value === 'object' ? JSON.stringify(value) : value);
        const { rows } = await db.query(`select public.${quoteIdentifier(name)}(${names.join(',')}) as result`, values);
        return send(res, 200, rows[0].result);
      }
      if (req.method === 'POST' && name === 'aurapuntos_landing_inquiries') {
        const entries = Object.entries(await readBody(req));
        const columns = entries.map(([key]) => quoteIdentifier(key));
        const placeholders = entries.map((_, i) => `$${i + 1}`);
        await db.query(`insert into public.${quoteIdentifier(name)} (${columns}) values (${placeholders})`, entries.map(([, value]) => value));
        return send(res, 201);
      }
      if (req.method !== 'GET') return send(res, 405, { message: 'Unsupported fixture method' });

      const select = url.searchParams.get('select') || '*';
      const columns = select === '*' ? select : select.split(',').map(quoteIdentifier).join(',');
      const conditions = [];
      const values = [];
      for (const [key, value] of url.searchParams) {
        if (['select', 'order', 'limit', 'offset'].includes(key)) continue;
        const i = value.indexOf('.');
        const comparison = { eq: '=', gt: '>', gte: '>=' }[value.slice(0, i)];
        if (!comparison) throw new Error(`Unsupported fixture filter: ${key}`);
        values.push(value.slice(i + 1));
        conditions.push(`${quoteIdentifier(key)} ${comparison} $${values.length}`);
      }
      const order = url.searchParams.get('order')?.split(',').map((item) => {
        const [column, direction] = item.split('.');
        return `${quoteIdentifier(column)} ${direction === 'desc' ? 'desc' : 'asc'}`;
      });
      const limit = Number(url.searchParams.get('limit')) || 1000;
      const offset = Number(url.searchParams.get('offset')) || 0;
      const where = conditions.length ? ` where ${conditions.join(' and ')}` : '';
      const orderBy = order ? ` order by ${order.join(',')}` : '';
      const { rows } = await db.query(`select ${columns} from public.${quoteIdentifier(name)}${where}${orderBy} limit ${limit} offset ${offset}`, values);
      const single = req.headers.accept === 'application/vnd.pgrst.object+json';
      if (single && rows.length !== 1) return send(res, 406, { code: 'PGRST116', details: `The result contains ${rows.length} rows` });
      return send(res, 200, single ? rows[0] : rows);
    } catch (error) {
      return send(res, error.code === '23505' ? 409 : 400, { code: error.code, message: error.message });
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    db,
    url: `http://127.0.0.1:${server.address().port}`,
    failNextWrite: () => { failWrite = true; },
    async stop() {
      await new Promise((resolve) => server.close(resolve));
      await db.close();
    },
  };
}
