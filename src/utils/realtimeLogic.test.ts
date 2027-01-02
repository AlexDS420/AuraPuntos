import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_STATE, getStarterRewardsForBusinessType } from '../data/seed';
import {
  appendNotificationsIdempotent,
  buildUnifiedMovements,
  executeRealtimeAction,
  getUnreadNotificationCount,
  shouldDisplayPopup,
} from './realtimeLogic';

test('requestReward emits owner notification and records pending movement for both owner and customer', () => {
  const lucia = INITIAL_STATE.members.find((m) => m.id === 'mem-lucia')!;
  const capuchino = INITIAL_STATE.rewards.find((r) => r.id === 'rew-cappuccino')!;
  assert.ok(lucia.points >= capuchino.pointsCost);

  const res = executeRealtimeAction({ ...INITIAL_STATE, transactions: [], redemptions: [], rewards: getStarterRewardsForBusinessType('Café', 5, 5) }, {
    type: 'requestReward',
    memberId: lucia.id,
    rewardId: capuchino.id,
  });

  assert.equal(res.ok, true);
  assert.equal(res.notifications.length, 1);
  const notif = res.notifications[0];
  assert.equal(notif.audience, 'owner');
  assert.equal(notif.eventType, 'redemption:requested');
  assert.equal(shouldDisplayPopup(notif, { role: 'staff' }), true);
  assert.equal(shouldDisplayPopup(notif, { role: 'customer', memberId: lucia.id }), false);

  const ownerMovements = buildUnifiedMovements(res.nextState);
  const customerMovements = buildUnifiedMovements(res.nextState, { memberId: lucia.id });
  assert.ok(ownerMovements.some((m) => m.statusTag === 'pending' && m.note.includes(capuchino.name)));
  assert.ok(customerMovements.some((m) => m.statusTag === 'pending' && m.note.includes(capuchino.name)));
});

test('awardPoints and adjustPoints emit targeted customer notifications with points delta', () => {
  const ana = INITIAL_STATE.members.find((m) => m.id === 'mem-ana')!;
  const other = INITIAL_STATE.members.find((m) => m.id !== 'mem-ana')!;

  const awarded = executeRealtimeAction(INITIAL_STATE, {
    type: 'awardPoints',
    memberId: ana.id,
    amount: 50,
    note: 'Compra en barra',
  });
  assert.equal(awarded.ok, true);
  assert.equal(awarded.notifications.length, 1);
  assert.equal(awarded.notifications[0].audience, 'customer');
  assert.equal(awarded.notifications[0].memberId, ana.id);
  assert.ok((awarded.notifications[0].pointsDelta ?? 0) > 0);
  assert.equal(shouldDisplayPopup(awarded.notifications[0], { role: 'customer', memberId: ana.id }), true);
  assert.equal(shouldDisplayPopup(awarded.notifications[0], { role: 'customer', memberId: other.id }), false);
  assert.equal(shouldDisplayPopup(awarded.notifications[0], { role: 'staff' }), false);

  const adjusted = executeRealtimeAction(awarded.nextState, {
    type: 'adjustPoints',
    memberId: ana.id,
    delta: 10,
    reason: 'Bono de fidelidad',
  });
  assert.equal(adjusted.ok, true);
  assert.equal(adjusted.notifications[0].pointsDelta, 10);
  assert.equal(adjusted.notifications[0].title, '¡Puntos recibidos!');
});

test('resolveRedemption notifies customer on delivery and rejection', () => {
  const pending = INITIAL_STATE.redemptions.find((r) => r.status === 'pending')!;
  const approved = executeRealtimeAction(INITIAL_STATE, {
    type: 'resolveRedemption',
    requestId: pending.id,
    decision: 'approved',
  });
  assert.equal(approved.ok, true);
  assert.equal(approved.notifications[0].eventType, 'redemption:approved');
  assert.equal(approved.notifications[0].audience, 'customer');
  assert.equal(approved.notifications[0].memberId, pending.memberId);

  const rejected = executeRealtimeAction(INITIAL_STATE, {
    type: 'resolveRedemption',
    requestId: pending.id,
    decision: 'rejected',
  });
  assert.equal(rejected.ok, true);
  assert.equal(rejected.notifications[0].eventType, 'redemption:rejected');
  assert.equal(rejected.notifications[0].audience, 'customer');
});

test('appendNotificationsIdempotent prevents duplicates and markNotificationsRead clears unread badge', () => {
  const ana = INITIAL_STATE.members.find((m) => m.id === 'mem-ana')!;
  const res = executeRealtimeAction(INITIAL_STATE, {
    type: 'awardPoints',
    memberId: ana.id,
    amount: 25,
  });
  const duped = appendNotificationsIdempotent(res.nextState.notifications, res.notifications);
  assert.equal(duped.length, 1);

  assert.equal(getUnreadNotificationCount(res.nextState.notifications, 'customer', ana.id), 1);
  const readRes = executeRealtimeAction(res.nextState, {
    type: 'markNotificationsRead',
    role: 'customer',
    memberId: ana.id,
  });
  assert.equal(getUnreadNotificationCount(readRes.nextState.notifications, 'customer', ana.id), 0);
});

test('registerMember supports Google sign-in without phone and updateMember handles customer self-edit safely', () => {
  const reg = executeRealtimeAction(INITIAL_STATE, {
    type: 'registerMember',
    input: {
      name: 'Camila Soto',
      phone: '',
      email: 'camila@gmail.com',
      avatarUrl: 'https://lh3.googleusercontent.com/a/camila',
      googleAuth: true,
      whatsappOptIn: false,
    },
  });
  assert.equal(reg.ok, true);
  const createdId = String(reg.payload?.memberId ?? '');
  const created = reg.nextState.members.find((m) => m.id === createdId)!;
  assert.ok(created);
  assert.equal(created.googleAuth, true);
  assert.equal(created.phone, '');
  assert.equal(created.email, 'camila@gmail.com');
  assert.equal(created.avatarUrl, 'https://lh3.googleusercontent.com/a/camila');

  // Reject unsafe avatar URL
  const unsafe = executeRealtimeAction(reg.nextState, {
    type: 'updateMember',
    memberId: created.id,
    source: 'customer',
    updates: {
      name: 'Camila Soto',
      phone: '999888777',
      email: 'camila@gmail.com',
      avatarUrl: 'javascript:alert(1)',
      whatsappOptIn: true,
    },
  });
  assert.equal(unsafe.ok, false);

  // Valid customer profile update emits owner notification and updates fields
  const updated = executeRealtimeAction(reg.nextState, {
    type: 'updateMember',
    memberId: created.id,
    source: 'customer',
    updates: {
      name: 'Camila Soto M.',
      phone: '999888777',
      email: 'camila.nueva@gmail.com',
      avatarUrl: 'data:image/png;base64,iVBORw0KGgo=',
      whatsappOptIn: true,
    },
  });
  assert.equal(updated.ok, true);
  const refreshed = updated.nextState.members.find((m) => m.id === created.id)!;
  assert.equal(refreshed.name, 'Camila Soto M.');
  assert.equal(refreshed.phone, '999888777');
  assert.equal(refreshed.email, 'camila.nueva@gmail.com');
  assert.equal(refreshed.avatarUrl, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(refreshed.whatsappOptIn, true);
  assert.equal(updated.notifications.length, 1);
  assert.equal(updated.notifications[0].audience, 'owner');
  assert.equal(updated.notifications[0].targetTab, 'members');

  // Reject duplicate email against another member
  const dupEmail = executeRealtimeAction(updated.nextState, {
    type: 'updateMember',
    memberId: 'mem-ana',
    source: 'customer',
    updates: {
      name: 'Ana Ruiz',
      phone: '984412024',
      email: 'CAMILA.NUEVA@GMAIL.COM',
      whatsappOptIn: true,
    },
  });
  assert.equal(dupEmail.ok, false);
});

