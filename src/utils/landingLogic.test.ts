import { getPlanDetails } from './plans';
import { maxLevel } from './rewardLevels';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANDING_PLANS,
  getPlanDisplayPrice,
  validateLandingInquiryInput,
} from './landingLogic';

test('getPlanDisplayPrice calculates monthly, annual, and free tier pricing cleanly', () => {
  const freePlan = LANDING_PLANS.find((p) => p.id === 'inicial')!;
  const proPlan = LANDING_PLANS.find((p) => p.id === 'negocio')!;

  const freeAnnual = getPlanDisplayPrice(freePlan, 'annual');
  assert.equal(freeAnnual.priceText, 'S/ 0');
  assert.equal(freeAnnual.annualSavingsPen, 0);

  const proMonthly = getPlanDisplayPrice(proPlan, 'monthly');
  assert.equal(proMonthly.priceText, 'S/ 79');
  assert.equal(proMonthly.periodText, '/ mes');

  const proAnnual = getPlanDisplayPrice(proPlan, 'annual');
  assert.equal(proAnnual.priceText, 'S/ 790');
  assert.equal(proAnnual.periodText, '/ año');
  const multi = LANDING_PLANS.find(p => p.id === 'multisucursal')!;
  assert.equal(getPlanDisplayPrice(multi, 'annual').priceText, 'S/ 1690');
  assert.equal(getPlanDisplayPrice(multi, 'annual').annualSavingsPen, 338);
  assert.equal(getPlanDisplayPrice(multi, 'monthly').priceText, 'S/ 169');
  assert.equal(proAnnual.annualSavingsPen, 79 * 12 - 790);
});

test('validateLandingInquiryInput enforces required contact fields and formats cleanly', () => {
  const badName = validateLandingInquiryInput({
    name: 'A',
    businessName: 'Café Central',
    email: 'hola@cafe.pe',
    phone: '',
    businessType: 'Café',
    planId: 'negocio',
  });
  assert.equal(badName.ok, false);

  const badEmail = validateLandingInquiryInput({
    name: 'Lucía Gómez',
    businessName: 'Café Central',
    email: 'correo-invalido',
    phone: '999123456',
    businessType: 'Café',
    planId: 'negocio',
  });
  assert.equal(badEmail.ok, false);

  const missingContact = validateLandingInquiryInput({
    name: 'Lucía Gómez',
    businessName: 'Café Central',
    email: '',
    phone: '',
    businessType: 'Café',
    planId: 'inicial',
  });
  assert.equal(missingContact.ok, false);

  const valid = validateLandingInquiryInput({
    name: '  Lucía Gómez ',
    businessName: ' Café Central ',
    email: 'LUCIA@CAFE.PE ',
    phone: '+51 999 123 456',
    businessType: 'Café',
    planId: 'negocio',
    notes: '2 sucursales en Lima',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.cleaned?.email, 'lucia@cafe.pe');
  assert.equal(valid.cleaned?.name, 'Lucía Gómez');
});

test('a valid email does not mask a malformed WhatsApp number', () => {
  const inquiry = {
    name: 'Lucía Gómez', businessName: 'Café Central', email: 'lucia@example.com',
    businessType: 'Café', planId: 'negocio',
  } as const;
  for (const phone of ['hola', '123', '999-888-777abc', '12+345678', '0123456789012345']) {
    const result = validateLandingInquiryInput({ ...inquiry, phone });
    assert.equal(result.ok, false);
    assert.equal(result.field, 'phone');
  }
  assert.equal(validateLandingInquiryInput({ ...inquiry, phone: '' }).ok, true);
  assert.equal(validateLandingInquiryInput({ ...inquiry, email: '', phone: '+51 (999) 888-777' }).ok, true);
  assert.equal(validateLandingInquiryInput({ ...inquiry, email: '', phone: '' }).field, 'email');
});

test('Cada plan anuncia tres opciones por nivel y el mismo límite que aplica el negocio', () => {
  for (const plan of LANDING_PLANS) {
    const limit = getPlanDetails(plan.id).limits.rewards;
    assert.equal(limit, maxLevel(plan.id));
    assert.ok(plan.features.includes(`Hasta ${limit} niveles con 3 premios a elegir en cada uno`));
    assert.ok(plan.features.some(feature => feature.includes('Calculadora de rentabilidad')));
  }
});
