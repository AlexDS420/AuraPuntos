import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { fixtureKey, startLocalSupabase } from './support/local-supabase.mjs';
import { googleIdentities } from './support/google-identities.mjs';

const file = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const password = 'PruebaQA-2026!';
const hashPassword = (value) => {
  const salt = randomUUID().replaceAll('-', '');
  return `${salt}$${createHash('sha256').update(`${salt}:${value}`).digest('hex')}`;
};

async function startApp(dbUrl, options = {}) {
  const listener = createServer();
  await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
  const { port } = listener.address();
  await new Promise((resolve) => listener.close(resolve));
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['--import', new URL('./support/google-fixture.mjs', import.meta.url).href, file('../server.mjs')], {
    cwd: options.cwd ?? file('../'),
    env: {
      ...process.env,
      NODE_ENV: 'production', PORT: String(port), APP_URL: base, RENDER: '',
      SUPABASE_URL: dbUrl, SUPABASE_SECRET_KEY: dbUrl ? fixtureKey : '', SUPABASE_SERVICE_ROLE_KEY: '',
      OWNER_EMAIL: '', OWNER_PASSWORD: '',
      SUPERADMIN_EMAIL: 'admin-aura-qa@gmail.com',
      ...options.env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { logs = (logs + chunk).slice(-5000); });
  const stop = () => child.exitCode === null && child.signalCode === null
    ? new Promise((resolve) => { child.once('exit', resolve); child.kill(); }) : undefined;

  for (let i = 0; i < 100; i += 1) {
    try { if ((await fetch(`${base}/api/health`)).ok) return { base, stop }; } catch { /* Wait for startup. */ }
    if (child.exitCode !== null) break;
    await delay(100);
  }
  await stop();
  throw new Error(`El servidor de prueba no inició. ${logs}`);
}

test('PostgreSQL conserva negocios aislados y controla los cambios de plan, caja, Google y superadmin', async (t) => {
  const fixture = await startLocalSupabase();
  t.after(() => fixture.stop());
  let app = await startApp(fixture.url);
  t.after(() => app.stop());
  async function api(path, { method = 'GET', data, token, status = 200, csv = false } = {}) {
    const response = await fetch(app.base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: data ? JSON.stringify(data) : undefined,
    });
    const body = csv ? await response.text() : await response.json();
    assert.equal(response.status, status, `${method} ${path} → ${JSON.stringify(body).slice(0, 280)}`);
    return body;
  }
  const post = (path, data, token, status) => api(path, { method: 'POST', data, token, status });
  const lookup = (id, token, status) => api(`/api/state?businessId=${encodeURIComponent(id)}`, { token, status });
  const action = (id, token, data, status, eventId = randomUUID()) => post('/api/action', { businessId: id, action: data, eventId }, token, status);
  const signup = { businessName: 'Tienda Google', ownerName: 'Dueño QA', businessType: 'Tienda' };
  const ownerGoogle = 'qa-google-owner-credential';
  const customerGoogle = 'qa-google-customer-credential';
  const adminGoogle = 'qa-google-admin-credential';

  const owner = await post('/api/owner/google-register', signup, ownerGoogle, 201);
  const { businessId: id } = owner;
  assert.equal((await post('/api/owner/google-login', {}, ownerGoogle)).businessId, id);
  const savedIdentity = await fixture.db.query('select google_sub, auth_provider from public.aurapuntos_owners where business_id = $1', [id]);
  assert.deepEqual(savedIdentity.rows, [{ google_sub: googleIdentities.get(ownerGoogle).sub, auth_provider: 'google' }]);
  for (const token of [
    'qa-invalid-google-credential', 'qa-unconfirmed-google-credential',
    'qa-unverified-google-email-credential',
    'qa-password-auth-credential', 'qa-changed-metadata-credential',
  ]) {
    await post('/api/owner/google-login', {}, token, 401);
  }
  const other = await post('/api/owner/register', {
    ...signup, businessName: 'Segundo negocio', email: 'negocio-qa@example.test', password, confirmPassword: password,
  }, undefined, 201);
  await post('/api/owner/password', { currentPassword: 'incorrecta', newPassword: 'NuevaClaveQA-2026!' }, other.token, 401);
  const newOwnerPassword = 'NuevaClaveQA-2026!';
  await post('/api/owner/password', { currentPassword: password, newPassword: newOwnerPassword }, other.token);
  await post('/api/owner/login', { email: 'negocio-qa@example.test', password }, undefined, 401);
  const updatedOwnerLogin = await post('/api/owner/login', { email: 'negocio-qa@example.test', password: newOwnerPassword });
  assert.equal(updatedOwnerLogin.businessId, other.businessId);
  const plan = await api('/api/owner/plan', { token: owner.token });
  assert.equal(plan.plan, 'inicial');
  assert.equal(plan.limits.members, 50);
  await lookup(id, other.token, 403);
  await api('/api/state?businessId=invalid%2Ftenant', { status: 400 });
  await action('invalid/tenant', undefined, {
    type: 'registerMember', input: { name: 'No guardar', phone: '999000111', passwordHash: hashPassword(password) },
  }, 400);
  await api('/api/admin/dashboard', { token: owner.token, status: 401 });
  await post('/api/admin/login', {}, ownerGoogle, 403);
  await post('/api/customer/google-auth', { businessId: id }, customerGoogle, 403);
  const promo = { type: 'createPromo', input: { title: 'Promo QA', rewardName: 'Premio QA', totalQuota: 10 } };
  await action(id, owner.token, promo, 403);
  await api('/api/owner/export/customers.csv', { token: owner.token, status: 403 });
  const branch = { type: 'addBranch', input: { name: 'Sucursal QA', initialRegisterPasswordHash: hashPassword(password) } };
  await action(id, owner.token, branch, 403);

  fixture.failNextWrite();
  await action(id, owner.token, { type: 'updateConfig', partial: { name: 'Nombre no guardado' } }, 503);
  assert.equal((await lookup(id, owner.token)).state.config.name, signup.businessName);
  const registerId = owner.state.registers[0].id;
  await action(id, owner.token, { type: 'setRegisterPassword', registerId, passwordHash: hashPassword(password) });
  await action(id, owner.token, { type: 'openRegister', registerId, password });
  const customer = await action(id, undefined, {
    type: 'registerMember', input: { name: 'Cliente QA', phone: '999888777', passwordHash: hashPassword(password), whatsappOptIn: false },
  });
  const { memberId } = customer.payload;
  const purchase = { type: 'awardPoints', memberId, amount: 12.5, registerId };
  const saleId = randomUUID();
  await action(id, owner.token, purchase, 200, saleId);
  await action(id, owner.token, purchase, 200, saleId);
  const wallet = await post('/api/customer/login', { businessId: id, phone: '999888777', password });
  assert.equal(wallet.state.members.length, 1);
  assert.equal(wallet.state.members[0].passwordHash, undefined);
  assert.equal(wallet.state.transactions.filter(({ type }) => type === 'earn').length, 1);
  assert.equal(wallet.state.transactions.find(({ type }) => type === 'earn').amountSpent, 12.5);
  assert.equal((await lookup(id)).state.members.length, 0);
  await post('/api/customer/password', {
    businessId: other.businessId,
    currentPassword: password,
    newPasswordHash: hashPassword('ClienteNueva-2026!'),
  }, wallet.token, 403);
  await post('/api/customer/password', {
    businessId: id,
    currentPassword: 'incorrecta',
    newPasswordHash: hashPassword('ClienteNueva-2026!'),
  }, wallet.token, 401);
  const newCustomerPassword = 'ClienteNueva-2026!';
  await post('/api/customer/password', {
    businessId: id,
    currentPassword: password,
    newPasswordHash: hashPassword(newCustomerPassword),
  }, wallet.token);
  await post('/api/customer/login', { businessId: id, phone: '999888777', password }, undefined, 401);
  const updatedCustomerLogin = await post('/api/customer/login', { businessId: id, phone: '999888777', password: newCustomerPassword });
  assert.equal(updatedCustomerLogin.memberId, memberId);

  const upgrade = await post('/api/owner/plan-request', { plan: 'negocio' }, owner.token);
  const duplicateUpgrade = await post('/api/owner/plan-request', { plan: 'negocio' }, owner.token);
  assert.equal(upgrade.pendingRequest.id, duplicateUpgrade.pendingRequest.id);
  const admin = await post('/api/admin/login', {}, adminGoogle);
  const dashboard = await api('/api/admin/dashboard', { token: admin.token });
  assert.equal(dashboard.businesses.length, 2);
  assert.equal(dashboard.requests.find((item) => item.id === upgrade.pendingRequest.id)?.status, 'pending');
  const setPlan = (plan, expectedPlan, status) => api(`/api/admin/businesses/${id}/plan`, {
    method: 'PATCH', data: { plan, expectedPlan }, token: admin.token, status,
  });
  await setPlan('negocio', 'inicial');
  const afterApproval = await api('/api/admin/dashboard', { token: admin.token });
  assert.equal(afterApproval.requests.find((item) => item.id === upgrade.pendingRequest.id)?.status, 'approved');
  await setPlan('multisucursal', 'inicial', 409);
  assert.equal((await api('/api/owner/plan', { token: owner.token })).plan, 'negocio');
  assert.equal((await api('/api/owner/plan', { token: other.token })).plan, 'inicial');
  await post('/api/customer/google-auth', { businessId: id }, customerGoogle, 201);
  await setPlan('inicial', 'negocio');
  const existingGoogleCustomer = await post('/api/customer/google-auth', { businessId: id }, customerGoogle);
  assert.equal(existingGoogleCustomer.isNew, false);
  await post('/api/customer/google-auth', { businessId: id }, ownerGoogle, 403);
  await setPlan('negocio', 'inicial');
  await action(id, owner.token, promo);
  await action(id, owner.token, { type: 'createPromo', input: { title: 'Cupo libre QA', rewardName: 'Café', totalQuota: null } }, 403);
  const upgradeMulti = await post('/api/owner/plan-request', { plan: 'multisucursal' }, owner.token);
  await api(`/api/admin/requests/${upgradeMulti.pendingRequest.id}`, {
    method: 'PATCH', data: { decision: 'reject' }, token: admin.token,
  });
  const afterRejection = await api('/api/admin/dashboard', { token: admin.token });
  assert.equal(afterRejection.requests.find((item) => item.id === upgradeMulti.pendingRequest.id)?.status, 'rejected');
  await post('/api/owner/plan-request', { plan: 'multisucursal' }, owner.token);
  await setPlan('multisucursal', 'negocio');
  await action(id, owner.token, { type: 'createPromo', input: { title: 'Cupo libre QA', rewardName: 'Café', totalQuota: null } });
  await action(id, owner.token, branch);
  assert.match(await api('/api/owner/export/customers.csv', { token: owner.token, csv: true }), /Cliente QA/);
  assert.match(await api('/api/owner/export/branch-metrics.csv', { token: owner.token, csv: true }), /Sucursal QA/);
  assert.equal((await api('/api/owner/branch-metrics', { token: owner.token })).ok, true);

  await app.stop();
  app = await startApp(fixture.url);
  const afterRestart = await post('/api/owner/google-login', {}, ownerGoogle);
  assert.equal(afterRestart.state.config.plan, 'multisucursal');
  assert.equal(afterRestart.state.branches.length, 2);
  assert.equal(afterRestart.state.promotions.length, 2);
  assert.equal(afterRestart.state.promotions.find(({ title }) => title === 'Cupo libre QA').totalQuota, null);
  assert.equal(afterRestart.state.members.length, 2);
  assert.equal((await lookup(other.businessId)).state.promotions.length, 0);
  const persisted = await fixture.db.query('select count(*)::int as changes from public.aurapuntos_plan_history where business_id = $1', [id]);
  assert.equal(persisted.rows[0].changes, 4);
});

test('Google devuelve indisponibilidad cuando Supabase Auth no está configurado', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'aurapuntos-auth-disabled-'));
  let app;
  t.after(async () => {
    await app?.stop();
    await rm(cwd, { recursive: true, force: true });
  });
  app = await startApp('', { cwd, env: { NODE_ENV: 'development' } });
  const response = await fetch(`${app.base}/api/owner/google-login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer qa-google-owner-credential' }, body: '{}',
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).ok, false);
});

test('La configuración pública de Auth solo expone claves publicables y evita filtrar secretos', async (t) => {
  const apps = [];
  t.after(async () => Promise.all(apps.map((app) => app.stop())));
  const publicApp = await startApp('', { env: {
    NODE_ENV: 'development', SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key', SUPABASE_ANON_KEY: '',
    SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '',
  } });
  apps.push(publicApp);
  const publicResponse = await fetch(`${publicApp.base}/api/auth/config`);
  assert.equal(publicResponse.status, 200);
  assert.equal(publicResponse.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await publicResponse.json(), {
    url: 'https://project.supabase.co', publishableKey: 'sb_publishable_test_key', googleEnabled: false,
  });

  const enabledApp = await startApp('', { env: {
    NODE_ENV: 'development', SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key', SUPABASE_ANON_KEY: '',
    SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '', SUPABASE_GOOGLE_AUTH_ENABLED: 'true',
  } });
  apps.push(enabledApp);
  assert.equal((await (await fetch(`${enabledApp.base}/api/auth/config`)).json()).googleEnabled, true);

  const unsafeApp = await startApp('', { env: {
    NODE_ENV: 'development', SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_secret_never_expose', SUPABASE_ANON_KEY: '',
    SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '',
  } });
  apps.push(unsafeApp);
  const unsafeResponse = await fetch(`${unsafeApp.base}/api/auth/config`);
  assert.equal(unsafeResponse.status, 503);
  assert.deepEqual(await unsafeResponse.json(), { error: 'Supabase Auth no está configurado.' });
});
