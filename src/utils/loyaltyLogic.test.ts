import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUSINESS_TYPE_PRESETS,
  INITIAL_STATE,
  getStarterRewardsForBusinessType,
} from '../data/seed';
import { BusinessType } from '../types/loyalty';
import { hashPassword, verifyPassword } from './auth';
import {
  addBranchInState,
  addRegisterInState,
  addStaffMemberInState,
  adjustMemberPoints,
  awardPurchasePoints,
  buildCardUrl,
  calculatePointsForPurchase,
  calculateRewardBudget,
  canRedeemReward,
  computeDailySalesSeries,
  computeDashboardMetrics,
  computeMemberSegments,
  createIndependentBusinessState,
  createLimitedPromotion,
  createRedemptionRequest,
  deleteMemberFromState,
  findCustomerMembershipsAcrossTenants,
  findMemberByCardCode,
  findMemberByPhone,
  formatCurrency,
  generateCsvContent,
  getNextRewardProgress,
  getPromotionRemaining,
  parseAppEntryMode,
  parseBusinessIdFromSearch,
  redeemPromotionReservation,
  registerMemberInState,
  renderWhatsAppTemplate,
  reservePromotionQuota,
  resolveRedemptionRequest,
  reverseTransaction,
  setRegisterPasswordInState,
  switchBusinessTypeInState,
  toggleBranchOpenInState,
  toggleMemberCheckIn,
  toggleRegisterModeInState,
  toggleRegisterOpenInState,
  updateMemberProfile,
  updateRewardInState,
  updateStaffPinInState,
  validateMemberInput,
  validateRegisterPasswordInput,
} from './loyaltyLogic';

test('parseAppEntryMode resolves customer QR, register, landing, and staff modes', () => {
  assert.deepEqual(parseAppEntryMode('?card=ap-0248'), {
    kind: 'customer',
    cardCode: 'AP-0248',
  });
  assert.deepEqual(parseAppEntryMode('?vista=registro'), { kind: 'register' });
  assert.deepEqual(parseAppEntryMode('?vista=panel'), { kind: 'staff' });
  assert.deepEqual(parseAppEntryMode('?business=biz-123'), { kind: 'staff' });
  assert.deepEqual(parseAppEntryMode(''), { kind: 'landing' });
  assert.equal(buildCardUrl('https://cafe.com/', 'AP-0248'), 'https://cafe.com/?card=AP-0248');
});

test('findMemberByCardCode strictly matches existing member without fallback', () => {
  assert.equal(findMemberByCardCode(INITIAL_STATE.members, 'ap-0248')?.id, 'mem-ana');
  assert.equal(findMemberByCardCode(INITIAL_STATE.members, ' AP-0319 ')?.id, 'mem-camila');
  assert.equal(findMemberByCardCode(INITIAL_STATE.members, 'NOEXISTE'), undefined);
  assert.equal(findMemberByCardCode(INITIAL_STATE.members, ''), undefined);
});

test('calculatePointsForPurchase and formatCurrency handle Peruvian Soles accurately', () => {
  assert.equal(calculatePointsForPurchase(60, 5, false), 12);
  assert.equal(calculatePointsForPurchase(79, 5, false), 15);
  assert.equal(calculatePointsForPurchase(50, 5, true), 20);
  assert.equal(calculatePointsForPurchase(3, 5, false), 0);
  assert.equal(calculatePointsForPurchase(-20, 5, false), 0);
  assert.equal(formatCurrency(25, 'S/'), 'S/ 25');
  assert.equal(formatCurrency(1500, 'S/'), 'S/ 1,500');
});

test('calculateRewardBudget computes expected spend and reserve amount in Soles', () => {
  const result = calculateRewardBudget(30, 5, 5);
  assert.equal(result.customerSpend, 150);
  assert.equal(result.reservedBudget, 8);
});

test('getNextRewardProgress identifies next locked reward and unlocked count', () => {
  const progress = getNextRewardProgress(27, INITIAL_STATE.rewards);
  assert.equal(progress.targetReward?.id, 'rew-cappuccino');
  assert.equal(progress.pointsMissing, 3);
  assert.equal(progress.isUnlocked, false);
  assert.equal(progress.progressPercent, 90);
  assert.equal(progress.unlockedCount, 0);

  const high = getNextRewardProgress(65, INITIAL_STATE.rewards);
  assert.equal(high.targetReward?.id, 'rew-brunch');
  assert.equal(high.unlockedCount, 3);
  assert.equal(high.pointsMissing, 35);
});

test('validateMemberInput and duplicate phone detection work', () => {
  assert.equal(validateMemberInput({ name: 'A', phone: '+57 300 123 4567' }).valid, false);
  assert.equal(validateMemberInput({ name: 'Valeria', phone: '123' }).valid, false);
  assert.equal(
    validateMemberInput({ name: 'Valeria', phone: '+57 300 123 4567', email: 'mal-correo' }).valid,
    false,
  );
  const dup = registerMemberInState(INITIAL_STATE, {
    name: 'Duplicado',
    phone: INITIAL_STATE.members[0].phone,
    whatsappOptIn: true,
  });
  assert.ok(dup.error);
});

test('registerMemberInState adds member with welcome bonus and check-in', () => {
  const { nextState, member, error } = registerMemberInState(INITIAL_STATE, {
    name: 'Sofía Méndez',
    phone: '+57 300 999 8877',
    whatsappOptIn: true,
  });
  assert.equal(error, undefined);
  assert.ok(member);
  assert.equal(member.points, INITIAL_STATE.config.welcomePoints);
  assert.equal(member.checkedIn, true);
  assert.equal(nextState.members.length, INITIAL_STATE.members.length + 1);
  assert.equal(nextState.activeMemberId, member.id);
});

test('updateMemberProfile and deleteMemberFromState update state consistently', () => {
  const edited = updateMemberProfile(INITIAL_STATE, 'mem-ana', {
    name: 'Ana M. López',
    phone: '+57 300 412 0248',
    whatsappOptIn: false,
  });
  assert.equal(edited.error, undefined);
  assert.equal(edited.nextState.members.find((m) => m.id === 'mem-ana')?.name, 'Ana M. López');
  assert.equal(
    edited.nextState.transactions.find((t) => t.memberId === 'mem-ana')?.memberName,
    'Ana M. López',
  );

  const deleted = deleteMemberFromState(edited.nextState, 'mem-ana');
  assert.equal(deleted.members.find((m) => m.id === 'mem-ana'), undefined);
});

test('adjustMemberPoints requires reason and floors balance at zero', () => {
  const missingReason = adjustMemberPoints(INITIAL_STATE, 'mem-diego', 10, '');
  assert.ok(missingReason.error);

  const plus = adjustMemberPoints(INITIAL_STATE, 'mem-diego', 10, 'Bono de cortesía');
  assert.equal(plus.error, undefined);
  assert.equal(plus.appliedDelta, 10);
  assert.equal(plus.nextState.members.find((m) => m.id === 'mem-diego')?.points, 22);

  const minusFloor = adjustMemberPoints(INITIAL_STATE, 'mem-diego', -999, 'Corrección de caja');
  assert.equal(minusFloor.nextState.members.find((m) => m.id === 'mem-diego')?.points, 0);
});

test('awardPurchasePoints and reverseTransaction maintain balanced ledger', () => {
  const checked = toggleMemberCheckIn(INITIAL_STATE, 'mem-ana', true);
  const { nextState, pointsEarned, error } = awardPurchasePoints(checked, 'mem-ana', 75);
  assert.equal(error, undefined);
  assert.equal(pointsEarned, 15);
  const txId = nextState.transactions[0].id;
  assert.equal(nextState.members.find((m) => m.id === 'mem-ana')?.points, 42);

  const reversed = reverseTransaction(nextState, txId);
  assert.equal(reversed.error, undefined);
  assert.equal(reversed.nextState.members.find((m) => m.id === 'mem-ana')?.points, 27);
  assert.equal(reversed.nextState.transactions[0].type, 'reversal');

  const doubleReverse = reverseTransaction(reversed.nextState, txId);
  assert.ok(doubleReverse.error);
});

test('redemption request reserves points and approval deducts balance', () => {
  const reward = INITIAL_STATE.rewards.find((r) => r.id === 'rew-cappuccino')!;
  const check = canRedeemReward(35, reward, INITIAL_STATE.redemptions, 'mem-mateo');
  assert.equal(check.allowed, true);

  const created = createRedemptionRequest(INITIAL_STATE, 'mem-mateo', reward.id);
  assert.equal(created.error, undefined);
  assert.ok(created.request);

  const dup = canRedeemReward(35, reward, created.nextState.redemptions, 'mem-mateo');
  assert.equal(dup.allowed, false);

  const approved = resolveRedemptionRequest(
    created.nextState,
    created.request.id,
    'approved',
  );
  assert.equal(approved.error, undefined);
  assert.equal(approved.nextState.members.find((m) => m.id === 'mem-mateo')?.points, 5);
  assert.equal(approved.nextState.transactions[0].pointsDelta, -30);
});

test('renderWhatsAppTemplate substitutes member and reward placeholders', () => {
  const ana = INITIAL_STATE.members[0];
  const msg = renderWhatsAppTemplate(
    '[nombre], llevas [puntos] en [negocio]. Faltan [faltan] para [premio].',
    ana,
    INITIAL_STATE.config,
    INITIAL_STATE.rewards,
  );
  assert.equal(msg, 'Ana, llevas 27 en Café Patio. Faltan 3 para Capuchino de la casa.');
});

test('computeDashboardMetrics and generateCsvContent return accurate totals', () => {
  const metrics = computeDashboardMetrics(INITIAL_STATE, '2026-12-28');
  assert.equal(metrics.totalMembers, 6);
  assert.equal(metrics.approvedRedemptions, 2);
  assert.equal(metrics.pendingRedemptions, 1);
  assert.equal(metrics.checkedInCount, 2);
  assert.equal(metrics.todaySales, 195);
  assert.equal(metrics.todayPointsIssued, 39);

  const csv = generateCsvContent(INITIAL_STATE.members);
  assert.ok(csv.startsWith('Codigo,Nombre,WhatsApp'));
  assert.ok(csv.includes('Ana Martínez'));
});

test('all 24 business types provide presets and 4 valid starter rewards', () => {
  const types = Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[];
  assert.equal(types.length, 24);
  for (const bt of types) {
    const preset = BUSINESS_TYPE_PRESETS[bt];
    assert.ok(preset.spendPerPoint > 0);
    assert.ok(preset.quickAmounts.length >= 4);
    assert.ok(preset.defaultPurchaseNote.length > 0);
    assert.ok(preset.registerPrompt.length > 0);
    const rewards = getStarterRewardsForBusinessType(bt, preset.spendPerPoint, 5);
    assert.equal(rewards.length, 4);
    assert.ok(rewards.every((r) => r.name.length > 0 && r.pointsCost > 0 && r.active));
  }
});

test('switchBusinessTypeInState adapts default name, rate, and starter rewards while preserving custom name, custom rewards, and members', () => {
  const stateWithCustomReward = {
    ...INITIAL_STATE,
    rewards: [
      ...INITIAL_STATE.rewards,
      {
        id: 'rew-user-custom',
        name: 'Beneficio exclusivo VIP',
        description: 'Premio personalizado.',
        pointsCost: 85,
        levelLabel: 'VIP',
        estimatedCost: 21,
        active: true,
      },
    ],
  };

  const barber = switchBusinessTypeInState(stateWithCustomReward, 'Barbería');
  assert.equal(barber.config.type, 'Barbería');
  assert.equal(barber.config.name, 'Navaja & Co.');
  assert.equal(barber.config.spendPerPoint, 5);
  assert.equal(barber.members.length, INITIAL_STATE.members.length);
  assert.equal(barber.rewards.length, 5);
  assert.ok(barber.rewards.some((r) => r.name === 'Perfilado de barba'));
  assert.ok(barber.rewards.some((r) => r.id === 'rew-user-custom'));

  const customBrandState = {
    ...barber,
    config: { ...barber.config, name: 'Mi Marca Propia' },
  };
  const sushi = switchBusinessTypeInState(customBrandState, 'Sushi');
  assert.equal(sushi.config.type, 'Sushi');
  assert.equal(sushi.config.name, 'Mi Marca Propia');
  assert.equal(sushi.config.spendPerPoint, 10);
  assert.ok(sushi.rewards.some((r) => r.name === 'Gyozas de la casa'));
});

test('updateRewardInState edits reward fields, imageUrl, and syncs pending redemptions', () => {
  const edited = updateRewardInState(INITIAL_STATE, 'rew-cappuccino', {
    name: 'Capuchino Doble Especial',
    pointsCost: 35,
    levelLabel: 'Favorito',
    description: 'Con leche de avena incluida.',
    imageUrl: 'data:image/jpeg;base64,/9j/4AAQ',
  });
  assert.equal(edited.error, undefined);
  const updatedReward = edited.nextState.rewards.find((r) => r.id === 'rew-cappuccino');
  assert.equal(updatedReward?.name, 'Capuchino Doble Especial');
  assert.equal(updatedReward?.pointsCost, 35);
  assert.equal(updatedReward?.imageUrl, 'data:image/jpeg;base64,/9j/4AAQ');

  const pendingReq = edited.nextState.redemptions.find((r) => r.id === 'red-101');
  assert.equal(pendingReq?.rewardName, 'Capuchino Doble Especial');
  assert.equal(pendingReq?.pointsCost, 35);

  const clearedImage = updateRewardInState(edited.nextState, 'rew-cappuccino', {
    imageUrl: undefined,
  });
  assert.equal(
    clearedImage.nextState.rewards.find((r) => r.id === 'rew-cappuccino')?.imageUrl,
    undefined,
  );
});

test('parseAppEntryMode recognizes guest customer portal and promo links', () => {
  assert.deepEqual(parseAppEntryMode('?vista=cliente'), { kind: 'guest' });
  assert.deepEqual(parseAppEntryMode('?promo=promo-cap'), { kind: 'guest' });
});

test('findMemberByPhone matches normalized phone digits', () => {
  const ana = INITIAL_STATE.members[0];
  const digitsOnly = ana.phone.replace(/[^\d]/g, '');
  assert.equal(findMemberByPhone(INITIAL_STATE.members, digitsOnly)?.id, ana.id);
  assert.equal(findMemberByPhone(INITIAL_STATE.members, '123'), undefined);
});

test('registerMemberInState applies referral bonus to both friend and inviter', () => {
  const referrer = INITIAL_STATE.members[0];
  const res = registerMemberInState(INITIAL_STATE, {
    name: 'Luis Paredes',
    phone: '+51 987 654 321',
    referredByCode: referrer.code,
    whatsappOptIn: true,
  });
  assert.equal(res.error, undefined);
  assert.ok(res.member);
  const expectedFriendPts =
    INITIAL_STATE.config.welcomePoints + (INITIAL_STATE.config.referralFriendPoints ?? 5);
  const expectedInviterPts =
    referrer.points + (INITIAL_STATE.config.referralInviterPoints ?? 10);
  assert.equal(res.member.points, expectedFriendPts);
  assert.equal(res.nextState.members.find((m) => m.id === referrer.id)?.points, expectedInviterPts);
});

test('computeMemberSegments and computeDailySalesSeries categorize records accurately', () => {
  const refDate = new Date('2026-12-29T12:00:00Z');
  const members = [
    { ...INITIAL_STATE.members[0], visits: 5, lastVisitAt: '2026-12-28T10:00:00Z' },
    { ...INITIAL_STATE.members[1], visits: 1, lastVisitAt: '2026-12-27T10:00:00Z' },
    { ...INITIAL_STATE.members[2], visits: 4, lastVisitAt: '2026-12-01T10:00:00Z' },
  ];
  const seg = computeMemberSegments(members, refDate);
  assert.equal(seg.regulars.length, 1);
  assert.equal(seg.newcomers.length, 1);
  assert.equal(seg.atRisk.length, 1);

  const series = computeDailySalesSeries(
    [
      {
        id: 'tx-1',
        memberId: 'm1',
        memberName: 'Ana',
        type: 'earn',
        amountSpent: 50,
        pointsDelta: 10,
        note: 'Café',
        createdAt: '2026-12-10T12:00:00Z',
      },
      {
        id: 'tx-2',
        memberId: 'm1',
        memberName: 'Ana',
        type: 'earn',
        amountSpent: 120,
        pointsDelta: 24,
        note: 'Brunch',
        createdAt: '2026-12-28T12:00:00Z',
      },
    ],
    refDate,
  );
  assert.equal(series.length, 31);
  assert.equal(series.find((d) => d.day === 28)?.isBest, true);
  assert.equal(series.find((d) => d.day === 28)?.total, 120);
});

test('promotions create, reserve, prevent duplicate phones, and redeem', () => {
  const created = createLimitedPromotion(INITIAL_STATE, {
    title: 'Los primeros 2 se llevan cookie',
    rewardName: 'Cookie artesanal',
    totalQuota: 2,
  });
  assert.equal(created.error, undefined);
  assert.ok(created.promo);

  const reserved = reservePromotionQuota(created.nextState, created.promo.id, {
    memberName: 'Elena Ruiz',
    phone: '+51 955 111 222',
  });
  assert.equal(reserved.error, undefined);
  assert.ok(reserved.reservation);

  const dup = reservePromotionQuota(reserved.nextState, created.promo.id, {
    memberName: 'Elena Ruiz',
    phone: '51955111222',
  });
  assert.ok(dup.error);

  const redeemed = redeemPromotionReservation(reserved.nextState, reserved.reservation.id);
  assert.equal(redeemed.error, undefined);
  const updatedPromo = redeemed.nextState.promotions.find((p) => p.id === created.promo!.id)!;
  assert.equal(updatedPromo.redeemedCount, 1);
  assert.equal(updatedPromo.reservedCount, 0);
  assert.equal(getPromotionRemaining(updatedPromo), 1);
});

test('branches, registers, and staff PINs update cleanly with mandatory register passwords', async () => {
  // Password input validation
  assert.equal(validateRegisterPasswordInput('123', '123').ok, false);
  assert.equal(validateRegisterPasswordInput('clave123', 'otra123').ok, false);
  assert.equal(validateRegisterPasswordInput('clave123', 'clave123').ok, true);

  // Branch creation requires initial register password hash
  const missingBranchPw = addBranchInState(INITIAL_STATE, {
    name: 'Sucursal Sin Clave',
  });
  assert.ok(missingBranchPw.error);

  const initialHash = await hashPassword('clave123');
  const branchRes = addBranchInState(INITIAL_STATE, {
    name: 'Sucursal Barranco',
    address: 'Av. Grau 120',
    initialRegisterPasswordHash: initialHash,
  });
  assert.equal(branchRes.error, undefined);
  assert.ok(branchRes.branch);
  assert.equal(branchRes.branch.isOpen, false);

  // Register creation requires password hash
  const missingRegPw = addRegisterInState(
    branchRes.nextState,
    branchRes.branch.id,
    'Caja sin clave',
  );
  assert.ok(missingRegPw.error);

  const regHash = await hashPassword('barra567');
  const regRes = addRegisterInState(
    branchRes.nextState,
    branchRes.branch.id,
    'Caja terraza',
    regHash,
  );
  assert.equal(regRes.error, undefined);
  assert.ok(regRes.register);
  assert.equal(regRes.register.isOpen, false);
  assert.equal(await verifyPassword('barra567', regRes.register.passwordHash), true);

  // Legacy register without password cannot open
  const legacyOpen = toggleRegisterOpenInState(INITIAL_STATE, 'reg-principal', true);
  assert.ok(legacyOpen.error);
  assert.equal(
    legacyOpen.nextState.registers.find((r) => r.id === 'reg-principal')?.isOpen,
    false,
  );

  // Setting password allows opening register and auto-opens its branch
  const withPw = setRegisterPasswordInState(
    regRes.nextState,
    regRes.register.id,
    await hashPassword('nueva999'),
  );
  assert.equal(withPw.error, undefined);
  const openedReg = toggleRegisterOpenInState(withPw.nextState, regRes.register.id, true);
  assert.equal(openedReg.error, undefined);
  assert.equal(
    openedReg.nextState.registers.find((r) => r.id === regRes.register!.id)?.isOpen,
    true,
  );
  assert.equal(
    openedReg.nextState.branches.find((b) => b.id === branchRes.branch!.id)?.isOpen,
    true,
  );

  // Closing a branch closes all registers inside it and clears activeRegisterId
  const closedBranch = toggleBranchOpenInState(
    openedReg.nextState,
    branchRes.branch.id,
    false,
  );
  assert.equal(closedBranch.error, undefined);
  assert.equal(
    closedBranch.nextState.branches.find((b) => b.id === branchRes.branch!.id)?.isOpen,
    false,
  );
  assert.equal(
    closedBranch.nextState.registers
      .filter((r) => r.branchId === branchRes.branch!.id)
      .every((r) => r.isOpen === false),
    true,
  );
  assert.equal(closedBranch.nextState.activeRegisterId, undefined);

  const toggled = toggleRegisterModeInState(closedBranch.nextState, regRes.register.id);
  assert.equal(toggled.registers.find((r) => r.id === regRes.register!.id)?.mode, 'live');

  const staffRes = addStaffMemberInState(toggled, {
    name: 'Marco Silva',
    role: 'Cajero',
    pin: '4321',
  });
  assert.equal(staffRes.error, undefined);
  assert.ok(staffRes.staff);

  const pinUpdated = updateStaffPinInState(staffRes.nextState, staffRes.staff.id, '9876');
  assert.equal(pinUpdated.error, undefined);
  assert.equal(
    pinUpdated.nextState.staffMembers.find((s) => s.id === staffRes.staff!.id)?.pin,
    '9876',
  );
});

test('hashPassword and verifyPassword securely validate salted SHA-256 hashes', async () => {
  const stored = await hashPassword('claveSegura123');
  assert.ok(stored.includes('$'));
  assert.notEqual(stored, 'claveSegura123');
  assert.equal(await verifyPassword('claveSegura123', stored), true);
  assert.equal(await verifyPassword('otraClave', stored), false);
  assert.equal(await verifyPassword('claveSegura123', undefined), false);
});

test('createIndependentBusinessState builds isolated tenant state and scoped URLs', () => {
  const created = createIndependentBusinessState({
    businessId: 'biz-studio-verde-a1b2',
    businessName: 'Studio Verde',
    ownerName: 'Lucía Fernández',
    ownerEmail: 'lucia@studioverde.pe',
    ownerRole: 'Fundadora',
    accentColor: '#059669',
    businessType: 'Estética',
  });

  assert.equal(created.config.businessId, 'biz-studio-verde-a1b2');
  assert.equal(created.config.name, 'Studio Verde');
  assert.equal(created.config.ownerName, 'Lucía Fernández');
  assert.equal(created.config.accentColor, '#059669');
  assert.equal(created.config.type, 'Estética');
  assert.equal(created.members.length, 0);
  assert.equal(created.transactions.length, 0);
  assert.equal(created.redemptions.length, 0);
  assert.equal(created.promotions.length, 0);
  assert.equal(created.rewards.length, 4);
  assert.equal(created.staffMembers.length, 1);
  assert.equal(created.staffMembers[0].name, 'Lucía Fernández');

  assert.equal(parseBusinessIdFromSearch('?vista=cliente&business=biz-studio-verde-a1b2'), 'biz-studio-verde-a1b2');
  assert.equal(parseBusinessIdFromSearch('?vista=cliente'), 'default');
  assert.equal(
    buildCardUrl('https://cafe.com/', 'AP-0800', 'biz-studio-verde-a1b2'),
    'https://cafe.com/?card=AP-0800&business=biz-studio-verde-a1b2',
  );
});

test('findCustomerMembershipsAcrossTenants discovers same customer by normalized phone or email across AuraPuntos businesses', () => {
  const cafeState = createIndependentBusinessState({
    businessId: 'biz-cafe-origen',
    businessName: 'Café Origen',
    ownerName: 'Ana',
    ownerEmail: 'ana@cafe.pe',
    accentColor: '#059669',
    businessType: 'Café',
  });
  const cafeReg = registerMemberInState(cafeState, {
    name: 'Camila Torres',
    phone: '999111222',
    email: 'CAMILA@GMAIL.COM',
    whatsappOptIn: true,
  });
  const sourceMember = cafeReg.member!;

  const panState = createIndependentBusinessState({
    businessId: 'biz-pan-aurora',
    businessName: 'Panadería Aurora',
    ownerName: 'Luis',
    ownerEmail: 'luis@aurora.pe',
    accentColor: '#7c3aed',
    businessType: 'Panadería',
  });
  const panReg = registerMemberInState(panState, {
    name: 'Camila Torres',
    phone: '+51 999 111 222',
    whatsappOptIn: true,
  });
  const panWithPoints = awardPurchasePoints(panReg.nextState, panReg.member!.id, 150).nextState;

  const customSalon = createIndependentBusinessState({
    businessId: 'biz-atelier',
    businessName: 'Atelier Botánico',
    ownerName: 'Valeria',
    ownerEmail: 'valeria@atelier.pe',
    accentColor: '#d97706',
    businessType: 'Otro tipo de negocio',
    customBusinessType: 'Florería boutique',
  });
  const salonReg = registerMemberInState(customSalon, {
    name: 'Camila T.',
    phone: '',
    email: 'camila@gmail.com',
    googleAuth: true,
    whatsappOptIn: false,
  });

  const memberships = findCustomerMembershipsAcrossTenants({
    sourceBusinessId: 'biz-cafe-origen',
    sourceMember,
    tenants: [
      { businessId: 'default', state: INITIAL_STATE },
      { businessId: 'biz-cafe-origen', state: cafeReg.nextState },
      { businessId: 'biz-pan-aurora', state: panWithPoints },
      { businessId: 'biz-atelier', state: salonReg.nextState },
    ],
  });

  assert.equal(memberships.length, 3);
  assert.equal(memberships[0].businessId, 'biz-cafe-origen');
  assert.equal(memberships[0].isCurrent, true);
  assert.equal(memberships[1].businessId, 'biz-pan-aurora');
  assert.equal(memberships[1].isCurrent, false);
  assert.equal(memberships[1].cardCode, panReg.member!.code);
  assert.ok(memberships[1].points > memberships[2].points);
  assert.equal(memberships[2].businessId, 'biz-atelier');
  assert.equal(memberships[2].businessType, 'Florería boutique');
});


