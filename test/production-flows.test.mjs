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

  const inquiry = {
    name: 'Cliente QA', businessName: 'Café QA', email: 'CLIENTE@example.test', phone: '+51 998 123 456',
    businessType: 'Café', planId: 'negocio', notes: 'Rubro de negocio · Café\nFacturación anual',
  };
  await post('/api/landing/inquiry', { ...inquiry, phone: 'incorrecto' }, undefined, 400);
  const { inquiryId } = await post('/api/landing/inquiry', inquiry, undefined, 201);
  const savedInquiry = await fixture.db.query(
    'select id, business_name, contact_name, plan_id, email, phone, message, created_at from public.aurapuntos_landing_inquiries',
  );
  const inquiryCreatedAt = savedInquiry.rows[0].created_at;
  assert.ok(Number.isFinite(Date.parse(inquiryCreatedAt)));
  assert.deepEqual(savedInquiry.rows, [{
    id: inquiryId, business_name: inquiry.businessName, contact_name: inquiry.name, created_at: inquiryCreatedAt,
    plan_id: inquiry.planId, email: inquiry.email.toLowerCase(), phone: inquiry.phone, message: inquiry.notes,
  }]);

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
  const initialOwner = await fixture.db.query(
    `select t.business_name, t.business_type, t.plan, o.owner_name, o.email,
      (o.password_hash is not null and o.password_hash <> $2) as password_protected
     from public.aurapuntos_tenants t join public.aurapuntos_owners o using (business_id)
     where t.business_id = $1`, [other.businessId, password],
  );
  assert.deepEqual(initialOwner.rows, [{
    business_name: 'Segundo negocio', business_type: signup.businessType, plan: 'inicial',
    owner_name: signup.ownerName, email: 'negocio-qa@example.test', password_protected: true,
  }]);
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
  await api('/api/admin/dashboard', { status: 401 });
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
  await action(id, owner.token, { ...purchase, amount: 12.555 }, 400);
  const saleId = randomUUID();
  await action(id, owner.token, purchase, 200, saleId);
  await action(id, owner.token, purchase, 200, saleId);
  const wallet = await post('/api/customer/login', { businessId: id, phone: '999888777', password });
  assert.equal(wallet.state.members.length, 1);
  assert.equal(wallet.state.members[0].passwordHash, undefined);
  assert.equal(wallet.state.transactions.filter(({ type }) => type === 'earn').length, 1);
  assert.equal(wallet.state.transactions.find(({ type }) => type === 'earn').amountSpent, 12.5);
  assert.equal((await lookup(id)).state.members.length, 0);
  const reward = wallet.state.rewards[0];
  const additional = reward.pointsCost - wallet.state.members[0].points;
  assert.ok(additional > 0);
  await action(id, owner.token, { type: 'adjustPoints', memberId, delta: additional, reason: 'Cortesía QA' });
  const request = await action(id, wallet.token, { type: 'requestReward', memberId, rewardId: reward.id });
  const approval = { type: 'resolveRedemption', requestId: request.payload.requestId, decision: 'approved' };
  await action(id, owner.token, { ...approval, decision: 'invalid' }, 400);
  await action(id, owner.token, { type: 'adjustPoints', memberId, delta: -1, reason: 'Ajuste QA' }, 400);
  const approvalId = randomUUID();
  await action(id, owner.token, approval, 200, approvalId);
  const retry = await action(id, owner.token, approval, 200, approvalId);
  assert.equal(retry.duplicate, true);
  assert.equal(retry.state.members[0].points, 0);
  assert.equal(retry.state.transactions.filter(({ type }) => type === 'redeem').length, 1);
  const redemption = retry.state.transactions.find(({ type }) => type === 'redeem');
  const reverse = { type: 'reverseTransaction', transactionId: redemption.id };
  await action(id, owner.token, reverse);
  await action(id, owner.token, reverse, 400);
  assert.equal((await lookup(id, wallet.token)).state.members[0].points, reward.pointsCost);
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
  assert.deepEqual(dashboard.inquiries, [{
    id: inquiryId, plan: inquiry.planId, businessName: inquiry.businessName, contactName: inquiry.name,
    email: inquiry.email.toLowerCase(), phone: inquiry.phone, message: inquiry.notes,
    createdAt: new Date(inquiryCreatedAt).toISOString(),
  }]);
  await api('/api/admin/dashboard', { token: updatedCustomerLogin.token, status: 401 });
  assert.equal(dashboard.businesses.length, 2);
  assert.equal(dashboard.requests.find((item) => item.id === upgrade.pendingRequest.id)?.status, 'pending');
  const readTenant = async () => (await fixture.db.query(
    'select plan, version, state, plan_expires_at, plan_duration_months from public.aurapuntos_tenants where business_id = $1', [id],
  )).rows[0];
  const changes = [];
  const setPlan = async (plan, expectedPlan, status = 200) => {
    const before = await readTenant();
    await api(`/api/admin/businesses/${id}/plan`, {
      method: 'PATCH', data: {
        plan, expectedPlan, durationMonths: plan === 'inicial' ? null : 3,
        expectedExpiresAt: before.plan_expires_at,
      }, token: admin.token, status,
    });
    const saved = await readTenant();
    if (status !== 200) {
      assert.deepEqual(saved, before);
      return;
    }
    assert.equal(before.plan, expectedPlan);
    assert.equal(saved.plan, plan);
    assert.equal(saved.version, before.version + 1);
    assert.deepEqual(saved.state, { ...before.state, config: { ...before.state.config, plan } });
    changes.push({ previous_plan: expectedPlan, new_plan: plan });
    const current = await api('/api/admin/dashboard', { token: admin.token });
    assert.equal(current.businesses.find((item) => item.businessId === id).plan, plan);
    assert.equal(current.businesses.find((item) => item.businessId === other.businessId).plan, 'inicial');
    const details = await api('/api/owner/plan', { token: owner.token });
    assert.equal(details.plan, plan);
    assert.equal(details.planDurationMonths, plan === 'inicial' ? null : 3);
    assert.equal(details.planExpiresAt, current.businesses.find((item) => item.businessId === id).planExpiresAt);
    if (plan !== 'inicial') assert.ok(Date.parse(details.planExpiresAt) > Date.now());
    else assert.equal(details.planExpiresAt, null);
    assert.equal(details.features.promotions, plan !== 'inicial');
    assert.equal(details.limits.registers, plan === 'multisucursal' ? null : 1);
    for (const token of [owner.token, updatedCustomerLogin.token]) {
      const snapshot = await lookup(id, token);
      assert.equal(snapshot.version, saved.version);
      assert.equal(snapshot.state.config.plan, plan);
    }
  };
  await api(`/api/admin/businesses/${id}/plan`, {
    method: 'PATCH', data: { plan: 'negocio', expectedPlan: 'inicial' }, token: owner.token, status: 401,
  });
  await setPlan('negocio', 'inicial');
  // Stale renewal must not silently extend a term twice.
  await api(`/api/admin/businesses/${id}/plan`, {
    method: 'PATCH', data: { plan: 'negocio', expectedPlan: 'negocio', durationMonths: 3, expectedExpiresAt: null },
    token: admin.token, status: 409,
  });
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
  const addStaff = { type: 'addStaff', input: { name: 'Cajero QA', role: 'Cajero', pin: '7643' } };
  await action(id, owner.token, addStaff);
  assert.match(await api('/api/owner/export/customers.csv', { token: owner.token, csv: true }), /Cliente QA/);
  assert.match(await api('/api/owner/export/branch-metrics.csv', { token: owner.token, csv: true }), /Sucursal QA/);
  assert.equal((await api('/api/owner/branch-metrics', { token: owner.token })).ok, true);

  const multi = (await lookup(id, owner.token)).state;
  const secondary = multi.registers.find((item) => item.id !== registerId);
  await action(id, owner.token, { type: 'openRegister', registerId: secondary.id, password });
  const unlimited = multi.promotions.find((item) => item.totalQuota === null);
  const reserve = { type: 'reservePromotion', promoId: unlimited.id, input: { memberId } };
  await setPlan('negocio', 'multisucursal');
  const reduced = (await lookup(id, owner.token)).state;
  assert.equal(reduced.staffMembers.length, 0);
  await action(id, owner.token, addStaff, 403);
  assert.deepEqual(reduced.registers.map((item) => item.id), [registerId]);
  assert.equal(reduced.activeRegisterId, registerId);
  const implicitSale = await action(id, owner.token, { type: 'awardPoints', memberId, amount: 13 });
  assert.equal(implicitSale.state.transactions[0].registerId, registerId);
  await action(id, owner.token, { type: 'reverseTransaction', transactionId: implicitSale.state.transactions[0].id });
  assert.deepEqual(reduced.promotions.filter((item) => item.active).map((item) => item.title), ['Promo QA']);
  await action(id, updatedCustomerLogin.token, reserve, 403);
  await action(id, owner.token, { type: 'togglePromoActive', promoId: unlimited.id, active: true }, 403);
  await action(id, owner.token, { ...purchase, registerId: secondary.id }, 403);
  await action(id, owner.token, { type: 'toggleRegisterMode', registerId: secondary.id }, 403);
  await action(id, owner.token, { type: 'setRegisterPassword', registerId: secondary.id, passwordHash: hashPassword(password) }, 403);
  await api('/api/owner/branch-metrics', { token: owner.token, status: 403 });
  await setPlan('multisucursal', 'negocio');
  await action(id, updatedCustomerLogin.token, reserve);
  await setPlan('inicial', 'multisucursal');
  assert.equal((await lookup(id, owner.token)).state.promotions.length, 0);
  await action(id, owner.token, promo, 403);
  await action(id, owner.token, { type: 'closeRegister', registerId });
  assert.equal((await lookup(id, owner.token)).state.activeRegisterId, undefined);
  await action(id, owner.token, purchase, 400);
  await action(id, owner.token, { type: 'awardPoints', memberId, amount: 12 }, 400);
  await setPlan('multisucursal', 'inicial');

  // Identical contact details are allowed across businesses, never a shared balance.
  const profile = { name: 'Perfil Uno', email: 'shared@example.test', phone: '999888777',
    birthday: '1995-09-05', whatsappOptIn: true };
  await action(id, updatedCustomerLogin.token, { type: 'updateMember', source: 'customer', memberId, updates: profile });
  const ownerProfile = { ownerName: 'Perfil Dueño', ownerRole: 'Gerente', shortDescription: 'Tienda de prueba' };
  await action(id, owner.token, { type: 'updateConfig', partial: ownerProfile });
  const second = await action(other.businessId, undefined, {
    type: 'registerMember', input: { ...profile, whatsappOptIn: false, name: 'Perfil Dos', passwordHash: hashPassword(password) },
  });
  assert.notEqual(second.payload.memberId, memberId);
  const otherWallet = await post('/api/customer/login', { businessId: other.businessId, phone: profile.phone, password });
  assert.equal(otherWallet.memberId, second.payload.memberId);
  await lookup(other.businessId, owner.token, 403);
  await lookup(id, otherWallet.token, 403);
  await action(other.businessId, owner.token, purchase, 403);
  const otherRegister = other.state.registers[0].id;
  await action(other.businessId, other.token, { type: 'setRegisterPassword', registerId: otherRegister, passwordHash: hashPassword(password) });
  await action(other.businessId, other.token, { type: 'openRegister', registerId: otherRegister, password });
  await action(other.businessId, other.token, {
    type: 'awardPoints', memberId: otherWallet.memberId, amount: 39, registerId: otherRegister,
  }, 200, saleId);
  const memberships = await post('/api/customer/memberships', {
    businessId: id, memberId, cardCode: wallet.state.members[0].code,
  }, updatedCustomerLogin.token);
  assert.deepEqual(memberships.memberships.map(m => m.businessId), [id]);
  const contacts = await fixture.db.query(
    'select business_id from public.aurapuntos_memberships_index where email = $1 and phone = $2',
    [profile.email, profile.phone],
  );
  assert.deepEqual(contacts.rows.map(row => row.business_id).sort(), [id, other.businessId].sort());
  const savedOwner = await fixture.db.query(
    'select owner_name, owner_role from public.aurapuntos_owners where business_id = $1', [id],
  );
  assert.deepEqual(savedOwner.rows, [{ owner_name: ownerProfile.ownerName, owner_role: ownerProfile.ownerRole }]);
  const { state: stored } = await readTenant();
  const card = stored.members.find((item) => item.id === memberId);
  assert.equal(card.points, reward.pointsCost);
  const index = await fixture.db.query(
    'select card_code, phone from public.aurapuntos_memberships_index where business_id = $1 and member_id = $2',
    [id, memberId],
  );
  assert.deepEqual(index.rows, [{ card_code: card.code, phone: card.phone }]);
  assert.ok(stored.rewards.find((item) => item.id === reward.id));
  assert.equal(stored.redemptions.find((item) => item.id === approval.requestId).status, 'approved');
  assert.equal(stored.transactions.find((item) => item.reversesId === redemption.id).type, 'reversal');
  const sales = stored.transactions.filter((item) => item.type === 'earn' && !item.reversedById);
  assert.equal(sales.length, 1);
  assert.equal(sales[0].amountSpent, 12.5);
  assert.equal(sales[0].registerId, registerId);
  assert.equal(sales[0].branchId, owner.state.registers[0].branchId);

  await app.stop();
  app = await startApp(fixture.url);
  const afterRestart = await post('/api/owner/google-login', {}, ownerGoogle);
  assert.equal((await action(id, afterRestart.token, purchase, 200, saleId)).duplicate, true);
  assert.equal((await action(id, afterRestart.token, approval, 200, approvalId)).duplicate, true);
  assert.deepEqual((await readTenant()).state, stored);
  assert.equal(afterRestart.state.config.plan, 'multisucursal');
  assert.equal(afterRestart.state.branches.length, 2);
  assert.ok(afterRestart.state.staffMembers.some((item) => item.name === addStaff.input.name));
  assert.deepEqual(afterRestart.state.registers.map(({ isOpen }) => isOpen), [false, true]);
  assert.equal(afterRestart.state.promoReservations[0].promoId, unlimited.id);
  assert.deepEqual(afterRestart.state.transactions, stored.transactions);
  assert.equal(afterRestart.state.promotions.length, 2);
  assert.equal(afterRestart.state.promotions.find(({ title }) => title === 'Cupo libre QA').totalQuota, null);
  const loginResponse = await fetch(app.base + '/api/customer/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ businessId: id, phone: profile.phone, password: newCustomerPassword }),
  });
  const cookie = loginResponse.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  const loginData = await loginResponse.json();
  async function resume(businessId, cardCode) {
    const response = await fetch(app.base + '/api/session/resume', {
      method: 'POST',
      headers: { cookie: cookie.split(';')[0], 'Content-Type': 'application/json', 'x-aura-session': 'restore' },
      body: JSON.stringify({ businessId, role: 'customer', cardCode }),
    });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return response.json();
  }
  assert.equal((await resume(id, card.code)).token, loginData.token);
  assert.deepEqual(await resume(other.businessId, card.code), { token: null });
  assert.deepEqual(await resume(id, 'BAD-CARD'), { token: null });
  await post('/api/owner/logout', {}, loginData.token);
  assert.deepEqual(await resume(id, card.code), { token: null });
  const secondAfterRestart = await post('/api/owner/login', { email: 'negocio-qa@example.test', password: newOwnerPassword });
  assert.deepEqual(secondAfterRestart.state.members.map(m => m.name), ['Perfil Dos']);
  assert.deepEqual(secondAfterRestart.state.transactions.filter(tx => tx.type === 'earn').map(tx => tx.amountSpent), [39]);
  assert.equal(secondAfterRestart.state.redemptions.length, 0);
  assert.equal(secondAfterRestart.state.config.ownerName, signup.ownerName);
  for (const [key, value] of Object.entries(profile)) {
    assert.equal(afterRestart.state.members.find(m => m.id === memberId)[key], value);
  }
  for (const [key, value] of Object.entries(ownerProfile)) assert.equal(afterRestart.state.config[key], value);
  assert.equal(afterRestart.state.members.length, 2);
  assert.equal(afterRestart.state.members.find((m) => m.id === memberId).points, reward.pointsCost);
  assert.ok(afterRestart.state.transactions.find((tx) => tx.id === redemption.id).reversedById);
  assert.equal((await lookup(other.businessId)).state.promotions.length, 0);
  const persisted = await fixture.db.query(
    'select previous_plan, new_plan from public.aurapuntos_plan_history where business_id = $1 order by created_at', [id],
  );
  assert.deepEqual(persisted.rows, changes);
  assert.equal(new Set(changes.map((change) => JSON.stringify(change))).size, 6);

  const freshAdmin = await post('/api/admin/login', {}, adminGoogle);
  const beforeRenewal = await readTenant();
  const renew = (durationMonths, status) => api(`/api/admin/businesses/${id}/plan`, {
    method: 'PATCH', token: freshAdmin.token, status,
    data: { plan: 'multisucursal', expectedPlan: 'multisucursal', durationMonths,
      expectedExpiresAt: beforeRenewal.plan_expires_at },
  });
  for (const invalid of [0, 13, 1.5, '2', null]) await renew(invalid, 400);
  await renew(12, 200);
  await renew(12, 409);
  const renewed = await readTenant();
  assert.equal(renewed.plan_duration_months, 12);
  const { rows: [term] } = await fixture.db.query(
    "select plan_expires_at = $2::timestamptz + interval '1 year' as extended from public.aurapuntos_tenants where business_id = $1",
    [id, beforeRenewal.plan_expires_at],
  );
  assert.ok(term.extended);
  await fixture.db.query("update public.aurapuntos_tenants set plan_expires_at = now() - interval '1 second' where business_id = $1", [id]);
  assert.equal((await api(`/api/plan?businessId=${id}`)).plan, 'inicial');
  const expired = await readTenant();
  assert.equal(expired.plan_expires_at, null);
  assert.equal(expired.plan_duration_months, null);
  assert.deepEqual(expired.state, { ...renewed.state, config: { ...renewed.state.config, plan: 'inicial' } });
  const audit = await api('/api/admin/dashboard', { token: freshAdmin.token });
  assert.equal(audit.history[0].newPlan, 'inicial');
  assert.equal(audit.history[1].planDurationMonths, 12);
  assert.equal(audit.history.length, changes.length + 2);

  // A server-calculated rate persists in the private tenant JSON and drives sales.
  // Apply the same investment cost to every option in its level.
  const costs = Object.fromEntries(other.state.rewards.map(r => [r.id, [4, 6, 8, 10][r.minimumLevel - 1]]));
  const profitability = { ticket: 50, variableCost: 30, marginPercent: 10, costs };
  const rule = { type: 'updateConfig', partial: { profitability, spendPerPoint: 1, doublePointsActive: true } };
  const currentWallet = await post('/api/customer/login', { businessId: other.businessId, phone: profile.phone, password });
  await action(other.businessId, currentWallet.token, rule, 401);
  await action(other.businessId, secondAfterRestart.token, rule);
  const { rows: [saved] } = await fixture.db.query(
    "select state -> 'config' as config from public.aurapuntos_tenants where business_id=$1", [other.businessId],
  );
  assert.deepEqual(saved.config.profitability, profitability);
  assert.equal(saved.config.spendPerPoint, 8);
  assert.equal(saved.config.rewardReservePercent, 4);
  assert.equal((await readTenant()).state.config.profitability, undefined);
  for (const token of [undefined, currentWallet.token]) {
    assert.equal((await lookup(other.businessId, token)).state.config.profitability, undefined);
  }
  const sale = { type: 'awardPoints', memberId: otherWallet.memberId, registerId: otherRegister, amount: 50 };
  await action(other.businessId, secondAfterRestart.token, { ...sale, amount: 7.99 }, 400);
  assert.equal((await action(other.businessId, secondAfterRestart.token, sale)).payload.pointsEarned, 12);

  await t.test('Solo el dueño configura puntos y XP por bloque y Caja recupera la regla tras reiniciar', async () => {
    const businessId = other.businessId;
    const rates = { spendPerPoint: 10.5, pointsPerBlock: 3, xpPerBlock: 7, doublePointsActive: true };
    const update = { type: 'updateConfig', partial: rates };
    await action(businessId, undefined, update, 401);
    await action(businessId, currentWallet.token, update, 401);
    await action(businessId, afterRestart.token, update, 403);
    await action(businessId, secondAfterRestart.token, update);
    for (const field of ['pointsPerBlock', 'xpPerBlock']) {
      for (const value of [0, 1.5, '3', 10001, null]) {
        await action(businessId, secondAfterRestart.token, {
          type: 'updateConfig', partial: { spendPerPoint: 99, [field]: value },
        }, 400);
      }
    }
    await app.stop();
    app = await startApp(fixture.url);
    const wallet = (await lookup(businessId, currentWallet.token)).state;
    for (const [field, value] of Object.entries(rates)) assert.equal(wallet.config[field], value);
    assert.equal(wallet.config.profitability, undefined);
    assert.deepEqual((await readTenant()).state.config, expired.state.config);

    // Two complete blocks. The promotion doubles only the three points per block.
    const receipt = await action(businessId, secondAfterRestart.token, { ...sale, amount: 31.49 });
    assert.equal(receipt.payload.pointsEarned, 12);
    const { rows: [{ state }] } = await fixture.db.query(
      'select state from public.aurapuntos_tenants where business_id = $1', [businessId],
    );
    for (const [field, value] of Object.entries(rates)) assert.equal(state.config[field], value);
    const customer = (await lookup(businessId, currentWallet.token)).state;
    for (const view of [state, customer]) {
      const tx = view.transactions.find(entry => entry.amountSpent === 31.49);
      assert.equal(tx.memberId, otherWallet.memberId);
      assert.equal(tx.pointsDelta, 12);
      assert.equal(tx.xpDelta, 14);
      assert.equal(view.members[0].points, wallet.members[0].points + 12);
    }
  });
});

test('Dos instancias solo aceptan una elección y una entrega por cliente y nivel', async t => {
  const fixture = await startLocalSupabase();
  t.after(() => fixture.stop());
  const first = await startApp(fixture.url);
  t.after(() => first.stop());
  const second = await startApp(fixture.url);
  t.after(() => second.stop());

  async function post(server, path, data, token) {
    const response = await fetch(server.base + '/api/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(data),
    });
    return { status: response.status, body: await response.json() };
  }
  const { status, body: owner } = await post(first, 'owner/register', {
    businessName: 'Café Niveles', ownerName: 'Dueña QA', businessType: 'Café',
    email: 'niveles@example.test', password, confirmPassword: password,
  });
  assert.equal(status, 201);
  const { businessId } = owner;
  const act = (server, token, action, eventId = randomUUID()) =>
    post(server, 'action', { businessId, action, eventId }, token);
  const registration = await act(first, undefined, {
    type: 'registerMember', input: { name: 'Cliente QA', phone: '999111222', passwordHash: hashPassword(password) },
  });
  assert.equal(registration.status, 200);
  const { memberId, token } = registration.body.payload;
  const otherLogin = await post(second, 'customer/login', { businessId, phone: '999111222', password });
  assert.equal(otherLogin.status, 200);
  assert.notEqual(otherLogin.body.token, token);
  const options = registration.body.state.rewards.filter(r => r.minimumLevel === 1 && r.active);
  assert.equal(options.length, 3);
  // Leave enough points for all three to ensure the balance cannot mask a second claim.
  const credit = await act(first, owner.token, {
    type: 'adjustPoints', memberId, delta: options.reduce((sum, r) => sum + r.pointsCost, 0), reason: 'Saldo QA',
  });
  assert.equal(credit.status, 200);
  const balance = credit.body.state.members[0].points;
  function winner(results) {
    assert.equal(results.filter(r => r.status === 200).length, 1);
    // Stale version at commit, or business rule if the second instance read after commit.
    assert.ok(results.some(r => [400, 409].includes(r.status)));
    return results.find(r => r.status === 200).body;
  }
  const choose = (server, reward) => act(server, server === first ? token : otherLogin.body.token, { type: 'requestReward', memberId, rewardId: reward.id });
  const choice = winner(await Promise.all([choose(first, options[0]), choose(second, options[1])]));
  assert.equal((await choose(first, options[2])).status, 400);
  const approve = { type: 'resolveRedemption', requestId: choice.payload.requestId, decision: 'approved' };
  winner(await Promise.all([act(first, owner.token, approve), act(second, owner.token, approve)]));
  for (const option of options) assert.equal((await choose(second, option)).status, 400);

  const { rows: [{ state }] } = await fixture.db.query(
    'select state from public.aurapuntos_tenants where business_id = $1', [businessId],
  );
  assert.equal(state.redemptions.length, 1);
  const [claim] = state.redemptions;
  assert.equal(claim.id, choice.payload.requestId);
  assert.equal(claim.minimumLevel, 1);
  assert.equal(claim.status, 'approved');
  assert.equal(state.members[0].points, balance - claim.pointsCost);
  assert.deepEqual(state.transactions.filter(tx => tx.type === 'redeem').map(tx => tx.pointsDelta), [-claim.pointsCost]);

  await t.test('Solo el nivel vigente admite solicitudes y Caja conserva las elecciones previas al ascenso', async () => {
    const registerId = owner.state.registers[0].id;
    const cashier = action => act(first, owner.token, { ...action, registerId });
    assert.equal((await cashier({ type: 'setRegisterPassword', passwordHash: hashPassword(password) })).status, 200);
    assert.equal((await cashier({ type: 'openRegister', password })).status, 200);
    const purchase = xp => cashier({ type: 'awardPoints', memberId, amount: xp * state.config.spendPerPoint });
    const rewards = level => state.rewards.filter(r => r.minimumLevel === level);

    // The existing manual credit counts towards the balance only. Jump from level 1 to 3.
    const jump = await purchase(125);
    assert.equal(jump.status, 200);
    const refreshed = await post(second, 'customer/login', { businessId, phone: '999111222', password });
    const receipt = refreshed.body.state.transactions.find(tx => tx.type === 'earn');
    assert.equal(receipt.xpDelta, 125);
    assert.deepEqual(receipt.levelUps, [2, 3]);
    assert.equal(rewards(2).length, 3);
    for (const expired of rewards(2)) {
      const denied = await choose(second, expired);
      assert.equal(denied.status, 400);
      assert.match(denied.body.error, /venci/i);
    }
    assert.equal((await choose(second, rewards(4)[0])).status, 400);
    const pending = await choose(second, rewards(3)[0]);
    assert.equal(pending.status, 200);
    assert.equal((await purchase(100)).status, 200);
    const delivery = await act(first, owner.token, {
      type: 'resolveRedemption', requestId: pending.body.payload.requestId, decision: 'approved',
    });
    assert.equal(delivery.status, 200);
    assert.equal((await choose(second, rewards(4)[0])).status, 200);
    assert.equal((await choose(first, rewards(4)[1])).status, 400);

    const { rows: [{ state: stored }] } = await fixture.db.query(
      'select state from public.aurapuntos_tenants where business_id = $1', [businessId],
    );
    assert.deepEqual(stored.transactions.filter(tx => tx.type === 'earn').map(tx => [tx.xpDelta, tx.levelUps]),
      [[100, [4]], [125, [2, 3]]]);
    assert.deepEqual(stored.redemptions.map(r => [r.minimumLevel, r.status]),
      [[4, 'pending'], [3, 'approved'], [1, 'approved']]);
    assert.equal(stored.members[0].points, state.members[0].points + 225 - rewards(3)[0].pointsCost);
  });
});

test('sin Supabase local se oculta Google y el registro por celular es idempotente', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'aurapuntos-auth-disabled-'));
  let app;
  t.after(async () => {
    await app?.stop();
    await rm(cwd, { recursive: true, force: true });
  });
  app = await startApp('', { cwd, env: {
    NODE_ENV: 'development', SUPABASE_PUBLISHABLE_KEY: '', SUPABASE_ANON_KEY: '',
  } });
  const config = await fetch(`${app.base}/api/auth/config`);
  assert.equal(config.status, 200);
  assert.equal(config.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await config.json(), { googleEnabled: false });
  const response = await fetch(`${app.base}/api/owner/google-login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer qa-google-owner-credential' }, body: '{}',
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).ok, false);
  const post = async (path, body, expectedStatus) => {
    const result = await fetch(app.base + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal(result.status, expectedStatus);
    return result.json();
  };
  const { businessId } = await post('/api/owner/register', {
    businessName: 'Tienda Local QA', ownerName: 'Dueño QA', businessType: 'Tienda',
    email: 'local-qa@example.test', password, confirmPassword: password,
  }, 201);
  const input = { name: 'Cliente QA', phone: '999888777', passwordHash: hashPassword(password), whatsappOptIn: false };
  const body = { businessId, eventId: randomUUID(), action: { type: 'registerMember', input } };
  const first = await post('/api/action', body, 200);
  const retry = await post('/api/action', body, 200);
  assert.equal(retry.duplicate, true);
  assert.equal(retry.payload.memberId, first.payload.memberId);
  assert.ok(retry.payload.token);
  assert.equal(retry.state.transactions.filter(({ type }) => type === 'welcome').length, 1);
});

test('La configuración pública de Auth solo expone claves publicables y evita filtrar secretos', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'aurapuntos-auth-config-'));
  const apps = [];
  t.after(async () => {
    await Promise.all(apps.map((app) => app.stop()));
    await rm(cwd, { recursive: true, force: true });
  });
  const publicApp = await startApp('', { cwd, env: {
    NODE_ENV: 'development', SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key', SUPABASE_ANON_KEY: '', SUPABASE_GOOGLE_AUTH_ENABLED: 'false',
    SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '',
  } });
  apps.push(publicApp);
  const publicResponse = await fetch(`${publicApp.base}/api/auth/config`);
  assert.equal(publicResponse.status, 200);
  assert.equal(publicResponse.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await publicResponse.json(), {
    url: 'https://project.supabase.co', publishableKey: 'sb_publishable_test_key', googleEnabled: false,
  });

  const enabledApp = await startApp('', { cwd, env: {
    NODE_ENV: 'development', SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key', SUPABASE_ANON_KEY: '',
    SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '', SUPABASE_GOOGLE_AUTH_ENABLED: 'true',
  } });
  apps.push(enabledApp);
  assert.equal((await (await fetch(`${enabledApp.base}/api/auth/config`)).json()).googleEnabled, true);

  const unsafeApp = await startApp('', { cwd, env: {
    NODE_ENV: 'development', SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_secret_never_expose', SUPABASE_ANON_KEY: '',
    SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '',
  } });
  apps.push(unsafeApp);
  const unsafeResponse = await fetch(`${unsafeApp.base}/api/auth/config`);
  assert.equal(unsafeResponse.status, 503);
  assert.deepEqual(await unsafeResponse.json(), { error: 'Supabase Auth no está configurado.' });
});

test('Las sesiones sobreviven reinicios y respetan rol, caducidad y cierre en todas las instancias', async t => {
  const fixture = await startLocalSupabase();
  t.after(() => fixture.stop());
  let app = await startApp(fixture.url);
  t.after(() => app.stop());
  async function post(path, body, headers = {}, expected = 200, server = app) {
    const response = await fetch(server.base + '/api/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
    });
    assert.equal(response.status, expected, path);
    const cookie = response.headers.get('set-cookie');
    if (cookie) {
      assert.match(cookie, /HttpOnly/);
      assert.match(cookie, /SameSite=Strict/);
    }
    return { cookie: cookie?.split(';')[0], data: await response.json() };
  }
  const bearer = token => ({ Authorization: 'Bearer ' + token });
  const owner = await post('owner/register', {
    businessName: 'Café Persistente', ownerName: 'Dueña QA', businessType: 'Café',
    email: 'reinicio@example.test', password, confirmPassword: password,
  }, {}, 201);
  const { businessId } = owner.data;
  const registration = await post('action', { businessId, eventId: randomUUID(), action: {
    type: 'registerMember', input: { name: 'Cliente Persistente', phone: '999111222', passwordHash: hashPassword(password) },
  } });
  const customer = { cookie: registration.cookie, data: registration.data.payload };
  const admin = await post('admin/login', {}, bearer('qa-google-admin-credential'));
  const roles = { owner, customer, admin };
  const resume = async (role, server = app, cookie = roles[role].cookie) => (await post(
    role === 'admin' ? 'session/admin' : 'session/resume',
    { role, businessId, cardCode: customer.data.cardCode },
    { cookie, 'x-aura-session': 'restore' }, 200, server,
  )).data;
  const { rows } = await fixture.db.query('select * from public.aurapuntos_sessions');
  assert.equal(rows.length, 3);
  for (const row of rows) {
    const { token } = roles[row.kind].data;
    assert.equal(row.token_hash, createHash('sha256').update(token).digest('hex'));
    assert.ok(!JSON.stringify(rows).includes(token));
    assert.equal(+new Date(row.expires_at) - +new Date(row.created_at), (row.kind === 'admin' ? 2 : 12) * 3600000);
  }
  await app.stop();
  app = await startApp(fixture.url);
  const parallel = await startApp(fixture.url);
  t.after(() => parallel.stop());
  for (const role of Object.keys(roles)) {
    const session = await resume(role);
    assert.equal(session.token, roles[role].data.token);
    if (role !== 'admin') assert.equal(session.state.config.businessId, businessId);
    assert.equal((await resume(role, parallel)).token, session.token);
  }
  assert.equal((await resume('owner', app, 'ap_owner_' + businessId + '=' + customer.data.token)).token, null);
  assert.equal((await resume('admin', app, 'ap_admin=' + owner.data.token)).token, null);
  await fixture.db.exec("reset role; update public.aurapuntos_sessions set expires_at = now() - interval '1 second' where kind = 'customer'; set role service_role;");
  assert.equal((await resume('customer')).token, null);
  for (const role of ['owner', 'admin']) {
    await post(role + '/logout', {}, bearer(roles[role].data.token));
    assert.equal((await resume(role, parallel)).token, null);
  }
  await app.stop();
  app = await startApp(fixture.url);
  for (const role of Object.keys(roles)) assert.equal((await resume(role)).token, null);
});
