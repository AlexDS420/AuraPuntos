import type { BusinessType } from '../types/loyalty.ts';

export type LandingBillingCycle = 'monthly' | 'annual';
export type LandingPlanId = 'inicial' | 'negocio' | 'multisucursal';

export interface LandingPlan {
  id: LandingPlanId;
  name: string;
  tagline: string;
  monthlyPricePen: number;
  annualMonthlyEquivalentPen: number;
  annualTotalPen: number;
  ctaLabel: string;
  featured?: boolean;
  features: string[];
}

export interface LandingInquiryInput {
  name: string;
  businessName: string;
  email: string;
  phone: string;
  businessType: BusinessType;
  planId: LandingPlanId;
  notes?: string;
}

export const LANDING_PLANS: LandingPlan[] = [
  {
    id: 'inicial',
    name: 'Inicial',
    tagline: 'Para empezar con hasta 50 clientes en un local.',
    monthlyPricePen: 0,
    annualMonthlyEquivalentPen: 0,
    annualTotalPen: 0,
    ctaLabel: 'Crear cuenta gratis',
    features: [
      '1 sucursal y 1 caja protegida con clave',
      'Una tarjeta digital con QR por cliente',
      'Hasta 5 niveles con 3 premios a elegir en cada uno',
      'Calculadora de rentabilidad para definir puntos por compra',
      'Tarjeta con los colores de tu negocio',
    ],
  },
  {
    id: 'negocio',
    name: 'Negocio',
    tagline: 'Para un local que quiere atender a más de 50 clientes y lanzar promociones.',
    monthlyPricePen: 79,
    annualMonthlyEquivalentPen: 66,
    annualTotalPen: 790,
    ctaLabel: 'Consultar plan Negocio',
    featured: true,
    features: [
      'Hasta 10 niveles con 3 premios a elegir en cada uno',
      'Calculadora de rentabilidad para definir puntos por compra',
      'Clientes ilimitados',
      '1 sucursal y 1 caja protegida con clave',
      'Promociones con cupo limitado y reserva QR',
      'Acceso de clientes con Google, contacto por WhatsApp y logo propio',
      'Alertas en tiempo real en caja y celular',
    ],
  },
  {
    id: 'multisucursal',
    name: 'Multi-sucursal',
    tagline: 'Para gestionar varias cajas o locales desde un solo panel.',
    monthlyPricePen: 169,
    annualMonthlyEquivalentPen: 141,
    annualTotalPen: 1690,
    ctaLabel: 'Consultar Multi-sucursal',
    features: [
      'Hasta 10 niveles con 3 premios a elegir en cada uno',
      'Calculadora de rentabilidad para definir puntos por compra',
      'Clientes ilimitados, cada uno con su propio saldo en todos tus locales',
      'Promociones con cupo ilimitado y reserva QR',
      'Acceso con Google, contacto por WhatsApp y logo propio',
      'Alertas en tiempo real en caja y celular',
      'Sucursales y cajas ilimitadas con clave',
      'Perfiles de equipo por cajero con PIN',
      'Métricas por sucursal y exportación en CSV',
    ],
  },
];

export function getPlanDisplayPrice(
  plan: LandingPlan,
  cycle: LandingBillingCycle,
): {
  priceText: string;
  periodText: string;
  annualSavingsPen: number;
} {
  if (plan.monthlyPricePen === 0) {
    return {
      priceText: 'S/ 0',
      periodText: 'sin cuota mensual',
      annualSavingsPen: 0,
    };
  }
  const annualSavingsPen = plan.monthlyPricePen * 12 - plan.annualTotalPen;
  if (cycle === 'annual') {
    return {
      priceText: `S/ ${plan.annualTotalPen}`,
      periodText: '/ año',
      annualSavingsPen,
    };
  }
  return {
    priceText: `S/ ${plan.monthlyPricePen}`,
    periodText: '/ mes',
    annualSavingsPen,
  };
}

export function validateLandingInquiryInput(input: LandingInquiryInput): {
  ok: boolean;
  error?: string;
  field?: 'name' | 'businessName' | 'email' | 'phone';
  cleaned?: {
    name: string;
    businessName: string;
    email: string;
    phone: string;
    businessType: BusinessType;
    planId: LandingPlanId;
    notes?: string;
  };
} {
  const name = (input.name ?? '').trim();
  const businessName = (input.businessName ?? '').trim();
  const email = (input.email ?? '').trim().toLowerCase();
  const phone = (input.phone ?? '').trim();
  const phoneDigits = phone.replace(/[^\d]/g, '');
  const notes = input.notes?.trim() || undefined;

  if (name.length < 2) {
    return { ok: false, field: 'name', error: 'Escribe tu nombre completo (mínimo 2 caracteres).' };
  }
  if (businessName.length < 2) {
    return { ok: false, field: 'businessName', error: 'Escribe el nombre de tu negocio o marca.' };
  }
  if (!email && !phone) {
    return {
      ok: false,
      field: 'email',
      error: 'Ingresa un correo electrónico o un WhatsApp válido para contactarte.',
    };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, field: 'email', error: 'El correo electrónico no tiene un formato válido.' };
  }
  if (phone && (!/^\+?[\d\s().-]+$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15)) {
    return { ok: false, field: 'phone', error: 'Escribe un número de WhatsApp de 7 a 15 dígitos, sin letras.' };
  }

  return {
    ok: true,
    cleaned: {
      name,
      businessName,
      email,
      phone,
      businessType: input.businessType,
      planId: input.planId,
      notes,
    },
  };
}
