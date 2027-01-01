import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isActionAllowedWithoutOwner,
  isValidOwnerEmail,
  normalizeOwnerEmail,
  sanitizeBusinessId,
  validateAvatarUrl,
  validateLogoDataUrl,
  validateOwnerLoginInput,
  validateOwnerRegisterInput,
  validateOwnerRegisterStep1,
  validateOwnerRegisterStep2,
  validateOwnerSetupInput,
} from './ownerAuthLogic';
import {
  buildAccentCssVariables,
  getContrastTextHex,
  normalizeAccentColor,
  normalizeAspectMode,
} from './paletteLogic';

test('isActionAllowedWithoutOwner permits only customer-safe actions', () => {
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'toggleCheckIn',
      memberId: 'mem-ana',
      checkedIn: true,
    }),
    true,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'requestReward',
      memberId: 'mem-lucia',
      rewardId: 'rew-cappuccino',
    }),
    true,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'reservePromotion',
      promoId: 'promo-1',
      input: { memberName: 'Ana', phone: '984412024' },
    }),
    true,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'markNotificationsRead',
      role: 'customer',
      memberId: 'mem-ana',
    }),
    true,
  );

  // Owner-only actions must require owner session
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'markNotificationsRead',
      role: 'owner',
    }),
    false,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'awardPoints',
      memberId: 'mem-ana',
      amount: 50,
    }),
    false,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'resolveRedemption',
      requestId: 'red-101',
      decision: 'approved',
    }),
    false,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'adjustPoints',
      memberId: 'mem-ana',
      delta: 10,
      reason: 'Bono',
    }),
    false,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'deleteMember',
      memberId: 'mem-ana',
    }),
    false,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'resetDemo',
    }),
    false,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'updateMember',
      memberId: 'mem-ana',
      source: 'customer',
      updates: { name: 'Ana Ruiz', phone: '984412024', whatsappOptIn: true },
    }),
    true,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'updateMember',
      memberId: 'mem-ana',
      source: 'owner',
      updates: { name: 'Ana Ruiz', phone: '984412024', whatsappOptIn: true },
    }),
    false,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'updateMember',
      memberId: 'mem-ana',
      updates: { name: 'Ana Ruiz', phone: '984412024', whatsappOptIn: true },
    }),
    false,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'closeRegister',
      registerId: 'reg-principal',
    }),
    false,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'setRegisterPassword',
      registerId: 'reg-principal',
      passwordHash: 'salt$hash',
    }),
    false,
  );
  assert.equal(
    isActionAllowedWithoutOwner({
      type: 'toggleBranchOpen',
      branchId: 'branch-central',
      isOpen: true,
    }),
    false,
  );
});

test('validateOwnerSetupInput enforces email format, min password length, and confirmation', () => {
  assert.equal(normalizeOwnerEmail('  Dueno@Cafe.PE '), 'dueno@cafe.pe');
  assert.equal(isValidOwnerEmail('dueno@cafe.pe'), true);
  assert.equal(isValidOwnerEmail('mal-correo'), false);

  assert.equal(
    validateOwnerSetupInput({
      email: '',
      password: 'Password123!',
      confirmPassword: 'Password123!',
    }).ok,
    false,
  );
  assert.equal(
    validateOwnerSetupInput({
      email: 'dueno@cafe.pe',
      password: 'short',
      confirmPassword: 'short',
    }).ok,
    false,
  );
  assert.equal(
    validateOwnerSetupInput({
      email: 'dueno@cafe.pe',
      password: 'Password123!',
      confirmPassword: 'Password999!',
    }).ok,
    false,
  );

  const valid = validateOwnerSetupInput({
    email: 'Dueno@Cafe.pe',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    businessType: 'Barbería',
    allowedBusinessTypes: ['Café', 'Barbería', 'Otro tipo de negocio'],
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.email, 'dueno@cafe.pe');
  assert.equal(valid.businessType, 'Barbería');

  assert.equal(
    validateOwnerSetupInput({
      email: 'dueno@cafe.pe',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      businessType: 'Invalido',
      allowedBusinessTypes: ['Café', 'Barbería', 'Otro tipo de negocio'],
    }).ok,
    false,
  );
  assert.equal(
    validateOwnerSetupInput({
      email: 'dueno@cafe.pe',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      businessType: 'Otro tipo de negocio',
      customBusinessType: ' ',
      allowedBusinessTypes: ['Café', 'Barbería', 'Otro tipo de negocio'],
    }).ok,
    false,
  );
  const customOk = validateOwnerSetupInput({
    email: 'dueno@cafe.pe',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    businessType: 'Otro tipo de negocio',
    customBusinessType: 'Óptica',
    allowedBusinessTypes: ['Café', 'Barbería', 'Otro tipo de negocio'],
  });
  assert.equal(customOk.ok, true);
  assert.equal(customOk.customBusinessType, 'Óptica');
});

test('validateOwnerLoginInput handles email requirement cleanly', () => {
  assert.equal(
    validateOwnerLoginInput({
      email: '',
      password: 'Password123!',
      requireEmail: true,
    }).ok,
    false,
  );
  assert.equal(
    validateOwnerLoginInput({
      email: '',
      password: 'Password123!',
      requireEmail: false,
    }).ok,
    true,
  );
  assert.equal(
    validateOwnerLoginInput({
      email: 'dueno@cafe.pe',
      password: '',
      requireEmail: true,
    }).ok,
    false,
  );
});

test('validateOwnerRegisterInput validates business profile, safe raster logo, and palette', () => {
  assert.equal(sanitizeBusinessId('../../etc/passwd'), 'default');
  assert.equal(sanitizeBusinessId('Studio-Verde-12'), 'studio-verde-12');

  assert.equal(
    validateLogoDataUrl('data:image/svg+xml;base64,PHN2Zz4=').ok,
    false,
  );
  assert.equal(
    validateLogoDataUrl('https://evil.com/logo.png').ok,
    false,
  );
  assert.equal(
    validateLogoDataUrl('data:image/png;base64,iVBORw0KGgo=').ok,
    true,
  );

  const missingStore = validateOwnerRegisterInput({
    businessName: 'A',
    ownerName: 'Lucía',
    email: 'lucia@studio.pe',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    businessType: 'Estética',
    allowedBusinessTypes: ['Café', 'Estética'],
  });
  assert.equal(missingStore.ok, false);

  const valid = validateOwnerRegisterInput({
    businessName: '  Studio Esmeralda ',
    ownerName: ' Lucía Gómez ',
    ownerRole: 'Fundadora',
    email: 'LUCIA@STUDIO.PE',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    businessType: 'Estética',
    accentColor: '#059669',
    logoUrl: 'data:image/png;base64,iVBORw0KGgo=',
    allowedBusinessTypes: ['Café', 'Estética'],
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.businessName, 'Studio Esmeralda');
  assert.equal(valid.ownerName, 'Lucía Gómez');
  assert.equal(valid.ownerRole, 'Fundadora');
  assert.equal(valid.accentColor, '#059669');
  assert.equal(valid.email, 'lucia@studio.pe');

  assert.equal(normalizeAccentColor('not-a-color'), '#e6192e');
  assert.equal(getContrastTextHex('#059669'), '#111113');
  assert.equal(getContrastTextHex('#d97706'), '#111113');
  assert.equal(getContrastTextHex('#2563eb'), '#ffffff');
  assert.equal(getContrastTextHex('#fef08a'), '#111113');
  const cssVars = buildAccentCssVariables('#2563eb');
  assert.equal(cssVars['--accent-primary'], '#2563eb');
  assert.equal(cssVars['--accent-tint'], 'rgba(37, 99, 235, 0.13)');
});

test('validateAvatarUrl accepts safe raster data URLs and HTTPS URLs only', () => {
  assert.equal(validateAvatarUrl('').ok, true);
  assert.equal(validateAvatarUrl('data:image/png;base64,iVBORw0KGgo=').ok, true);
  assert.equal(validateAvatarUrl('https://lh3.googleusercontent.com/a/avatar').ok, true);
  assert.equal(validateAvatarUrl('http://insecure.example.com/a.jpg').ok, false);
  assert.equal(validateAvatarUrl('javascript:alert(1)').ok, false);
  assert.equal(validateAvatarUrl('data:image/svg+xml;base64,PHN2Zz4=').ok, false);
});

test('wizard step validators and Google-authenticated owner registration work cleanly', () => {
  const allowed = ['Café', 'Estética', 'Otro tipo de negocio'];

  assert.equal(
    validateOwnerRegisterStep1({ businessType: 'Invalido', allowedBusinessTypes: allowed }).ok,
    false,
  );
  assert.equal(
    validateOwnerRegisterStep1({
      businessType: 'Otro tipo de negocio',
      customBusinessType: ' ',
      allowedBusinessTypes: allowed,
    }).ok,
    false,
  );
  assert.equal(
    validateOwnerRegisterStep1({ businessType: 'Estética', allowedBusinessTypes: allowed }).ok,
    true,
  );

  assert.equal(
    validateOwnerRegisterStep2({ businessName: 'A', ownerName: 'Lucía' }).ok,
    false,
  );
  assert.equal(
    validateOwnerRegisterStep2({ businessName: 'Studio Aura', ownerName: 'L' }).ok,
    false,
  );
  assert.equal(
    validateOwnerRegisterStep2({
      businessName: 'Studio Aura',
      ownerName: 'Lucía',
      logoUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
    }).ok,
    false,
  );
  const s2Ok = validateOwnerRegisterStep2({
    businessName: 'Studio Aura',
    ownerName: 'Lucía Gómez',
    ownerRole: 'Directora',
    accentColor: '#059669',
  });
  assert.equal(s2Ok.ok, true);
  assert.equal(s2Ok.accentColor, '#059669');

  const gMissingEmail = validateOwnerRegisterInput({
    businessName: 'Studio Aura',
    ownerName: 'Lucía Gómez',
    email: '',
    password: '',
    confirmPassword: '',
    businessType: 'Estética',
    googleAuthenticated: true,
    allowedBusinessTypes: allowed,
  });
  assert.equal(gMissingEmail.ok, false);

  const gOk = validateOwnerRegisterInput({
    businessName: 'Studio Aura',
    ownerName: 'Lucía Gómez',
    email: 'LUCIA@GMAIL.COM',
    password: '',
    confirmPassword: '',
    businessType: 'Estética',
    accentColor: '#2563eb',
    googleAuthenticated: true,
    allowedBusinessTypes: allowed,
  });
  assert.equal(gOk.ok, true);
  assert.equal(gOk.email, 'lucia@gmail.com');
  assert.equal(gOk.accentColor, '#2563eb');
});

test('normalizeAspectMode and buildAccentCssVariables handle Dark and Color versions cleanly', () => {
  assert.equal(normalizeAspectMode(undefined), 'dark');
  assert.equal(normalizeAspectMode('other'), 'dark');
  assert.equal(normalizeAspectMode('color'), 'color');

  const darkVars = buildAccentCssVariables('#059669', 'dark');
  assert.equal(darkVars['--brand-fill-base'], '#1b1b1d');
  assert.equal(darkVars['--brand-fill-ink'], '#ffffff');
  assert.equal(darkVars['--brand-fill-edge'], '#059669');
  assert.equal(darkVars['--brand-card-drawer-bg'], '#059669');

  const colorVars = buildAccentCssVariables('#059669', 'color');
  assert.equal(colorVars['--brand-fill-base'], '#059669');
  // On emerald, dark ink has 5.0:1 contrast, compared with 3.77:1 for white.
  assert.equal(colorVars['--brand-fill-ink'], '#111113');
  assert.ok(colorVars['--brand-fill-gradient'].startsWith('linear-gradient(180deg,'));
  assert.notEqual(colorVars['--brand-card-drawer-bg'], '#059669');

  const lightColorVars = buildAccentCssVariables('#fef08a', 'color');
  assert.equal(lightColorVars['--brand-fill-base'], '#fef08a');
  assert.equal(lightColorVars['--brand-fill-ink'], '#111113');
  assert.equal(lightColorVars['--brand-card-drawer-bg'], '#1b1b1d');
  assert.equal(lightColorVars['--brand-card-drawer-text'], '#ffffff');
});


