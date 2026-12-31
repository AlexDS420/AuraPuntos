import type { AppAspectMode, BusinessType } from '../../../../types/loyalty';
import { BUSINESS_TYPE_PRESETS } from '../../../../data/seed';
import { DASHBOARD_PALETTES } from '../../../../utils/paletteLogic';
import HERO_COUNTER_IMAGE from '../../../../assets/images/hero_aurapuntos_counter_1798652013153.jpg';
import RUBRO_CAFE_IMAGE from '../../../../assets/images/rubro_cafeteria_bar_1798652012082.jpg';
import RUBRO_BARBER_IMAGE from '../../../../assets/images/rubro_barberia_salon_1798652012680.jpg';
import RUBRO_BAKERY_IMAGE from '../../../../assets/images/rubro_panaderia_boutique_1798652013274.jpg';
import REWARD_CAPPUCCINO_IMAGE from '../../../../assets/images/reward_cappuccino_1798573003601.jpg';
import REWARD_COLD_BREW_IMAGE from '../../../../assets/images/reward_cold_brew_1798573005061.jpg';
import REWARD_CAKE_IMAGE from '../../../../assets/images/reward_coffee_cake_1798573005216.jpg';
import REWARD_BRUNCH_IMAGE from '../../../../assets/images/reward_brunch_two_1798573005274.jpg';

export const REWARD_EXAMPLES = [
  {
    name: 'Un café de la casa',
    detail: 'Ideal para celebrar una visita frecuente.',
    image: REWARD_CAPPUCCINO_IMAGE,
    alt: 'Capuchino con arte latte servido en una taza blanca',
  },
  {
    name: 'Cold brew de temporada',
    detail: 'Un premio fresco para los días de calor.',
    image: REWARD_COLD_BREW_IMAGE,
    alt: 'Cold brew con leche en vaso de vidrio',
  },
  {
    name: 'Porción de torta',
    detail: 'Convierte un antojo en la próxima visita.',
    image: REWARD_CAKE_IMAGE,
    alt: 'Porción de torta artesanal acompañada de café',
  },
  {
    name: 'Brunch para compartir',
    detail: 'Un premio especial para tus mejores clientes.',
    image: REWARD_BRUNCH_IMAGE,
    alt: 'Brunch con croissants y bebidas en una mesa de cafetería',
  },
];

interface FeaturedIndustry {
  businessName: string;
  accentHex: string;
  aspectMode: AppAspectMode;
  memberName: string;
  points: number;
  imageUrl: string;
  imageAlt: string;
}

const featured: Partial<Record<BusinessType, FeaturedIndustry>> = {
  Café: {
    businessName: 'Café Origen',
    accentHex: '#059669',
    aspectMode: 'color',
    memberName: 'Camila Torres',
    points: 27,
    imageUrl: RUBRO_CAFE_IMAGE,
    imageAlt: 'Barra de café de especialidad preparando espresso y arte latte',
  },
  Barbería: {
    businessName: 'Navaja & Co.',
    accentHex: '#e6192e',
    aspectMode: 'dark',
    memberName: 'Mateo Salcedo',
    points: 42,
    imageUrl: RUBRO_BARBER_IMAGE,
    imageAlt: 'Estudio moderno de barbería con sillón minimalista e iluminación natural',
  },
  Panadería: {
    businessName: 'Panadería Aurora',
    accentHex: '#7c3aed',
    aspectMode: 'dark',
    memberName: 'Valeria Paredes',
    points: 18,
    imageUrl: RUBRO_BAKERY_IMAGE,
    imageAlt: 'Mostrador artesanal con croissants dorados y pan de masa madre',
  },
};

// Registration and the public demo share the same categories and rewards.
const businessTypes = Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[];
export const PREVIEW_INDUSTRIES = businessTypes.map((businessType, index) => {
  const preset = BUSINESS_TYPE_PRESETS[businessType];
  const example = featured[businessType];
  return {
    id: businessType.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replaceAll(' ', '-'),
    businessType,
    icon: preset.icon,
    businessName: example?.businessName ?? preset.defaultBusinessName,
    memberName: example?.memberName ?? 'Camila Torres',
    points: example?.points ?? Math.max(0, preset.rewards[0].pointsCost - 3),
    accentHex: example?.accentHex ?? DASHBOARD_PALETTES[index % DASHBOARD_PALETTES.length].hex,
    aspectMode: example?.aspectMode ?? 'color',
    imageUrl: example?.imageUrl,
    imageAlt: example?.imageAlt,
  };
});

export { HERO_COUNTER_IMAGE, RUBRO_CAFE_IMAGE, RUBRO_BARBER_IMAGE, RUBRO_BAKERY_IMAGE };
