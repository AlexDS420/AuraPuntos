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
  assert.equal(proAnnual.priceText, 'S/ 66');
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
