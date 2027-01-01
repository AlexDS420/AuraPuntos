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
    tagline: 'Para un mostrador que empieza a fidelizar hoy.',
    monthlyPricePen: 0,
    annualMonthlyEquivalentPen: 0,
    annualTotalPen: 0,
    ctaLabel: 'Crear cuenta gratis',
    features: [
      '1 sucursal y 1 caja protegida con clave',
      'Hasta 50 clientes con tarjeta digital QR individual',
      'Hasta 5 premios, uno por nivel',
      'Calculadora de rentabilidad para definir puntos por compra',
      'Modo Dark y paleta de colores personalizada',
    ],
  },
  {
    id: 'negocio',
    name: 'Negocio',
    tagline: 'Todo lo necesario para crecer tus ventas recurrentes.',
    monthlyPricePen: 79,
    annualMonthlyEquivalentPen: 66,
    annualTotalPen: 790,
    ctaLabel: 'Solicitar plan Negocio',
    featured: true,
    features: [
      'Hasta 10 premios, uno por nivel',
      'Calculadora de rentabilidad para definir puntos por compra',
      'Clientes y movimientos ilimitados',
      'Promociones con cupo limitado y reserva QR',
      'Acceso de clientes con Google, contacto por WhatsApp y logo propio',
      'Alertas en tiempo real en caja y celular',
    ],
  },
  {
    id: 'multisucursal',
    name: 'Multi-sucursal',
    tagline: 'Control centralizado para locales con varios puntos.',
    monthlyPricePen: 169,
    annualMonthlyEquivalentPen: 141,
    annualTotalPen: 1690,
    ctaLabel: 'Solicitar asesoría',
    features: [
      'Hasta 10 premios, uno por nivel',
      'Calculadora de rentabilidad para definir puntos por compra',
      'Un saldo por cliente para todas tus sucursales',
      'Promociones con cupo ilimitado y reserva QR',
      'Google para clientes, WhatsApp y logo propio; alertas en caja y celular',
      'Sucursales y cajas ilimitadas con clave',
      'Perfiles de equipo por cajero con PIN',
      'Exportación CSV, métricas por sucursal y acompañamiento en la puesta en marcha',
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
      periodText: 'para empezar',
      annualSavingsPen: 0,
    };
  }
  const annualSavingsPen = plan.monthlyPricePen * 12 - plan.annualTotalPen;
  if (cycle === 'annual') {
    return {
      priceText: `S/ ${plan.annualMonthlyEquivalentPen}`,
      periodText: '/ mes · facturación anual',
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
